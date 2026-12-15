import AppKit
import CryptoKit
import Security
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

@MainActor
final class Host: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
  private let site = URL(string: "https://fitness.inflite.ai/")!
  private let index = Bundle.main.resourceURL!.appendingPathComponent("World/index.html")
  private let devices = Devices()
  let view = NSView()
  let game = WKWebView()
  private let login = WKWebView()
  private var owner: String?
  private var online = false
  private var probe: Timer?
  private var probing = false
  private var signing = false

  override init() {
    super.init()
    for browser in [game, login] {
      browser.navigationDelegate = self
      browser.uiDelegate = self
      browser.translatesAutoresizingMaskIntoConstraints = false
      view.addSubview(browser)
      NSLayoutConstraint.activate([
        browser.leadingAnchor.constraint(equalTo: view.leadingAnchor),
        browser.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        browser.topAnchor.constraint(equalTo: view.topAnchor),
        browser.bottomAnchor.constraint(equalTo: view.bottomAnchor),
      ])
    }
    login.isHidden = true
    game.configuration.userContentController.addScriptMessageHandler(
      self, contentWorld: .page, name: "astra")
    devices.emit = { [weak self] packet in self?.send("astraPeripheral", packet) }
    game.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
    NSWorkspace.shared.notificationCenter.addObserver(
      self, selector: #selector(sleep), name: NSWorkspace.willSleepNotification, object: nil)
  }
  @objc func sleep() {
    game.evaluateJavaScript("window.astraSleep?.()")
    devices.stop()
  }
  private func send(_ fn: String, _ value: [String: Any]) {
    game.callAsyncJavaScript(
      "return window[fn]?.(value)", arguments: ["fn": fn, "value": value], in: nil, in: .page,
      completionHandler: nil)
  }
  private func begin() {
    signing = true
    login.isHidden = false
    login.load(URLRequest(url: site))
    probe?.invalidate()
    probe = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in
      Task { @MainActor in self?.checkAccount() }
    }
  }
  func cancelSignIn() {
    guard signing else { return }
    probe?.invalidate()
    signing = false
    login.isHidden = true
    login.stopLoading()
  }
  private func checkAccount() {
    guard signing, !probing, login.url?.host == site.host, login.url?.scheme == "https",
      !login.isLoading
    else { return }
    probing = true
    login.callAsyncJavaScript(
      """
      const r = await fetch('/api/fitness/me',{cache:'no-store',signal:AbortSignal.timeout(9000)});
      const m=await r.json();
      if(!m.signedIn)return null;
      return JSON.parse(JSON.stringify({id:m.id,name:m.name,data:{prefs:m.data?.prefs||{},workouts:m.data?.workouts||[],profile:m.data?.profile||{}},
        acts:(m.acts||[]).filter(a=>!a.indoor&&a.sport==='ride').map(a=>({id:a.id,file:a.file,start:a.start,name:a.name,sport:a.sport}))}));
      """, arguments: [:], in: nil, in: .page
    ) { [weak self] result in
      guard let self else { return }
      probing = false
      guard signing, case .success(let raw) = result, let account = raw as? [String: Any],
        let id = account["id"] as? String, !id.isEmpty
      else { return }
      cancelSignIn()
      owner = id
      online = true
      Offline.grant(id)
      send("astraSignedIn", account)
    }
  }
  func webView(
    _ browser: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    guard let url = action.request.url else { return decisionHandler(.cancel) }
    if browser === game {
      return decisionHandler(
        url.isFileURL && url.standardizedFileURL == index.standardizedFileURL ? .allow : .cancel)
    }
    let host = url.host ?? ""
    let valid = url.scheme == "https" && (host == "inflite.ai" || host.hasSuffix(".inflite.ai"))
    if valid && action.targetFrame == nil {
      browser.load(action.request)
      return decisionHandler(.cancel)
    }
    decisionHandler(valid ? .allow : .cancel)
  }
  func webView(
    _ browser: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
    initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void
  ) {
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
  private func signOut(_ reply: @escaping Reply) {
    owner = nil
    online = false
    devices.stop()
    Offline.revoke()
    cancelSignIn()
    login.loadHTMLString("", baseURL: nil)
    let store = login.configuration.websiteDataStore
    store.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast)
    { reply(true, nil) }
  }
  private func request(_ p: [String: Any], _ reply: @escaping Reply) {
    guard let owner, online, p["owner"] as? String == owner, login.url?.host == site.host,
      login.url?.scheme == "https",
      let path = p["path"] as? String, let method = p["method"] as? String
    else { return reply(nil, "Reconnect to InFlite.") }
    let valid =
      method == "POST"
      ? [
        "/api/fitness/acts", "/api/fitness/ride-weather", "/api/fitness/ride-world",
        "/api/fitness/astra",
      ].contains(path)
      : method == "GET"
        && (["/api/fitness/weather", "/api/fitness/routes/plan"].contains(path)
          || path.range(of: "^/api/fitness/acts/[A-Za-z0-9_-]{1,40}$", options: .regularExpression)
            != nil)
    guard valid else { return reply(nil, "Unknown ride operation.") }
    login.callAsyncJavaScript(
      """
      if(location.origin!=="https://fitness.inflite.ai")throw Error("Sign in again.");
      const headers={"X-Inflite-Route-Owner":q.owner};
      let body=q.body;
      if(q.path==="/api/fitness/acts"){
        const bytes=Uint8Array.from(atob(body.file),c=>c.charCodeAt(0)),form=new FormData();
        form.append("file",new Blob([bytes]),"Astra.fit");form.append("meta",body.meta);body=form;
      } else if(body)headers["Content-Type"]="application/json";
      const r=await fetch(q.path,{method:q.method,body,headers,cache:"no-store",signal:AbortSignal.timeout(30000)});
      const binary=r.ok&&q.path.startsWith("/api/fitness/acts/");
      if(!binary)return {status:r.status,body:await r.text()};
      const content=new Uint8Array(await r.arrayBuffer());let s="";
      for(let i=0;i<content.length;i+=16384)s+=String.fromCharCode(...content.subarray(i,i+16384));
      return {status:r.status,binary:true,body:btoa(s)};
      """, arguments: ["q": p], in: nil, in: .page
    ) { [weak self] result in
      guard let self, self.owner == owner, case .success(let raw) = result,
        let r = raw as? [String: Any]
      else { return reply(nil, "Check the InFlite connection.") }
      if r["status"] as? Int == 401 {
        self.owner = nil
        online = false
        Offline.revoke()
        devices.stop()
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
      let available = Offline.read() != nil
      FileHandle.standardError.write(Data("Astra ride engine ready\n".utf8))
      return reply(["available": available], nil)
    case "sign":
      begin()
      return reply(true, nil)
    case "out": return signOut(reply)
    case "offline":
      guard let me = Offline.read(), let id = me["id"] as? String else {
        return reply(nil, "Sign in again to ride offline.")
      }
      owner = id
      online = false
      return reply(me, nil)
    default: break
    }
    guard let owner else { return reply(nil, "Sign in to Astra.") }
    switch action {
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
    case "bluetooth": devices.perform(q["params"] as? [String: Any] ?? [:], reply)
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
        ["ride-in-progress", "astra", "alpine-kit", "rider", "pending", "sensors"].contains(key)
      else { return reply(nil, "Check account.") }
      do {
        let hash = SHA256.hash(data: Data(owner.utf8)).map { String(format: "%02x", $0) }.joined()
        let base = URL.applicationSupportDirectory.appendingPathComponent("Astra/" + hash)
        try FileManager.default.createDirectory(
          at: base, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let file = base.appendingPathComponent(key + ".json")
        if action == "get" {
          return reply(
            FileManager.default.fileExists(atPath: file.path)
              ? try String(contentsOf: file, encoding: .utf8) : "null", nil)
        }
        if action == "put", let value = q["value"] as? String {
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
