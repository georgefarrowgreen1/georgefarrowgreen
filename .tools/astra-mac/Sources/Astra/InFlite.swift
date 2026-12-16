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

// Account, activity sync, multiplayer and Companion use the same native client.
// Only the exact ride endpoints are accepted. Neither the world nor a patch
// gets a session cookie, an arbitrary network proxy or an account browser.
@MainActor
final class InFlite {
  enum Failure: Error { case invalid, offline, signedOut }
  static let origin = "https://fitness.inflite.ai"
  private let jar: WKHTTPCookieStore
  private var epoch = UUID()
  private static func makeSession() -> URLSession {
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
      guard let json = body as? String, json.utf8.count <= 1024 * 1024 else { throw Failure.invalid }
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
      if (200...299).contains(status) && path.hasPrefix("/api/fitness/acts/") {
        return ["status": status, "binary": true, "body": bytes.base64EncodedString()]
      }
      return ["status": status, "body": String(decoding: bytes, as: UTF8.self)]
    } catch Failure.signedOut {
      return ["status": 401, "body": "{}"]
    }
  }
}
