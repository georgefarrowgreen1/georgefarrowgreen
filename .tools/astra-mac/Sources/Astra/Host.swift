import AppKit
import CryptoKit
import Security
import SwiftUI
import WebKit

// Only a dated offline entitlement goes into Keychain. InFlite credentials
// stay inside the first-party WebKit sign-in view.
private enum Offline {
  static var key: [String: Any] {
    [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: "ai.inflite.astra",
      kSecAttrAccount as String: "offline-account",
    ]
  }
  static func revoke() { SecItemDelete(key as CFDictionary) }
  static func grant(_ id: String) {
    revoke()
    var item = key
    let record: [String: Any] = [
      "id": id, "offline": true,
      "expires": Date().addingTimeInterval(7 * 86400).timeIntervalSince1970,
    ]
    item[kSecValueData as String] = try? JSONSerialization.data(withJSONObject: record)
    item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
    SecItemAdd(item as CFDictionary, nil)
  }
  static func read() -> [String: Any]? {
    var item = key
    item[kSecReturnData as String] = true
    var output: CFTypeRef?
    guard SecItemCopyMatching(item as CFDictionary, &output) == errSecSuccess,
      let bytes = output as? Data,
      let r = try? JSONSerialization.jsonObject(with: bytes) as? [String: Any],
      let expiry = r["expires"] as? Double, expiry > Date().timeIntervalSince1970
    else { return nil }
    return r
  }
}

struct SensorLink { let id: String; let name: String }
enum SensorRole: String, CaseIterable {
  case trainer, power, heart, cadence
  var service: Int {
    switch self {
    case .trainer: return 0x1826
    case .heart: return 0x180D
    case .power: return 0x1818
    case .cadence: return 0x1816
    }
  }
  var label: String {
    switch self {
    case .trainer: return "Smart trainer"
    case .heart: return "Heart rate"
    case .power: return "Power meter"
    case .cadence: return "Speed & cadence"
    }
  }
  var symbol: String {
    switch self {
    case .trainer: return "figure.indoor.cycle"
    case .heart: return "heart.fill"
    case .power: return "bolt.fill"
    case .cadence: return "gauge.with.dots.needle.67percent"
    }
  }
}

