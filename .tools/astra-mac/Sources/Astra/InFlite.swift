import CryptoKit
import Foundation
import WebKit

// The sign-in sheet owns the site's credentials. It has no ride bridge, no
// sensor access and never navigates into an InFlite app after authentication.
enum SignInRoute: Equatable {
  case form, returned, blocked

  static func start() -> URL {
    let digest = Data(SHA256.hash(data: Data(UUID().uuidString.utf8)))
    let ask = digest.base64EncodedString().replacingOccurrences(of: "+", with: "-")
      .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    return URL(string: "https://inflite.ai/auth/#signin=fitness&ask=\(ask)&jar=shared&back=https%3A%2F%2Finflite.ai%2Ffitness%2F")!
  }

  static func classify(_ url: URL) -> SignInRoute {
    guard let c = URLComponents(url: url, resolvingAgainstBaseURL: false),
      c.scheme == "https", c.port == nil, c.user == nil, c.password == nil, c.query == nil
    else { return .blocked }
    if c.host == "inflite.ai" && c.percentEncodedPath == "/auth/" { return .form }
    let home = (c.host == "inflite.ai" && ["/fitness/", "/fitness"].contains(c.percentEncodedPath))
      || (c.host == "fitness.inflite.ai" && c.percentEncodedPath == "/")
    // The shared sign-in return contains no credential. Never trust the URL
    // as proof of identity. The native client verifies /me before enabling Ride.
    if home && (c.fragment == nil || c.fragment?.components(separatedBy: "&").first == "signin=shared") {
      return .returned
    }
    return .blocked
  }
}

private final class DirectOnly: NSObject, URLSessionTaskDelegate {
  func urlSession(_ session: URLSession, task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
    completionHandler: @escaping (URLRequest?) -> Void) {
    completionHandler(nil)
  }
}

