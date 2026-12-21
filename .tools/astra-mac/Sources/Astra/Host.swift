import AppKit
import CryptoKit
import Security
import SwiftUI
import WebKit

// InFlite stores a dated offline entitlement in Keychain. InFlite credentials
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

// Swift 6.3.3's optimiser exits with no diagnostic on `Result.get()` and on
// `case .success` when the failure is `any Error`. That is the WebKit
// completion used to hand a ride packet to the page. Mirror reads the payload
// through the standard library, so this file never switches on that Result.
private enum RelayHandoff {
  static func packet(_ event: [String: String]) -> [String: Any] {
    var copy: [String: Any] = [:]
    copy.reserveCapacity(event.count)
    for (key, value) in event { copy[String(key)] = String(value) }
    return copy
  }
  static func accepted(_ result: Result<Any, any Error>) -> Bool {
    let reflected = Mirror(reflecting: result)
    guard reflected.children.first?.label == "success" else { return false }
    let value = reflected.children.first?.value
    return (value as? Bool) == true
  }
}

// A positive check authorises a single WebKit entry for the current rider.
// This exists only in memory until the native launch callback completes.
struct AstraEntry {
  let owner: String
  let id: UUID
  private(set) var consumed = false
  init(owner: String, id: UUID) { self.owner = owner; self.id = id }
  mutating func consume(owner: String, id: String?) -> Bool {
    guard !consumed, self.owner == owner, self.id.uuidString == id else { return false }
    consumed = true
    return true
  }
}

struct SensorLink {
  let id: String
  let name: String
  var offersPower = false
}

extension Dictionary where Key == SensorRole, Value == SensorLink {
  var powerViaTrainer: Bool { self[.power] == nil && self[.trainer]?.offersPower == true }
  mutating func selectSensor(_ link: SensorLink, as role: SensorRole) {
    self[role] = link
    // One physical trainer must reach the ride engine only once, regardless
    // of which of its two profiles the rider selected first.
    if let trainer = self[.trainer], self[.power]?.id == trainer.id {
      removeValue(forKey: .power)
      self[.trainer]?.offersPower = true
    }
  }
}

// Logout invalidates every token issued for this device. A renderer
// failure must clear the current rider without revoking saved sign-in.
enum AstraDeparture {
  case rendererFailure, switchRider, signOut
  func revokesSession(remembered:Bool) -> Bool {
    switch self {
    case .signOut: return true
    case .rendererFailure, .switchRider: return !remembered
    }
  }
}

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

// WKUserContentController keeps its message handlers strongly. It is given
// this, not Host, so the ride bridge can never keep Host alive by itself.
@MainActor
final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandlerWithReply {
  private weak var target: Host?
  init(_ target: Host) {
    self.target = target
    super.init()
  }
  func userContentController(
    _ c: WKUserContentController, didReceive message: WKScriptMessage,
    replyHandler reply: @escaping Reply
  ) {
    guard let target else { return reply(nil, "Open Astra first.") }
    target.userContentController(c, didReceive: message, replyHandler: reply)
  }
}