@MainActor
final class Host: NSObject, ObservableObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
  // The same owner-scoped file now holds up to eight projected routes.
  // Cap bytes before loading a library into the WebKit bridge as well.
  static func fitsEarthLibrary(_ bytes: Int) -> Bool {
    (0...(40 * 1024 * 1024)).contains(bytes)
  }
  @Published private(set) var rider: String?
  @Published private(set) var riding = false
  @Published private(set) var available = false
  @Published private(set) var busy = false
  @Published private(set) var status = ""
  @Published private(set) var pending = ""
  @Published private(set) var canExport = false
  @Published private(set) var passport: RidePassport?
  @Published private(set) var paired: [SensorRole: SensorLink] = [:]
  @Published private(set) var pairing: SensorRole?
  @Published var companion = false
  @Published var autoSync = true
  @Published var showingLogin = false
  @Published private(set) var online = false
  private var attempt = UUID()
  private lazy var api = InFlite(store: login.configuration.websiteDataStore.httpCookieStore)
  private let relay = RideRelay()
  var version: String { world.version }
  @Published var automaticWorld = UserDefaults.standard.bool(forKey: "AstraBackgroundWorld") {
    didSet {
      UserDefaults.standard.set(automaticWorld, forKey: "AstraBackgroundWorld")
      if automaticWorld { scheduleWorld() } else { download?.cancel() }
    }
  }
  private var download: Task<Void, Never>?
  @Published private(set) var fetching = false
  var updateLabel: String { world.waiting ? "Ready on relaunch" : fetching ? "Checking world…" : "Ride updates" }
  var ready: Bool { engineReady && !checking && !busy && pairing == nil && !showingLogin }
  private let world = WorldStore()
  private var index: URL { world.index }
  @Published private(set) var engineReady = false
  @Published private(set) var checking = false
  private let devices = Devices()
  private let fan = FanOutput()
  let displays = RideDisplays()
  let view = NSView()
  let game = WKWebView()
  private(set) var login = WKWebView()
  private var owner: String? {
    didSet { if oldValue != owner { passport = nil } }
  }

  override init() {
    super.init()
    game.navigationDelegate = self
    game.uiDelegate = self
    game.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(game)
    NSLayoutConstraint.activate([
      game.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      game.trailingAnchor.constraint(equalTo: view.trailingAnchor),
      game.topAnchor.constraint(equalTo: view.topAnchor),
      game.bottomAnchor.constraint(equalTo: view.bottomAnchor)
    ])
    displays.game = game
    displays.metal.toggle = { [weak self] enabled in self?.send("astraMetalEnable", enabled) }
    game.pageZoom = displays.zoom
    displays.changed = { [weak self] descriptor in self?.send("astraDisplayChanged", descriptor) }
    game.configuration.userContentController.addScriptMessageHandler(
      self, contentWorld: .page, name: "astra")
    devices.emit = { [weak self] packet in
      guard let self else { return }
      if packet["bytes"] == nil, let id = packet["id"] as? String {
        self.paired = self.paired.filter { $0.value.id != id }
      }
      self.send("astraPeripheral", packet)
    }
    game.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
    DispatchQueue.main.asyncAfter(deadline: .now() + 15) { [weak self] in
      guard let self, !self.engineReady, self.world.canRestore else { return }
      self.world.fallback()
      self.game.loadFileURL(self.index, allowingReadAccessTo: self.index.deletingLastPathComponent())
    }
    NSWorkspace.shared.notificationCenter.addObserver(
      self, selector: #selector(sleep), name: NSWorkspace.willSleepNotification, object: nil)
  }
  // Stage verified World assets while the home screen is idle. Never block a
  // ride, start a second update or switch out the running engine.
  private func scheduleWorld() {
    guard automaticWorld, download == nil, !world.waiting, engineReady, !riding else { return }
    download = Task(priority: .utility) {
      defer { fetching = false; download = nil }
      do {
        try await Task.sleep(nanoseconds: 3_000_000_000)
        guard ready, !riding, automaticWorld, !world.waiting else { return }
        fetching = true
        let raw = try await WorldFeed.fetch("world.json", 32768)
        try Task.checkCancellation()
        guard !raw.isEmpty, !riding, let update = try world.candidate(raw) else { return }
        try await world.stage(update, fetch: WorldFeed.fetch)
      } catch {
        // Keep the installed world. Manual checks still surface the error.
      }
    }
  }
  func updates(restore: Bool = false) {
    guard ready, !riding, !fetching else { return }
    download?.cancel()
    if restore && !world.canRestore {
      status = "You’re already using the bundled ride engine."
      return
    }
    checking = true
    Task { @MainActor in
      defer { checking = false }
      let idle = (try? await game.evaluateJavaScript("window.astraIdle?.()")) as? Bool
      guard idle == true else { NSSound.beep(); return }
      @MainActor func alert(_ title: String, _ note: String, _ primary: String? = nil) -> Bool {
        let panel = NSAlert()
        panel.messageText = title
        panel.informativeText = note
        panel.addButton(withTitle: primary ?? "OK")
        if primary != nil { panel.addButton(withTitle: "Cancel") }
        return panel.runModal() == .alertFirstButtonReturn
      }
      do {
        if restore {
          if world.canRestore && alert("Restore the bundled ride engine?", "Your rides, sensors and progress stay on this Mac.", "Restore") {
            try world.restore()
            _ = alert("Bundled engine selected", "Quit and reopen Astra to use it.")
          }
          return
        }
        if world.waiting {
          _ = alert("Your patch is ready", "Quit and reopen Astra to use it.")
          return
        }
        let raw = try await WorldFeed.fetch("world.json", 32768)
        let update = raw.isEmpty ? nil : try world.candidate(raw)
        guard let update else {
          _ = alert("Astra " + world.version, "No newer ride patch is available.")
          return
        }
        let amount = ByteCountFormatter.string(fromByteCount: Int64(update.downloadSize), countStyle: .file)
        guard alert("Update the ride engine to " + update.manifest.version + "?", update.manifest.notes + "\n\n" + amount + " to download.", "Download patch") else { return }
        try await world.stage(update, fetch: WorldFeed.fetch)
        _ = alert("Patch verified", "Quit and reopen Astra to load the new ride engine.")
      } catch {
        _ = alert("Couldn’t update Astra", error.localizedDescription)
      }
    }
  }
  func webViewWebContentProcessDidTerminate(_ browser: WKWebView) {
    if browser !== game {
      if browser === login && showingLogin { cancelSignIn(); status = "Sign-in closed. Try again." }
      return
    }
    cancelSignIn()
    resetRide()
    rider = nil
    api.reset()
    if !engineReady && world.canRestore { world.fallback() }
    // Start again at the account selector. Never silently resume a trainer
    // target or transfer the interrupted ride to another account.
    engineReady = false
    online = false
    owner = nil
    game.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
  }
  @objc func sleep() {
    relay.stop()
    fan.stop()
    download?.cancel()
    displays.stop()
    game.evaluateJavaScript("window.astraSleep?.()")
    devices.stop()
    paired = [:]
  }
  private func send(_ fn: String, _ value: Any) {
    game.callAsyncJavaScript(
      "return window[fn]?.(value)", arguments: ["fn": fn, "value": value], in: nil, in: .page,
      completionHandler: nil)
  }
  private var launchID = UUID()
  private func resetRide() {
    relay.stop()
    fan.stop()
    launchID = UUID()
    displays.stop()
    devices.stop()
    paired = [:]
    pairing = nil
    riding = false
    scheduleWorld()
  }
  func pair(_ role: SensorRole) {
    guard ready, owner != nil, !riding else { return }
    status = ""
    if let link = paired.removeValue(forKey: role) {
      if !paired.values.contains(where: { $0.id == link.id }) {
        devices.perform(["action":"disconnect","id":link.id,"service":role.service]) { _,_ in }
      }
      return
    }
    pairing = role
    let account = owner
    devices.perform(["action":"pair","service":role.service]) { [weak self] value, error in
      guard let self, self.owner == account else { return }
      self.pairing = nil
      guard let info = value as? [String: Any], let id = info["id"] as? String else {
        self.status = error ?? "Couldn’t pair that sensor."
        return
      }
      self.paired[role] = SensorLink(id: id, name: info["name"] as? String ?? role.label)
    }
  }
  func launch(_ destination: RideDestination = .ride, watch: Bool = false) {
    guard ready, owner != nil, !riding, destination.available(online: online), !watch || online else { return }
    download?.cancel()
    let links = Dictionary(uniqueKeysWithValues: paired.map { ($0.key.rawValue, $0.value.id) })
    let options: [String: Any] = ["watch":watch, "companion":online && companion,
      "sensors":links, "autoSync":autoSync, "destination":destination.rawValue]
    status = ""
    busy = true
    let id = UUID()
    launchID = id
    game.callAsyncJavaScript("return await window.astraLaunch(options)", arguments: ["options":options],
      in: nil, in: .page) { [weak self] result in
        guard let self, self.launchID == id, self.owner != nil else { return }
        self.busy = false
        guard case .success(let active) = result, active as? Bool == true else {
          self.resetRide()
          if self.status.isEmpty { self.status = "Couldn’t open the ride. Please try again." }
          return
        }
        self.riding = true
        self.view.window?.makeFirstResponder(self.game)
      }
  }
  func exportPending() { send("astraExportPending", true) }

  func signIn(afterReturn: Bool = false) {
    guard ready, !riding else { return }
    let ticket = UUID()
    attempt = ticket
    busy = true
    status = "Checking InFlite…"
    Task {
      do {
        let account = try await api.account()
        guard attempt == ticket else { return }
        connect(account, online: true)
      } catch InFlite.Failure.signedOut {
        guard attempt == ticket else { return }
        busy = false
        if afterReturn {
          status = "InFlite couldn’t verify the session. Sign in again."
        } else {
          status = ""
          // A fresh document prevents a previous sign-in form or fragment
          // history from opening again when switching accounts.
          login = WKWebView()
          login.navigationDelegate = self
          login.uiDelegate = self
          login.allowsBackForwardNavigationGestures = false
          showingLogin = true
          login.load(URLRequest(url: SignInRoute.start(), cachePolicy: .reloadIgnoringLocalCacheData))
        }
      } catch {
        guard attempt == ticket else { return }
        busy = false
        status = "Couldn’t reach InFlite. Check your connection and retry."
      }
    }
  }
  func rideOffline() {
    guard ready, !riding else { return }
    guard let account = Offline.read() else {
      available = false
      status = "Sign in again to renew offline riding."
      return
    }
    busy = true
    connect(account, online: false)
  }
  private func connect(_ account: [String: Any], online active: Bool) {
    guard let id = account["id"] as? String else { busy = false; return }
    if owner != id {
      resetRide()
      companion = false
      autoSync = true
      pending = ""
      canExport = false
    }
    owner = id
    online = active
    let ticket = attempt
    game.callAsyncJavaScript("await window.astraSignedIn(account); return true",
      arguments: ["account":account], in: nil, in: .page) { [weak self] result in
        guard let self, self.attempt == ticket, self.owner == id else { return }
        self.busy = false
        guard case .success = result else {
          self.owner = nil
          self.rider = nil
          self.online = false
          self.status = "Couldn’t open this rider. Sign in again."
          return
        }
        if active { Offline.grant(id) }
        self.status = ""
        self.rider = account["name"] as? String ?? "Offline rider"
      }
  }
  func cancelSignIn() {
    attempt = UUID()
    showingLogin = false
    busy = false
    login.stopLoading()
  }
  func webView(_ browser: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
    withError error: Error) {
    guard browser === login, showingLogin, (error as NSError).code != NSURLErrorCancelled else { return }
    cancelSignIn()
    status = "Couldn’t open InFlite sign-in. Try again."
  }
  func webView(_ browser: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    webView(browser, didFailProvisionalNavigation: navigation, withError: error)
  }
  func webView(
    _ browser: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    guard action.targetFrame?.isMainFrame == true, let url = action.request.url else {
      return decisionHandler(.cancel)
    }
    if browser === game {
      return decisionHandler(
        url.isFileURL && url.standardizedFileURL == index.standardizedFileURL ? .allow : .cancel)
    }
    guard browser === login, showingLogin else { return decisionHandler(.cancel) }
    switch SignInRoute.classify(url) {
    case .form: decisionHandler(.allow)
    case .returned:
      decisionHandler(.cancel)
      showingLogin = false
      signIn(afterReturn: true)
    case .blocked: decisionHandler(.cancel)
    }
  }
  func webView(_ browser: WKWebView, decidePolicyFor response: WKNavigationResponse,
    decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
    if browser === game { return decisionHandler(.allow) }
    guard browser === login else { return decisionHandler(.cancel) }
    guard showingLogin, response.isForMainFrame, let url = response.response.url,
      SignInRoute.classify(url) == .form else { return decisionHandler(.cancel) }
    decisionHandler(.allow)
  }
  func webView(
    _ browser: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
    initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void
  ) {
    guard browser === game else { return completionHandler(nil) }
    let panel = NSOpenPanel()
    panel.allowsMultipleSelection = false
    panel.begin { response in completionHandler(response == .OK ? panel.urls : nil) }
  }
  func webView(
    _ browser: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
    initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void
  ) {
    let confirm = NSAlert()
    confirm.messageText = message
    confirm.addButton(withTitle: "OK")
    confirm.addButton(withTitle: "Cancel")
    completionHandler(confirm.runModal() == .alertFirstButtonReturn)
  }
  func signOut() {
    guard !riding, ready else { return }
    cancelSignIn()
    busy = true
    api.reset()
    owner = nil
    rider = nil
    status = ""
    online = false
    available = false
    companion = false
    pending = ""
    canExport = false
    resetRide()
    Offline.revoke()
    send("astraSignedIn", [:])
    let store = login.configuration.websiteDataStore
    store.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast)
    { [weak self] in self?.busy = false }
  }
  private func request(_ p: [String: Any], _ reply: @escaping Reply) {
    guard let owner, online else { return reply(nil, "Reconnect to InFlite.") }
    let ticket = attempt
    Task {
      guard let r = try? await api.perform(p, owner: owner), self.owner == owner,
        ticket == attempt, online else { return reply(nil, "Check the InFlite connection.") }
      if r["status"] as? Int == 401 {
        attempt = UUID()
        busy = true
        online = false
        relay.stop()
        Offline.revoke()
        available = false
        fan.stop()
        devices.stop()
        // Complete the last recovery write before allowing a rider switch.
        // Use the async overload, not the fire-and-forget callback overload.
        await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
          game.callAsyncJavaScript("await window.astraSleep?.(); return true", arguments: [:], in: nil, in: .page) { _ in
            done.resume()
          }
        }
        if self.owner == owner && !online {
          busy = false
          canExport = false
          resetRide()
          self.owner = nil
          rider = nil
          companion = false
          pending = ""
          status = "Your session expired. Sign in to resume."
        }
      }
      reply(r, nil)
    }
  }
  func userContentController(
    _ c: WKUserContentController, didReceive message: WKScriptMessage,
    replyHandler reply: @escaping Reply
  ) {
    guard message.frameInfo.isMainFrame, message.webView === game,
      game.url?.standardizedFileURL == index.standardizedFileURL,
      let q = message.body as? [String: Any], let action = q["action"] as? String
    else { return reply(nil, "Open Astra first.") }
    switch action {
    case "ready":
      available = Offline.read() != nil
      FileHandle.standardError.write(Data("Astra ride engine ready\n".utf8))
      engineReady = true
      world.ready()
      scheduleWorld()
      var status: [String: Any] = ["available": available, "engine": world.version, "nativeHome": true]
      status["fanBridge"] = true
      status["rideRelay"] = true
      if let screen = game.window?.screen { status["display"] = displays.describe(screen) }
      return reply(status, nil)
    case "screens":
      return reply(displays.screens.map { displays.describe($0) }, nil)
    case "updates":
      updates()
      return reply(true, nil)
    case "home":
      busy = false
      resetRide()
      return reply(true, nil)
    case "status":
      if let text = q["text"] as? String { status = String(text.prefix(200)) }
      return reply(true, nil)
    case "sync":
      guard q["owner"] as? String == owner, owner != nil else { return reply(nil, "Check account.") }
      pending = q["text"] as? String ?? ""
      canExport = q["canExport"] as? Bool == true
      return reply(true, nil)
    default: break
    }
    guard let owner else { return reply(nil, "Sign in to Astra.") }
    switch action {
    case "passport":
      guard q["owner"] as? String == owner, let stats = RidePassport(q) else { return reply(nil, "Check rider.") }
      passport = stats
      return reply(true, nil)
    case "metalFrame":
      guard riding, let packet = q["packet"] as? [String: Any] else { return reply(false, nil) }
      return reply(displays.metal.accept(packet), nil)
    case "metalStop":
      displays.metal.stop()
      return reply(true, nil)
    case "telemetry":
      if let fields = q["values"] as? [String: String], !fields.isEmpty, fields.count <= 16 {
        displays.feed(fields)
      } else { displays.stop() }
      return reply(true, nil)
    case "surface":
      DispatchQueue.global(qos: .userInitiated).async {
        let result = Result { try Surface.make().base64EncodedString() }
        DispatchQueue.main.async {
          switch result {
          case .success(let value): reply(value, nil)
          case .failure(let error): reply(nil, error.localizedDescription)
          }
        }
      }
    case "api": request(q, reply)
    case "relay":
      guard online, riding, q["owner"] as? String == owner, let id = q["id"] as? String else {
        return reply(false, nil)
      }
      switch q["op"] as? String {
      case "open":
        guard let token = q["token"] as? String else { return reply(false, nil) }
        let ride = launchID
        let started = relay.start(id, token: token) { [weak self] event in
          guard let self, self.riding, self.online, self.launchID == ride, self.owner == owner,
            self.game.url?.standardizedFileURL == self.index.standardizedFileURL else { return false }
          let accepted = try? await self.game.callAsyncJavaScript(
            "return window.astraRelayEvent?.(packet)", arguments: ["packet":event], in: nil, in: .page)
          return accepted as? Bool == true
        }
        reply(started, nil)
      case "send":
        guard let text = q["data"] as? String else { return reply(false, nil) }
        Task { reply(await relay.write(id, text: text), nil) }
      case "close":
        relay.stop(id)
        reply(true, nil)
      default: reply(false, nil)
      }
    case "bluetooth": devices.perform(q["params"] as? [String: Any] ?? [:], reply)
    case "fan":
      guard riding, q["owner"] as? String == owner, let percent = q["percent"] as? Int else {
        return reply(nil, "Check the active rider.")
      }
      do {
        try fan.publish(percent)
        reply(true, nil)
      } catch {
        fan.stop()
        reply(nil, "Fan bridge unavailable.")
      }
    case "export":
      guard let name = q["name"] as? String, let encoded = q["base64"] as? String,
        let bytes = Data(base64Encoded: encoded)
      else { return reply(nil, "Empty export.") }
      let save = NSSavePanel()
      save.nameFieldStringValue = (name as NSString).lastPathComponent
      save.begin { choice in
        guard choice == .OK, let file = save.url else { return reply(nil, "Export cancelled.") }
        do {
          try bytes.write(to: file, options: .atomic)
          reply(true, nil)
        } catch { reply(nil, error.localizedDescription) }
      }
    case "get", "put", "del":
      guard owner == q["owner"] as? String, let key = q["key"] as? String,
        ["ride-in-progress", "astra", "alpine-kit", "rider", "pending", "sensors", "earth"].contains(key)
      else { return reply(nil, "Check account.") }
      do {
        let hash = SHA256.hash(data: Data(owner.utf8)).map { String(format: "%02x", $0) }.joined()
        let base = URL.applicationSupportDirectory.appendingPathComponent("Astra/" + hash)
        try FileManager.default.createDirectory(
          at: base, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let file = base.appendingPathComponent(key + ".json")
        if (try? file.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink) == true {
          return reply(nil, "Check the Astra data folder.")
        }
        if action == "get" {
          guard FileManager.default.fileExists(atPath: file.path) else { return reply("null",nil) }
          if key == "earth" {
            let attributes = try file.resourceValues(forKeys:[.fileSizeKey,.isRegularFileKey])
            guard attributes.isRegularFile == true, let bytes = attributes.fileSize,
                  Self.fitsEarthLibrary(bytes) else { return reply(nil,"Invalid ride data.") }
          }
          return reply(try String(contentsOf:file,encoding:.utf8),nil)
        }
        if action == "put" {
          guard let value = q["value"] as? String, key != "earth" || Self.fitsEarthLibrary(value.utf8.count)
          else { return reply(nil, "Invalid ride data.") }
          try value.write(to: file, atomically: true, encoding: .utf8)
        }
        if action == "del", FileManager.default.fileExists(atPath: file.path) {
          try FileManager.default.removeItem(at: file)
        }
        reply(true, nil)
      } catch { reply(nil, error.localizedDescription) }
    default: reply(nil, "Unavailable.")
    }
  }
}