// The signed presence request grants one connection to one fixed destination.
// Never put the grant in a URL, attach account cookies, or follow redirects.
@MainActor
final class RideRelay: NSObject, URLSessionWebSocketDelegate {
  static let endpoint = URL(string: "wss://fitness.inflite.ai/api/fitness/ride-stream")!
  static func protocols(_ token: String) -> [String]? {
    guard token.utf8.count == 96, token.wholeMatch(of: #/[0-9a-f]{96}/#) != nil else { return nil }
    return ["astra-v1", "a" + token]
  }
  static func configuration() -> URLSessionConfiguration {
    let config = URLSessionConfiguration.ephemeral
    config.httpAdditionalHeaders = ["Origin": InFlite.origin]
    config.httpShouldSetCookies = false
    config.httpCookieStorage = nil
    config.urlCredentialStorage = nil
    config.urlCache = nil
    return config
  }
  private var session: URLSession?
  private var socket: URLSessionWebSocketTask?
  private var id: String?
  private var deliver: (@MainActor ([String: String]) async -> Bool)?
  private var opened = false
  private var writing = false

  func start(_ id: String, token: String, deliver: @escaping @MainActor ([String: String]) async -> Bool) -> Bool {
    guard socket == nil, id.wholeMatch(of: #/[0-9a-f]{32}/#) != nil,
      let protocols = Self.protocols(token) else { return false }
    let connection = URLSession(configuration: Self.configuration(), delegate: self, delegateQueue: nil)
    let task = connection.webSocketTask(with: Self.endpoint, protocols: protocols)
    task.maximumMessageSize = 512
    self.id = id
    self.deliver = deliver
    session = connection
    socket = task
    task.resume()
    return true
  }
  func stop(_ requested: String? = nil) {
    guard let id, requested == nil || requested == id else { return }
    self.id = nil
    opened = false
    writing = false
    socket?.cancel(with: .goingAway, reason: nil)
    socket = nil
    session?.invalidateAndCancel()
    session = nil
    if requested == nil, let deliver {
      Task { _ = await deliver(["id":id, "type":"close"]) }
    }
    deliver = nil
  }
  func write(_ id: String, text: String) async -> Bool {
    guard id == self.id, let task = socket, opened, !writing, (1...256).contains(text.utf8.count) else { return false }
    writing = true
    do {
      try await task.send(.string(text))
      guard task === socket else { return false }
      writing = false
      return true
    } catch {
      if task === socket { stop() }
      return false
    }
  }
  nonisolated func urlSession(_ session: URLSession, task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
    completionHandler: @escaping (URLRequest?) -> Void) {
    completionHandler(nil)
  }
  nonisolated func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    Task { @MainActor in if task === self.socket { self.stop() } }
  }
  nonisolated func urlSession(_ session: URLSession, webSocketTask task: URLSessionWebSocketTask,
    didCloseWith closeCode: URLSessionWebSocketTask.CloseCode, reason: Data?) {
    Task { @MainActor in if task === self.socket { self.stop() } }
  }
  nonisolated func urlSession(_ session: URLSession, webSocketTask task: URLSessionWebSocketTask,
    didOpenWithProtocol selected: String?) {
    Task { @MainActor in await self.receive(task, selected: selected) }
  }
  private func receive(_ task: URLSessionWebSocketTask, selected: String?) async {
    guard task === socket, let id, let deliver else { return }
    defer { if task === socket { stop() } }
    guard selected == "astra-v1" else { return }
    opened = true
    guard await deliver(["id":id, "type":"open"]) else { return }
    // Await the WebKit consumer for each packet. Never enqueue a backlog
    // behind a stalled render thread or forward data to a replacement ride.
    while task === socket {
      guard let message = try? await task.receive(), task === socket,
        case .string(let text) = message, (1...512).contains(text.utf8.count),
        await deliver(["id":id, "type":"message", "data":text]) else { return }
    }
  }
}

// Standalone accounts never use the InFlite cookie jar. The only WebKit
// account projection is rider. Secrets never reach the web engine.
@MainActor
struct AstraAccount {
  let id: String
  let handle: String
  private let token: String
  var rider: [String: Any] { ["id":id, "name":handle, "astraAccount":true] }
  private struct Identity: Decodable { let id, handle: String; let token: String? }
  enum Failure: Error { case invalid, denied, expired, limited, offline, conflict, missingCode }
  static let path = "/api/fitness/astra-licence"
  init(_ bytes: Data, expected: String) throws {
    let value = try JSONDecoder().decode(Identity.self,from:bytes)
    guard value.handle == expected, value.handle.wholeMatch(of:#/[a-z0-9_]{3,24}/#) != nil,
      value.id.wholeMatch(of:#/astra-[a-f0-9]{32}/#) != nil,
      let token = value.token, token.wholeMatch(of:#/[a-f0-9]{64}/#) != nil
    else { throw Failure.invalid }
    id = value.id
    handle = value.handle
    self.token = token
  }
  private static func post(_ fields: [String: Any],road:Bool = false) throws -> URLRequest {
    let data = try JSONSerialization.data(withJSONObject:fields,options:[.withoutEscapingSlashes])
    guard data.count <= (road ? InFlite.roadLimit : 8192) else { throw Failure.invalid }
    var request = URLRequest(url:URL(string:InFlite.origin + (road ? InFlite.roadPath : path))!)
    request.httpMethod = "POST"
    request.httpShouldHandleCookies = false
    request.timeoutInterval = road ? 60 : 15
    request.setValue(InFlite.origin,forHTTPHeaderField:"Origin")
    request.setValue("application/json",forHTTPHeaderField:"Content-Type")
    request.httpBody = data
    return request
  }
  // Accept pasted codes with optional spaces and hyphens. Check ASCII
  // before case conversion so lookalike characters cannot become valid.
  static func validCode(_ raw:String, recovery:Bool) -> Bool {
    guard (1...96).contains(raw.utf8.count), raw.wholeMatch(of:#/[A-Za-z0-9 -]+/#) != nil else { return false }
    let value = raw.filter { $0 != "-" && $0 != " " }.uppercased()
    return recovery ? value.wholeMatch(of:#/ASTRAR[A-F0-9]{32}/#) != nil
      : value.wholeMatch(of:#/ASTRA[A-F0-9]{32}/#) != nil
  }
  static func invitationKey(_ pasted:String) -> String {
    let raw = pasted.trimmingCharacters(in:.whitespacesAndNewlines)
    if validCode(raw,recovery:false) { return raw }
    guard raw.utf8.count <= 2048, raw.contains("https://astra.inflite.ai/#create") else { return "" }
    let keys = raw.matches(of:#/ASTRA(?:-[A-F0-9]{4}){8}/#)
    return keys.count == 1 ? String(keys[0].output) : ""
  }
  static func checkRequest(_ key:String) throws -> URLRequest {
    guard validCode(key,recovery:false) else { throw Failure.invalid }
    return try post(["action":"check","key":key])
  }
  static func loginRequest(handle: String, password: String, key: String?,
                           recoveryCode: String? = nil) throws -> URLRequest {
    guard handle.wholeMatch(of:#/[a-z0-9_]{3,24}/#) != nil, (12...128).contains(password.utf16.count),
      key == nil || recoveryCode == nil
    else { throw Failure.invalid }
    var fields = ["action":"signin", "handle":handle, "password":password]
    if let key {
      guard validCode(key,recovery:false) else { throw Failure.invalid }
      fields["action"] = "signup"
      fields["key"] = key
    } else if let recoveryCode {
      guard validCode(recoveryCode,recovery:true) else { throw Failure.invalid }
      fields["action"] = "recover"
      fields["recoveryCode"] = recoveryCode
    }
    return try post(fields)
  }
  func renewRequest(password:String) throws -> URLRequest {
    guard (12...128).contains(password.utf16.count) else { throw Failure.invalid }
    return try Self.post(["action":"renew","token":token,"password":password])
  }
  private static func send(_ request: URLRequest) async throws -> (Int, Data) {
    let session = InFlite.makeSession()
    defer { session.invalidateAndCancel() }
    let (data,response) = try await session.data(for:request)
    guard let http = response as? HTTPURLResponse, http.url == request.url,
          !(300...399).contains(http.statusCode) else { throw Failure.offline }
    if http.statusCode == 429 { throw Failure.limited }
    return (http.statusCode,data)
  }
  static func check(_ key:String) async throws {
    struct Check: Decodable { let available: Bool }
    let (status,bytes) = try await send(checkRequest(key))
    if status == 400 { throw Failure.denied }
    guard status == 200, (try? JSONDecoder().decode(Check.self,from:bytes))?.available == true
    else { throw Failure.offline }
  }
  static func issuedCode(_ bytes:Data) throws -> String {
    struct Issued: Decodable { let recoveryCode:String }
    guard let code = (try? JSONDecoder().decode(Issued.self,from:bytes))?.recoveryCode,
      code.wholeMatch(of:#/ASTRA-R(?:-[A-F0-9]{4}){8}/#) != nil else { throw Failure.missingCode }
    return code
  }
  static func signIn(handle: String, password: String, key: String?, recoveryCode:String?) async throws
    -> (account:Self, code:String?) {
    let request = try loginRequest(handle:handle,password:password,key:key,recoveryCode:recoveryCode)
    let (status,bytes) = try await send(request)
    if [400,401,403,409].contains(status) { throw Failure.denied }
    guard status == 200 else { throw Failure.offline }
    let account = try Self(bytes,expected:handle)
    if key == nil && recoveryCode == nil { return (account,nil) }
    do { return (account,try issuedCode(bytes)) }
    catch { await account.logout(); throw error }
  }
  func renew(password:String) async throws -> String {
    let (status,bytes) = try await Self.send(renewRequest(password:password))
    if status == 400 { throw Failure.denied }
    if status == 401 || status == 403 { throw Failure.expired }
    if status == 409 { throw Failure.conflict }
    guard status == 200 else { throw Failure.offline }
    return try Self.issuedCode(bytes)
  }
  // Trust and phone approval share the cookie-free client. Only fixed
  // native actions may access these operations, never an api bridge call.
  private struct Trust:Decodable {
    let refreshToken:String
    let expiresAt:Double
    let trusted:Bool?
  }
  static func deviceToken(_ data:Data,grant:Bool) throws -> String {
    let v = try JSONDecoder().decode(Trust.self,from:data)
    guard !grant || v.trusted == true, v.refreshToken.wholeMatch(of:#/[a-f0-9]{64}/#) != nil,
      v.expiresAt > Date().timeIntervalSince1970 * 1000 else { throw Failure.invalid }
    return v.refreshToken
  }
  private static func deviceReply(_ request:URLRequest) async throws -> Data {
    let (status,bytes) = try await send(request)
    if [401,403,410].contains(status) { throw Failure.expired }
    guard status == 200 else { throw Failure.offline }
    return bytes
  }
  func trustRequest() throws -> URLRequest {
    try Self.post(["action":"trust","client":"mac","token":token])
  }
  func trust() async throws -> String {
    let bytes = try await Self.deviceReply(trustRequest())
    return try Self.deviceToken(bytes,grant:true)
  }
  static func deviceRequest(_ credential:String,forget:Bool) throws -> URLRequest {
    guard credential.wholeMatch(of:#/[a-f0-9]{64}/#) != nil else { throw Failure.invalid }
    return try post(["action":forget ? "forget" : "refresh","client":"mac","refreshToken":credential])
  }
  static func forget(_ credential:String) async {
    _ = try? await send(deviceRequest(credential,forget:true))
  }
  static func refresh(_ rider:SavedRider,credential:String) async throws -> (Self,String) {
    let data = try await deviceReply(deviceRequest(credential,forget:false))
    let account = try Self(data,expected:rider.handle)
    let rotated = try deviceToken(data,grant:false)
    guard account.id == rider.id, rotated != credential else { throw Failure.invalid }
    return (account,rotated)
  }
  static func beginPhone() async throws -> PhoneChallenge {
    let bytes = try await deviceReply(post(["action":"qr-start","device":"mac"]))
    return try PhoneChallenge.parse(bytes)
  }
  static func phoneRequest(_ q:PhoneChallenge,action:String,handle:String? = nil) throws -> URLRequest {
    guard ["qr-cancel","qr-poll","qr-finish"].contains(action),
      (action == "qr-finish") == (handle != nil) else { throw Failure.invalid }
    var payload = ["action":action,"link":q.link,"proof":q.proof]
    if let handle {
      guard handle.wholeMatch(of:#/[a-z0-9_]{3,24}/#) != nil else { throw Failure.invalid }
      payload["handle"] = handle
    }
    return try post(payload)
  }
  static func pollPhone(_ q:PhoneChallenge) async throws -> String? {
    struct Approval: Decodable { let pending:Bool; let handle:String? }
    let bytes = try await deviceReply(phoneRequest(q,action:"qr-poll"))
    let result = try JSONDecoder().decode(Approval.self,from:bytes)
    if result.pending { return nil }
    guard let handle = result.handle, handle.wholeMatch(of:#/[a-z0-9_]{3,24}/#) != nil else { throw Failure.invalid }
    return handle
  }
  static func cancelPhone(_ q:PhoneChallenge) async {
    _ = try? await send(phoneRequest(q,action:"qr-cancel"))
  }
  static func finishPhone(_ q:PhoneChallenge,handle:String) async throws -> Self {
    let data = try await deviceReply(phoneRequest(q,action:"qr-finish",handle:handle))
    return try Self(data,expected:handle)
  }
  func sameSession(_ other:Self) -> Bool { id == other.id && token == other.token }

  func matches(_ bytes: Data) -> Bool {
    guard let me = try? JSONDecoder().decode(Identity.self,from:bytes) else { return false }
    return me.id == id && me.handle == handle
  }
  func verify() async throws {
    let (status,bytes) = try await Self.send(Self.post(["action":"me","token":token]))
    if status == 401 || status == 403 { throw Failure.expired }
    guard status == 200, matches(bytes) else { throw Failure.offline }
  }
  func logout() async {
    _ = try? await Self.send(Self.post(["action":"logout","token":token]))
  }
  func setupRequest(_ q: [String:Any]) throws -> URLRequest {
    guard q["owner"] as? String == id, q["path"] as? String == "/api/fitness/astra-setup",
      let method = q["method"] as? String, method == "GET" || method == "POST"
    else { throw Failure.invalid }
    var fields: [String:Any] = ["action":"setup","token":token,"owner":id]
    if method == "POST" {
      guard let body = q["body"] as? String, body.utf8.count <= 8192,
            let value = try? JSONSerialization.jsonObject(with:Data(body.utf8)) as? [String:Any],
            Set(value.keys) == ["revision","setup"] else { throw Failure.invalid }
      fields["value"] = value
    }
    return try Self.post(fields)
  }
  func rideRequest(_ q:[String:Any]) throws -> URLRequest {
    if q["path"] as? String == "/api/fitness/astra-setup" { return try setupRequest(q) }
    if q["path"] as? String == InFlite.roadPath {
      guard q["owner"] as? String == id, let method = q["method"] as? String,
        method == "GET" || method == "POST" else { throw Failure.invalid }
      var fields:[String:Any] = ["token":token,"owner":id]
      if method == "POST" {
        guard let body = q["body"] as? String, body.utf8.count <= InFlite.roadLimit,
          let value = try JSONSerialization.jsonObject(with:Data(body.utf8)) as? [String:Any],
          Set(value.keys) == ["revision","road"] else { throw Failure.invalid }
        fields["value"] = value
      }
      return try Self.post(fields,road:true)
    }
    guard q["owner"] as? String == id, q["path"] as? String == "/api/fitness/astra",
      q["method"] as? String == "POST", let body = q["body"] as? String, body.utf8.count <= 8192,
      var value = try JSONSerialization.jsonObject(with:Data(body.utf8)) as? [String:Any],
      let op = value.removeValue(forKey:"op") as? String, let action = value["action"] as? String,
      ["owner","token","refreshToken","password","recoveryCode"].allSatisfy({ value[$0] == nil })
    else { throw Failure.invalid }
    switch op {
    case "companion":
      guard ["check","open","read","update","close","command"].contains(action),
        action != "command" || ["turn","earth"].contains(value["kind"] as? String ?? "")
      else { throw Failure.invalid }
    case "handoff":
      guard ["send","read","accept","cancel"].contains(action) else { throw Failure.invalid }
    default: throw Failure.invalid
    }
    return try Self.post(["action":op,"token":token,"owner":id,"value":value])
  }
  func ride(_ q: [String:Any]) async throws -> [String:Any] {
    let (status,bytes) = try await Self.send(rideRequest(q))
    if status == 401 { throw Failure.expired }
    guard bytes.count <= InFlite.roadLimit, [200,400,403,404,409,410,422].contains(status),
      bytes.range(of:Data(token.utf8)) == nil else { throw Failure.offline }
    return ["status":status,"body":String(decoding:bytes,as:UTF8.self)]
  }
}

// Account, activity sync, multiplayer and Companion use the same native client.
// Only the exact ride endpoints are accepted. Neither the world nor a patch
// gets a session cookie, an arbitrary network proxy or an account browser.
@MainActor
final class InFlite {
  enum Failure: Error { case invalid, offline, signedOut }
  static let origin = "https://fitness.inflite.ai"
  static let roadPath = "/api/fitness/astra-road"
  static let roadLimit = 4 * 1024 * 1024
  private static let setupPath = "/api/fitness/astra-setup"
  private let jar: WKHTTPCookieStore
  private var epoch = UUID()
  fileprivate static func makeSession() -> URLSession {
    let config = URLSessionConfiguration.ephemeral
    config.urlCache = nil
    config.httpShouldSetCookies = false
    config.httpCookieStorage = nil
    config.urlCredentialStorage = nil
    config.requestCachePolicy = .reloadIgnoringLocalCacheData
    return URLSession(configuration: config, delegate: DirectOnly(), delegateQueue: nil)
  }
  private var session: URLSession
  init(store: WKHTTPCookieStore) {
    jar = store
    session = Self.makeSession()
  }
  func reset() {
    epoch = UUID()
    session.invalidateAndCancel()
    session = Self.makeSession()
  }
  static func permitted(_ path: String, method: String) -> Bool {
    if path == setupPath || path == roadPath { return method == "GET" || method == "POST" }
    if method == "POST" {
      return ["/api/fitness/acts", "/api/fitness/ride-weather", "/api/fitness/ride-world",
        "/api/fitness/astra"].contains(path)
    }
    return method == "GET" && (["/api/fitness/weather", "/api/fitness/routes/plan"].contains(path)
      || path.wholeMatch(of: #/\/api\/fitness\/acts\/[A-Za-z0-9_-]{1,40}/#) != nil)
  }
  static func request(path: String, method: String, owner: String?, body: Any?) throws -> URLRequest {
    guard (owner == nil && path == "/api/fitness/me" && method == "GET")
      || (owner != nil && permitted(path, method: method)),
      let url = URL(string: origin + path) else { throw Failure.invalid }
    var r = URLRequest(url: url)
    r.httpMethod = method
    // Match the browser's live group timeout so one stalled poll cannot
    // occupy the entire twelve-second presence window.
    switch path {
    case "/api/fitness/acts": r.timeoutInterval = 120
    case "/api/fitness/ride-world": r.timeoutInterval = 6
    case setupPath: r.timeoutInterval = 10
    case roadPath: r.timeoutInterval = 60
    default: r.timeoutInterval = 30
    }
    r.setValue(origin, forHTTPHeaderField: "Origin")
    if let owner { r.setValue(owner, forHTTPHeaderField: "X-Inflite-Route-Owner") }
    if path == "/api/fitness/acts" {
      guard let form = body as? [String: String], let encoded = form["file"], encoded.utf8.count <= (25 * 1024 * 1024 + 2) / 3 * 4,
        let file = Data(base64Encoded: encoded), !file.isEmpty, file.count <= 25 * 1024 * 1024,
        let meta = form["meta"], meta.utf16.count <= 16 * 1024
      else { throw Failure.invalid }
      let boundary = "Astra-" + UUID().uuidString
      r.setValue("multipart/form-data; boundary=" + boundary, forHTTPHeaderField: "Content-Type")
      var data = Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"meta\"\r\n\r\n\(meta)\r\n".utf8)
      data.append(Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"Astra.fit\"\r\nContent-Type: application/octet-stream\r\n\r\n".utf8))
      data.append(file)
      data.append(Data("\r\n--\(boundary)--\r\n".utf8))
      r.httpBody = data
    } else if method == "POST" {
      let limit = path == roadPath ? roadLimit : path == setupPath ? 8192 : 1024 * 1024
      guard let json = body as? String, json.utf8.count <= limit else { throw Failure.invalid }
      r.setValue("application/json", forHTTPHeaderField: "Content-Type")
      r.httpBody = Data(json.utf8)
    }
    return r
  }
  static func allowed(_ c: HTTPCookie) -> Bool {
    c.isSecure && c.isHTTPOnly && c.path == "/" && [".inflite.ai","inflite.ai"].contains(c.domain)
      && ["__Secure-account","ifl_rw"].contains(c.name)
      && (c.expiresDate ?? .distantFuture) > Date()
  }
  private func send(_ request: URLRequest) async throws -> (Int, Data) {
    let ticket = epoch
    let cookies = await jar.allCookies().filter(Self.allowed)
    guard ticket == epoch else { throw Failure.invalid }
    guard cookies.filter({ $0.name == "__Secure-account" }).count == 1 else { throw Failure.signedOut }
    var signed = request
    signed.setValue(HTTPCookie.requestHeaderFields(with: cookies)["Cookie"], forHTTPHeaderField: "Cookie")
    let (bytes, response) = try await session.data(for: signed)
    guard ticket == epoch, let http = response as? HTTPURLResponse,
      http.url == request.url, !(300...399).contains(http.statusCode)
    else { throw Failure.offline }
    if let headers = http.allHeaderFields as? [String: String], let url = http.url {
      for cookie in HTTPCookie.cookies(withResponseHeaderFields: headers, for: url) where Self.allowed(cookie) {
        guard ticket == epoch else { throw Failure.invalid }
        await jar.setCookie(cookie)
      }
    }
    guard ticket == epoch else { throw Failure.invalid }
    return (http.statusCode, bytes)
  }
  func account() async throws -> [String: Any] {
    let (status, bytes) = try await send(Self.request(path: "/api/fitness/me", method: "GET", owner: nil, body: nil))
    if status == 401 { throw Failure.signedOut }
    guard status == 200, let payload = try JSONSerialization.jsonObject(with: bytes) as? [String: Any]
    else { throw Failure.offline }
    return try Self.rider(payload)
  }
  static func rider(_ payload: [String: Any]) throws -> [String: Any] {
    guard payload["signedIn"] as? Bool == true,
      let id = payload["id"] as? String, !id.isEmpty else { throw Failure.signedOut }
    let data = payload["data"] as? [String: Any] ?? [:]
    let cycling = (payload["acts"] as? [[String: Any]] ?? []).filter {
      $0["sport"] as? String == "ride" && $0["sample"] as? Bool != true
    }
    let rides = cycling.filter { $0["indoor"] as? Bool != true }
      .map { row in row.filter { ["id","file","start","name","sport"].contains($0.key) } }
    // Separate route metadata from the twin's numeric summaries. No file,
    // GPS, heart rate or activity identifiers belong in the latter.
    let history: [[String: Any]] = cycling.compactMap { row in
      guard let start = row["start"] as? NSNumber, let sum = row["sum"] as? [String: Any]
      else { return nil }
      var metrics: [String: Any] = [:]
      for key in ["avgPwr","avgCad","moving","late20"] {
        if let value = sum[key] as? NSNumber { metrics[key] = value }
      }
      if let curve = sum["curve"] as? [String: Any] {
        metrics["curve"] = curve.filter { key, value in
          ["5","15","60","120","300","600","1200","3600"].contains(key) && value is NSNumber
        }
      }
      guard metrics["avgPwr"] != nil || metrics["curve"] != nil else { return nil }
      return ["sport":"ride", "start":start, "sum":metrics]
    }
    return ["id": id, "name": payload["name"] as? String ?? "Rider", "history":history,
      "data": data.filter { ["prefs","profile","workouts"].contains($0.key) }, "acts": rides]
  }
  func perform(_ q: [String: Any], owner: String) async throws -> [String: Any] {
    guard q["owner"] as? String == owner, let path = q["path"] as? String,
      let method = q["method"] as? String else { throw Failure.invalid }
    do {
      let (status, bytes) = try await send(Self.request(path: path, method: method, owner: owner, body: q["body"]))
      if path == Self.roadPath && bytes.count > Self.roadLimit { throw Failure.invalid }
      if (200...299).contains(status) && path.hasPrefix("/api/fitness/acts/") {
        return ["status": status, "binary": true, "body": bytes.base64EncodedString()]
      }
      return ["status": status, "body": String(decoding: bytes, as: UTF8.self)]
    } catch Failure.signedOut {
      return ["status": 401, "body": "{}"]
    }
  }
}