// InFlite's cookies live in a persistent WebKit store of their own. The ride
// page (a local file) uses the default store and so never holds an InFlite
// cookie a request of its own could carry. The native client reads the
// account cookie from here, so a rider stays signed in across launches.
enum SignInStore {
  static let identifier = UUID(uuidString: "3E0C5B7A-9D41-4F2B-8A6E-1C7D2B9F4A60")!
  @MainActor static let shared = WKWebsiteDataStore(forIdentifier: identifier)
  static let movedKey = "AstraSignInStoreMoved"
  static func inflite(_ domain: String) -> Bool {
    let name = domain.lowercased()
    return name == "inflite.ai" || name.hasSuffix(".inflite.ai")
  }
  @MainActor static func view() -> WKWebView {
    let config = WKWebViewConfiguration()
    config.websiteDataStore = shared
    return WKWebView(frame: .zero, configuration: config)
  }
  // Builds before this one kept the sign-in in the default store, beside the
  // ride page. Once, move InFlite's cookies here, so nobody is signed out,
  // then remove everything of inflite.ai's from the default store. Astra
  // accounts keep their credential in Keychain and are not touched. If the
  // copy cannot be confirmed, the default store is left alone and the move
  // is tried again at the next launch.
  @MainActor static func move() async {
    guard !UserDefaults.standard.bool(forKey: movedKey) else { return }
    let old = WKWebsiteDataStore.default()
    let theirs = await old.httpCookieStore.allCookies().filter { inflite($0.domain) }
    for cookie in theirs { await shared.httpCookieStore.setCookie(cookie) }
    let copied = Set(await shared.httpCookieStore.allCookies().map { $0.name + "@" + $0.domain })
    guard theirs.allSatisfy({ copied.contains($0.name + "@" + $0.domain) }) else { return }
    for cookie in theirs {
      await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
        old.httpCookieStore.delete(cookie) { done.resume() }
      }
    }
    let types = WKWebsiteDataStore.allWebsiteDataTypes()
    let records = await withCheckedContinuation { (done: CheckedContinuation<[WKWebsiteDataRecord], Never>) in
      old.fetchDataRecords(ofTypes: types) { done.resume(returning: $0) }
    }
    let sites = records.filter { inflite($0.displayName) }
    if !sites.isEmpty {
      await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
        old.removeData(ofTypes: types, for: sites) { done.resume() }
      }
    }
    UserDefaults.standard.set(true, forKey: movedKey)
  }
  // Sign-out: everything in the sign-in store, and the ride page's store as
  // before the two were separate, so a shared Mac keeps nothing of this
  // rider's in WebKit.
  @MainActor static func clear() async {
    let types = WKWebsiteDataStore.allWebsiteDataTypes()
    for store in [shared, WKWebsiteDataStore.default()] {
      await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
        store.removeData(ofTypes: types, modifiedSince: .distantPast) { done.resume() }
      }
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
  @Published private(set) var astraAccount = false
  // Kept only for the native acknowledgement screen. It deliberately
  // survives an engine restart while the rider is copying their code.
  @Published private(set) var issuedRecoveryCode: String?
  @Published var rememberDevice = false
  @Published private(set) var profiles:[SavedRider] = []
  @Published private(set) var remembered = false
  private var rotations:[String:Task<AstraAccount,Error>] = [:]
  private var standalone: AstraAccount?
  private var entry: AstraEntry?
  @Published private(set) var riding = false { didSet { holdRide(riding) } }
  @Published private(set) var available = false
  @Published private(set) var busy = false
  @Published private(set) var status = ""
  @Published private(set) var pending = ""
  @Published private(set) var canExport = false { didSet { if !canExport { exportsUnreadable = false } } }
  @Published private(set) var exportsUnreadable = false
  @Published private(set) var passport: RidePassport?
  @Published private(set) var paired: [SensorRole: SensorLink] = [:]
  @Published private(set) var pairing: SensorRole?
  @Published var companion = false
  @Published var autoSync = true
  @Published var showingLogin = false
  @Published private(set) var online = false
  private var attempt = UUID()
  private lazy var api = InFlite(store: SignInStore.shared.httpCookieStore)
  private var moved: Task<Void, Never>?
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
  var ready: Bool { engineReady && !checking && !busy && pairing == nil && !showingLogin && issuedRecoveryCode == nil }
  private let world = WorldStore()
  private var index: URL { world.index }
  @Published private(set) var engineReady = false
  @Published private(set) var checking = false
  private let devices = Devices()
  private let fan = FanOutput()
  let displays = RideDisplays()
  let view = NSView()
  let game = Host.rideView()
  private(set) var login = SignInStore.view()
  // macOS throttles, then suspends, a web view that is hidden, minimised or
  // covered by another window (WKPreferences.InactiveSchedulingPolicy.throttle). The ride
  // keeps its trainer control, recorder and timers running there instead.
  // WebKit still pauses drawing (requestAnimationFrame) for a view no one can
  // see; no public API changes that.
  private static func rideView() -> WKWebView {
    let config = WKWebViewConfiguration()
    config.preferences.inactiveSchedulingPolicy = WKPreferences.InactiveSchedulingPolicy.none
    return WKWebView(frame: .zero, configuration: config)
  }
  // While a ride runs: no App Nap or timer coalescing, and no idle system
  // sleep in the middle of a ride. The display may still sleep as set in
  // System Settings. Ended when the ride ends, pauses for sleep or quit, or
  // the trainer is released; the next ride reading takes it again.
  private var rideActivity: NSObjectProtocol?
  private func holdRide(_ active: Bool) {
    if active, rideActivity == nil {
      rideActivity = ProcessInfo.processInfo.beginActivity(
        options: [.userInitiated, .idleSystemSleepDisabled, .latencyCritical],
        reason: "Astra is riding: trainer control and the ride recorder")
    } else if !active, let token = rideActivity {
      ProcessInfo.processInfo.endActivity(token)
      rideActivity = nil
    }
  }
  private var owner: String? {
    didSet {
      if oldValue != owner { passport = nil; entry = nil }
      if owner == nil {
        standalone = nil
        remembered = false
        rememberDevice = false
        astraAccount = false
        companion = false
        pending = ""
        canExport = false
      }
    }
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
      WeakScriptMessageHandler(self), contentWorld: .page, name: "astra")
    moved = Task { await SignInStore.move() }
    devices.trainerPowerAvailable = { [weak self] id in
      guard let self, self.paired[.trainer]?.id == id else { return }
      self.paired[.trainer]?.offersPower = true
    }
    devices.emit = { [weak self] packet in
      guard let self else { return }
      if packet["bytes"] == nil, let id = packet["id"] as? String {
        self.paired = self.paired.filter { $0.value.id != id }
      }
      self.send("astraPeripheral", packet)
    }
    game.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
    watchEngine(15)
    NSWorkspace.shared.notificationCenter.addObserver(
      self, selector: #selector(sleep), name: NSWorkspace.willSleepNotification, object: nil)
  }
  // A patched engine that has not reached ready falls back to the last
  // working one. The bundled engine has nothing to fall back to, and the home
  // screen otherwise shows "Opening ride engine…" for ever: say what is
  // happening, then after 45 s in all how to recover, and note it in
  // diagnostics. Reloading a slow engine would only restart its load.
  private var engineSlow = false
  // One check pending at a time: a reload after the ride view closed starts
  // the watch again only when the last check has already run.
  private var engineWatched = false
  private func watchEngine(_ seconds: TimeInterval) {
    engineWatched = true
    DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { [weak self] in self?.engineTimeout() }
  }
  private func engineTimeout() {
    engineWatched = false
    guard !engineReady, !rideViewStopped else { return }
    if world.canRestore {
      world.fallback()
      game.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
      watchEngine(15)
    } else if !engineSlow {
      engineSlow = true
      status = "The ride engine is taking longer than usual to open…"
      watchEngine(30)
    } else {
      AstraDiagnostics.shared.report("ride-view", "The bundled ride engine did not open within 45 seconds.", place: "WKWebView")
      status = "The ride engine didn’t open. Quit and reopen Astra. If it happens again, choose Help → Contact support."
    }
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
        let raw = try await WorldFeed.fetch("world.json", WorldStore.limit)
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
          if world.restored {
            _ = alert("Bundled engine selected", "Quit and reopen Astra to use it.")
            return
          }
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
        let raw = try await WorldFeed.fetch("world.json", WorldStore.limit)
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
        AstraDiagnostics.shared.record("update", "The ride-engine update did not finish.")
        _ = alert("Couldn’t update Astra", error.localizedDescription)
      }
    }
  }
  func webViewWebContentProcessDidTerminate(_ browser: WKWebView) {
    if browser !== game {
      if browser === login && showingLogin { cancelSignIn(); status = "Sign-in closed. Try again." }
      return
    }
    let wasRiding = riding, wasSignedIn = owner != nil
    cancelSignIn()
    resetRide()
    rider = nil
    if let session = standalone, AstraDeparture.rendererFailure.revokesSession(remembered:remembered) {
      Task { await session.logout() }
    }
    if !astraAccount { api.reset() }
    AstraDiagnostics.shared.report("ride-view", "The ride view closed unexpectedly. The ride was not resumed.", place: "WKWebView")
    if !engineReady && world.canRestore { world.fallback() }
    // Start again at the account selector. Never silently resume a trainer
    // target or transfer the interrupted ride to another account.
    engineReady = false
    online = false
    owner = nil
    rideViewEnds.append(ProcessInfo.processInfo.systemUptime)
    if rideViewEnds.count > 3 { rideViewEnds.removeFirst() }
    guard Self.reloadsRideView(after: rideViewEnds) else {
      // Loading it again would only end the same way. The engine check stays
      // quiet too (engineTimeout), so this message is the one that remains.
      rideViewStopped = true
      status = Self.rideViewStoppedNotice
      AstraDiagnostics.shared.report("ride-view", "The ride view closed three times within a minute and was not reloaded.", place: "WKWebView")
      return
    }
    if let notice = Self.restartNotice(riding: wasRiding, signedIn: wasSignedIn) { status = notice }
    game.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
    if !engineWatched { watchEngine(15) }
  }
  // A ride view that ends on every load must not be reloaded for ever. At its
  // third end within a minute it is left closed, and the rider is told to
  // reopen Astra. An end after a longer healthy spell reloads as before.
  // `ends` is when each end happened, in seconds, the latest last.
  private var rideViewEnds: [TimeInterval] = []
  private var rideViewStopped = false
  static func reloadsRideView(after ends: [TimeInterval]) -> Bool {
    guard let latest = ends.last else { return true }
    return ends.filter { latest - $0 < 60 }.count < 3
  }
  static let rideViewStoppedNotice =
    "The ride engine keeps closing. Quit and reopen Astra. Any unfinished ride is kept on this Mac. If it happens again, choose Help → Contact support."
  // Why the account selector is back after the ride view's process ended. The
  // recorder keeps the unfinished ride on this Mac and offers it when the
  // same rider opens a ride again. A rider not yet signed in is told nothing.
  static func restartNotice(riding: Bool, signedIn: Bool) -> String? {
    if riding { return "The ride view closed unexpectedly. Sign in again to recover your ride." }
    return signedIn ? "The ride engine restarted. Sign in again to continue." : nil
  }
  @objc func sleep() { suspend() }
  // Pause the ride and release the trainer. astraSleep returns the recorder's
  // save of the unfinished ride, so `saved` runs once that write has finished
  // (or the page could not make it). Quitting waits for it.
  func suspend(_ saved: (() -> Void)? = nil) {
    holdRide(false)
    relay.stop()
    fan.stop()
    download?.cancel()
    displays.stop()
    game.callAsyncJavaScript("await window.astraSleep?.(); return true", arguments: [:], in: nil, in: .page) { _ in
      saved?()
    }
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
    entry = nil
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
      self.paired.selectSensor(SensorLink(id: id, name: info["name"] as? String ?? role.label), as: role)
      if role == .trainer { self.devices.inspectTrainerPower(id) }
    }
  }
  func launch(_ destination: RideDestination = .ride, watch: Bool = false, option:String = "", favorite:Int? = nil) {
    guard ready, owner != nil, !riding, destination.available(online: online), !watch || online else { return }
    if astraAccount {
      guard online, !watch, destination != .clubhouse else { return }
      let ticket = attempt
      busy = true
      status = "Checking your Astra account…"
      verifyStandalone { [weak self] verified in
        guard let self, self.attempt == ticket else { return }
        self.busy = false
        if verified { self.enter(destination,watch:false,option:option,favorite:favorite) }
      }
    } else { enter(destination,watch:watch,option:option,favorite:favorite) }
  }
  private func enter(_ destination: RideDestination, watch: Bool, option:String, favorite:Int?) {
    guard ready, let owner, !riding else { return }
    download?.cancel()
    let links = Dictionary(uniqueKeysWithValues: paired.map { ($0.key.rawValue, $0.value.id) })
    var options: [String: Any] = ["watch":watch, "companion":online && companion,
      "sensors":links, "autoSync":autoSync, "destination":destination.rawValue]
    options["option"] = option
    if let favorite { options["favorite"] = favorite }
    status = ""
    busy = true
    let id = UUID()
    launchID = id
    if astraAccount {
      entry = AstraEntry(owner:owner,id:id)
      options["entry"] = id.uuidString
    }
    game.callAsyncJavaScript("return await window.astraLaunch(options)", arguments: ["options":options],
      in: nil, in: .page) { [weak self] result in
        guard let self, self.launchID == id, self.owner == owner else { return }
        self.busy = false
        defer { self.entry = nil }
        guard (!self.astraAccount || self.entry?.consumed == true),
          RelayHandoff.accepted(result) else {
          self.resetRide()
          if self.status.isEmpty { self.status = "Couldn’t open the ride. Please try again." }
          return
        }
        self.riding = true
        self.view.window?.makeFirstResponder(self.game)
      }
  }
  func exportPending() { send("astraExportPending", true) }

  func clearAccessMessage() {
    guard ready, owner == nil || astraAccount, !riding, !status.isEmpty else { return }
    status = ""
  }

  func dismissRecoveryCode() { issuedRecoveryCode = nil }

  private func accessFailure(_ error:Error, denied:String, changingPassword:Bool = false) {
    busy = false
    switch error {
    case AstraAccount.Failure.invalid, AstraAccount.Failure.denied:
      status = denied
    case AstraAccount.Failure.limited:
      status = "Too many attempts. Wait a few minutes and try again."
    case AstraAccount.Failure.expired:
      expireStandalone()
    case AstraAccount.Failure.conflict:
      status = "The recovery code changed on another device. Try again for a new one."
    case AstraAccount.Failure.missingCode:
      status = astraAccount ? "Astra couldn’t display your recovery code. Generate a new one."
        : "Sign in with your new password and generate a recovery code from your account menu."
    default:
      status = changingPassword
        ? "Astra couldn’t confirm the change. Reconnect and try signing in with the new password."
        : "Couldn’t reach Astra. Check your connection and try again."
    }
  }

  func checkAstraKey(_ key:String, accepted:@escaping () -> Void) {
    guard ready, owner == nil, !riding else { return }
    let ticket = UUID()
    attempt = ticket
    busy = true
    status = ""
    Task {
      do {
        try await AstraAccount.check(key)
        guard ticket == attempt, owner == nil else { return }
        busy = false
        accepted()
      } catch {
        guard ticket == attempt else { return }
        accessFailure(error,denied:"This key is unavailable. Check the key or sign in if you’ve used it before.")
      }
    }
  }

  func signInAstra(handle:String, password:String, key:String?, recoveryCode:String?) {
    guard ready, owner == nil, !riding else { return }
    let ticket = UUID()
    attempt = ticket
    busy = true
    status = ""
    Task {
      do {
        let (account,code) = try await AstraAccount.signIn(handle:handle,password:password,
          key:key,recoveryCode:recoveryCode)
        guard attempt == ticket, owner == nil else { await account.logout(); return }
        issuedRecoveryCode = code
        await openAstra(account,ticket:ticket)
      } catch {
        guard attempt == ticket else { return }
        let denied = recoveryCode != nil ? "Check your username and most recent recovery code."
          : key != nil ? "Choose another username or check your licence key again."
          : "Check your Astra username and password."
        accessFailure(error,denied:denied,changingPassword:key != nil || recoveryCode != nil)
      }
    }
  }

  func finishPhone(_ challenge:PhoneChallenge,handle:String) {
    guard ready, owner == nil, !riding else { return }
    rememberDevice = false
    let ticket = UUID()
    attempt = ticket
    busy = true
    status = ""
    Task {
      do {
        let account = try await AstraAccount.finishPhone(challenge,handle:handle)
        guard attempt == ticket, owner == nil else { await account.logout(); return }
        await openAstra(account,ticket:ticket)
      } catch {
        guard attempt == ticket else { return }
        busy = false
        status = "Couldn’t confirm sign-in. Get a new code and approve it on your phone."
      }
    }
  }

  private func openAstra(_ account:AstraAccount,ticket:UUID) async {
    let requested = rememberDevice
    rememberDevice = false
    var stored = false
    if requested, let rider = SavedRider(id:account.id,handle:account.handle) {
      let old = RiderKeychain.read(rider.id)
      if let token = try? await account.trust() {
        guard ticket == attempt, owner == nil else { await account.logout(); return }
        stored = RiderKeychain.store(rider,token:token,replacing:old)
        if stored, let old, old != token { Task { await AstraAccount.forget(old) } }
        if !stored { Task { await AstraAccount.forget(token) } }
        profiles = RiderKeychain.profiles()
      }
    }
    guard ticket == attempt, owner == nil else { await account.logout(); return }
    connect(account.rider,online:true,standalone:account,remembered:stored,
      notice:requested && !stored ? "Couldn’t remember this rider. Sign in again next time." : "")
  }

  func forget(_ rider:SavedRider) {
    guard ready, owner == nil, !riding else { return }
    let token = RiderKeychain.read(rider.id)
    guard RiderKeychain.remove(rider.id) else {
      status = "Unlock your Mac keychain to forget this rider."
      return
    }
    profiles = RiderKeychain.profiles()
    if let token { Task { await AstraAccount.forget(token) } }
  }

  // Device refresh is single-flight. Parallel Companion and ride-start
  // checks must never present the same one-use token twice.
  private func rotate(_ rider:SavedRider) async throws -> AstraAccount {
    if let rotation = rotations[rider.id] { return try await rotation.value }
    let task = Task<AstraAccount,Error> {
      guard let old = RiderKeychain.read(rider.id) else { throw AstraAccount.Failure.expired }
      do {
        let (fresh,token) = try await AstraAccount.refresh(rider,credential:old)
        // The server already consumed the old token. Complete its atomic
        // replacement even after a renderer restart. Forget and sign-out
        // delete the item, so a late result cannot re-create it. Callers
        // check their own attempt before exposing a rider to WebKit.
        guard RiderKeychain.store(rider,token:token,replacing:old) else {
          await fresh.logout()
          throw AstraAccount.Failure.expired
        }
        return fresh
      } catch AstraAccount.Failure.expired {
        RiderKeychain.remove(rider.id,matching:old)
        profiles = RiderKeychain.profiles()
        throw AstraAccount.Failure.expired
      }
    }
    rotations[rider.id] = task
    defer { rotations[rider.id] = nil }
    return try await task.value
  }

  func choose(_ rider:SavedRider) {
    guard ready, owner == nil, !riding, profiles.contains(rider) else { return }
    let ticket = UUID()
    attempt = ticket
    busy = true
    status = "Checking saved rider…"
    Task {
      do {
        let account = try await rotate(rider)
        guard attempt == ticket, owner == nil else { return }
        connect(account.rider,online:true,standalone:account,remembered:true)
      } catch {
        guard ticket == attempt else { return }
        busy = false
        if case AstraAccount.Failure.expired = error {
          status = "This saved sign-in has expired. Use your password or phone."
        } else { status = "Couldn’t reach Astra. Connect to the internet and try again." }
      }
    }
  }

  private func withSession<T>(_ account:AstraAccount,
                              _ work:(AstraAccount) async throws -> T) async throws -> T {
    let ticket = attempt
    do { return try await work(account) }
    catch AstraAccount.Failure.expired {
      guard ticket == attempt, owner == account.id, let current = standalone,
        remembered, let rider = SavedRider(id:account.id,handle:account.handle)
      else { throw AstraAccount.Failure.expired }
      let active:AstraAccount
      if current.sameSession(account) {
        active = try await rotate(rider)
        guard ticket == attempt, owner == account.id, standalone != nil else { throw AstraAccount.Failure.invalid }
        standalone = active
      } else { active = current }
      return try await work(active)
    }
  }

  func renewAstraCode(password:String) {
    guard ready, !riding, astraAccount, let account = standalone, account.id == owner else { return }
    let ticket = attempt
    busy = true
    status = ""
    Task {
      do {
        let code = try await withSession(account) { try await $0.renew(password:password) }
        guard ticket == attempt, account.id == owner else { return }
        issuedRecoveryCode = code
        busy = false
      } catch {
        guard ticket == attempt, account.id == owner else { return }
        accessFailure(error,denied:"Check your current Astra password and try again.")
      }
    }
  }
  // A denied session must never fall through to InFlite. Keep the open
  // recorder available for local export until the rider returns home.
  private func expireStandalone() {
    standalone = nil
    status = "Your Astra session expired. Sign in again to ride."
    if riding {
      fan.stop()
      game.evaluateJavaScript("window.astraSleep?.()")
    } else {
      // While astraLaunch has not answered, the page counts the ride as open:
      // it would refuse this sign-out and every later launch, and nothing
      // would clear `busy`. Nothing is recorded yet, so start the page again.
      let opening = entry != nil
      resetRide()
      owner = nil
      rider = nil
      online = false
      if opening {
        busy = false
        engineReady = false
        game.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
        if !engineWatched { watchEngine(15) }
      } else {
        send("astraSignedIn", [:])
      }
    }
  }
  private func verifyStandalone(_ complete: @escaping (Bool) -> Void) {
    guard astraAccount, let account = standalone, owner == account.id else { return complete(false) }
    let ticket = attempt
    Task {
      do {
        try await withSession(account) { try await $0.verify() }
        guard ticket == attempt, owner == account.id, standalone != nil else { return complete(false) }
        status = ""
        complete(true)
      } catch {
        guard ticket == attempt, owner == account.id else { return complete(false) }
        if case AstraAccount.Failure.expired = error { expireStandalone() }
        else { status = "Reconnect to check your Astra account and try again." }
        complete(false)
      }
    }
  }

  func signIn(afterReturn: Bool = false) {
    guard ready, !riding, !astraAccount else { return }
    let ticket = UUID()
    attempt = ticket
    busy = true
    status = "Checking InFlite…"
    Task {
      await moved?.value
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
          login = SignInStore.view()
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
    guard ready, !riding, owner == nil else { return }
    guard let account = Offline.read() else {
      available = false
      status = "Sign in again to renew offline riding."
      return
    }
    busy = true
    connect(account, online: false)
  }
  private func connect(_ account: [String: Any], online active: Bool, standalone: AstraAccount? = nil,
                       remembered:Bool = false, notice:String = "") {
    guard let id = account["id"] as? String else { busy = false; return }
    if owner != id {
      resetRide()
      companion = false
      autoSync = true
      pending = ""
      canExport = false
    }
    owner = id
    self.remembered = remembered
    self.standalone = standalone
    astraAccount = standalone != nil
    online = active
    let ticket = attempt
    game.callAsyncJavaScript("await window.astraSignedIn(account); return true",
      arguments: ["account":account], in: nil, in: .page) { [weak self] result in
        guard let self, self.attempt == ticket, self.owner == id else { return }
        self.busy = false
        guard RelayHandoff.accepted(result) else {
          if let session = self.standalone, AstraDeparture.rendererFailure.revokesSession(remembered:self.remembered) {
            Task { await session.logout() }
          }
          self.owner = nil
          self.rider = nil
          self.online = false
          self.status = "Couldn’t open this rider. Sign in again."
          return
        }
        if active && !self.astraAccount { Offline.grant(id) }
        self.status = notice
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
    confirm.addButton(withTitle: "Cancel").keyEquivalent = "\u{1b}"
    // A sheet on the ride window, so trainer heartbeats and WebKit messages
    // keep flowing while the rider decides. runModal only without a window.
    guard let window = browser.window, window.attachedSheet == nil else {
      return completionHandler(confirm.runModal() == .alertFirstButtonReturn)
    }
    confirm.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
  }
  func signOut(switching:Bool = false) {
    guard !riding, ready else { return }
    cancelSignIn()
    busy = true
    let wasAstra = astraAccount, session = standalone
    let departure:AstraDeparture = switching ? .switchRider : .signOut
    let keep = !departure.revokesSession(remembered:remembered)
    let prior = session.flatMap { !keep ? RiderKeychain.read($0.id) : nil }
    let removed = session.map { keep || RiderKeychain.remove($0.id) } ?? true
    profiles = RiderKeychain.profiles()
    if !wasAstra { api.reset() }
    owner = nil
    rider = nil
    status = ""
    online = false
    if !wasAstra { available = false }
    companion = false
    pending = ""
    canExport = false
    resetRide()
    send("astraSignedIn", [:])
    if wasAstra {
      busy = false
      if !removed { status = "Unlock your keychain and forget this rider to remove the saved sign-in." }
      if let session, !keep {
        Task {
          await session.logout()
          if let prior { await AstraAccount.forget(prior) }
        }
      }
      return
    }
    Offline.revoke()
    Task { [weak self] in
      await SignInStore.clear()
      self?.busy = false
    }
  }
  private func request(_ p: [String: Any], _ reply: @escaping Reply) {
    guard let owner, online else { return reply(nil, "Reconnect to InFlite.") }
    let ticket = attempt
    if astraAccount {
      guard let account = standalone, owner == account.id else { return reply(nil,"Sign in to Astra.") }
      Task {
        do {
          let result = try await withSession(account) { try await $0.ride(p) }
          guard ticket == attempt, self.owner == owner, standalone != nil else { return reply(nil,"Check account.") }
          reply(result,nil)
        } catch {
          if ticket == attempt, self.owner == owner, case AstraAccount.Failure.expired = error {
            expireStandalone()
          }
          reply(nil,"Check your Astra connection.")
        }
      }
      return
    }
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
      profiles = RiderKeychain.profiles()
      available = Offline.read() != nil
      FileHandle.standardError.write(Data("Astra ride engine ready\n".utf8))
      if engineSlow { self.status = ""; engineSlow = false }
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
      if astraAccount && standalone == nil { expireStandalone() }
      return reply(true, nil)
    case "status":
      if let text = q["text"] as? String { status = String(text.prefix(200)) }
      return reply(true, nil)
    case "sync":
      guard !astraAccount, q["owner"] as? String == owner, owner != nil else { return reply(nil, "Check account.") }
      pending = q["text"] as? String ?? ""
      canExport = q["canExport"] as? Bool == true
      // The export is the first unsynced FIT, or else the set-aside
      // unreadable queue. The page may say which; otherwise its status reads
      // "Unreadable sync data kept" only when no FIT is waiting.
      exportsUnreadable = canExport && ((q["exports"] as? String).map { $0 == "unreadable" }
        ?? pending.hasPrefix("Unreadable sync data"))
      return reply(true, nil)
    default: break
    }
    guard let owner else { return reply(nil, "Sign in to Astra.") }
    switch action {
    case "begin":
      guard astraAccount, standalone != nil, busy, !riding, q["owner"] as? String == owner
      else { return reply(false,nil) }
      return reply(entry?.consume(owner:owner,id:q["entry"] as? String) == true,nil)
    case "verifyAstra":
      guard astraAccount, riding, q["owner"] as? String == owner else { return reply(false,nil) }
      verifyStandalone { reply($0,nil) }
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
        if riding { holdRide(true) }
        displays.feed(fields)
      } else { displays.stop() }
      return reply(true, nil)
    case "surface":
      DispatchQueue.global(qos: .userInitiated).async {
        let encoded: String
        do { encoded = try Surface.make().base64EncodedString() }
        catch {
          let message = error.localizedDescription
          DispatchQueue.main.async { reply(nil, message) }
          return
        }
        DispatchQueue.main.async { reply(encoded, nil) }
      }
    case "api": request(q, reply)
    case "relay":
      guard !astraAccount, online, riding, q["owner"] as? String == owner, let id = q["id"] as? String else {
        return reply(false, nil)
      }
      switch q["op"] as? String {
      case "open":
        guard let token = q["token"] as? String else { return reply(false, nil) }
        let ride = launchID
        let started = relay.start(id, token: token) { [weak self] event in
          guard let self, self.riding, self.online, self.launchID == ride, self.owner == owner,
            self.game.url?.standardizedFileURL == self.index.standardizedFileURL else { return false }
          // The completion-handler overload defaults its handler to nil and returns Void.
          // `try? await` binds that overload, so the result is always () and a Bool cast
          // never succeeds. Ask for the script result explicitly, and copy the packet
          // before it crosses into WebKit.
          let game = self.game
          let packet = RelayHandoff.packet(event)
          return await withCheckedContinuation { (done: CheckedContinuation<Bool, Never>) in
            game.callAsyncJavaScript(
              "return window.astraRelayEvent?.(packet)",
              arguments: ["packet": packet],
              in: nil,
              in: .page
            ) { result in
              done.resume(returning: RelayHandoff.accepted(result))
            }
          }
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
      guard owner == q["owner"] as? String, let key = q["key"] as? String, !astraAccount || !key.hasPrefix("pending"),
        // "pending-unreadable" is a damaged sync queue set aside for export.
        // Standalone Astra accounts never sync to InFlite, so neither exists for them.
        ["ride-in-progress", "astra", "alpine-kit", "rider", "pending", "pending-unreadable", "sensors", "earth",
         "astra-preferences"].contains(key)
      else { return reply(nil, "Check account.") }
      do {
        let scope = astraAccount ? "astra-account:" + owner : owner
        let hash = SHA256.hash(data: Data(scope.utf8)).map { String(format: "%02x", $0) }.joined()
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
