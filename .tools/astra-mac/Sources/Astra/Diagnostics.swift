import AppKit
import Foundation
import MetricKit

// A crash is filed with InFlite (POST /api/bugs) so it can be looked up on the
// status page. The note is the same short report the other apps send: no ride,
// account or location. The fuller log stays on this Mac until the rider attaches it.
final class AstraDiagnostics: NSObject, MXMetricManagerSubscriber {
  static let shared = AstraDiagnostics()
  private let folder: URL
  private let logURL: URL
  private let support = "geo@inflite.ai"
  private let contactPage = URL(string: "https://georgefarrowgreen.com/contact/")!
  private let bugs = URL(string: "https://fitness.inflite.ai/api/bugs")!
  private let gate = NSLock()
  private let disk = NSLock()
  private var sent = Set<String>()
  private var statusURL: String?

  private override init() {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
      ?? URL(fileURLWithPath: NSTemporaryDirectory())
    folder = base.appendingPathComponent("Astra/Diagnostics", isDirectory: true)
    logURL = folder.appendingPathComponent("astra.log")
    super.init()
  }

  func releaseTitle(_ version: String) -> String {
    let beta = Bundle.main.object(forInfoDictionaryKey: "AstraBeta") as? Bool ?? false
    return beta ? "Astra " + version + " · Unsigned beta" : "Astra " + version
  }

  func start() {
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    NSSetUncaughtExceptionHandler(astraUncaughtException)
    MXMetricManager.shared.add(self)
    record("launch", "Astra opened.")
  }

  // Lines arrive from the main thread, URLSession's delegate queue and
  // MetricKit's. One writer at a time, so an append never races a trim.
  func record(_ kind: String, _ message: String) {
    let line = ISO8601DateFormatter().string(from: Date()) + " " + kind + " " + message
      .replacingOccurrences(of: "\n", with: " ")
    guard let data = (line + "\n").data(using: .utf8) else { return }
    disk.lock()
    defer { disk.unlock() }
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    var length = UInt64(data.count)
    if !FileManager.default.fileExists(atPath: logURL.path) {
      try? data.write(to: logURL, options: .atomic)
    } else if let handle = try? FileHandle(forWritingTo: logURL) {
      defer { try? handle.close() }
      let end = (try? handle.seekToEnd()) ?? 0
      try? handle.write(contentsOf: data)
      length += end
    }
    if length > 1_000_000 { trim() }
  }

  // File a crash with InFlite. The same words and place produce the same status code.
  func report(_ kind: String, _ message: String, place: String) {
    record(kind, message)
    let key = kind + "\n" + place + "\n" + message
    gate.lock()
    let fresh = sent.insert(key).inserted
    gate.unlock()
    guard fresh else { return }
    let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
    let os = ProcessInfo.processInfo.operatingSystemVersion
    let device = "Mac · macOS \(os.majorVersion).\(os.minorVersion).\(os.patchVersion)"
    let body: [String: String] = [
      "app": "astra", "kind": "crash", "version": version,
      "words": scrub(message, 300), "where": scrub(place, 160),
      "path": "/", "device": device,
    ]
    guard let data = try? JSONSerialization.data(withJSONObject: body) else { return }
    var request = URLRequest(url: bugs)
    request.httpMethod = "POST"
    request.timeoutInterval = 15
    request.setValue("text/plain", forHTTPHeaderField: "Content-Type")
    request.setValue(bugs.host.flatMap { "https://\($0)" }, forHTTPHeaderField: "Origin")
    request.httpBody = data
    let session = URLSession(configuration: .ephemeral)
    session.dataTask(with: request) { [weak self] data, response, _ in
      guard let self, let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode),
        let data, let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
        let code = json["code"] as? String
      else { return }
      let link = json["status"] as? String ?? ""
      self.gate.lock()
      if link.hasPrefix("https://status.") { self.statusURL = link }
      self.gate.unlock()
      self.record("status", code + (link.isEmpty ? "" : " " + link))
    }.resume()
    // A session is made per report: let it go once its one request is done.
    session.finishTasksAndInvalidate()
  }

  private func scrub(_ text: String, _ limit: Int) -> String {
    var s = text.replacingOccurrences(of: "\n", with: " ")
    if let email = try? NSRegularExpression(pattern: "[^\\s@]+@[^\\s@]+\\.[A-Za-z]{2,}") {
      s = email.stringByReplacingMatches(in: s, range: NSRange(s.startIndex..., in: s), withTemplate: "<email>")
    }
    if let long = try? NSRegularExpression(pattern: "[A-Za-z0-9_\\-+/=]{32,}") {
      s = long.stringByReplacingMatches(in: s, range: NSRange(s.startIndex..., in: s), withTemplate: "<long>")
    }
    if s.count > limit { s = String(s.prefix(limit)) }
    return s
  }

  func contact() {
    record("support", "Contact support opened.")
    var parts = URLComponents()
    parts.scheme = "mailto"
    parts.path = support
    parts.queryItems = [
      URLQueryItem(name: "subject", value: "Astra for Mac"),
      URLQueryItem(name: "body", value: "Tell us what happened.\n\nA crash is also filed on InFlite’s status page" + (statusLink.map { " (\($0))" } ?? "") + ".\n\nIf you can, attach the diagnostics file from Astra → Save diagnostics. That fuller log stays on this Mac until you send it.\n\nYou can also write via https://georgefarrowgreen.com/contact/")
    ]
    guard let url = parts.url else { return }
    NSWorkspace.shared.open(url)
  }

  func showContactPage() {
    NSWorkspace.shared.open(contactPage)
  }

  func export() {
    let panel = NSSavePanel()
    panel.title = "Save diagnostics"
    panel.nameFieldStringValue = "Astra-diagnostics.txt"
    panel.canCreateDirectories = true
    guard panel.runModal() == .OK, let destination = panel.url else { return }
    disk.lock()
    // A log written by an earlier build may hold a split character: keep the rest.
    var text = (try? Data(contentsOf: logURL)).map { String(decoding: $0, as: UTF8.self) } ?? "No local log yet.\n"
    if let items = try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil) {
      for item in items.sorted(by: { $0.lastPathComponent < $1.lastPathComponent }) where item.pathExtension == "json" {
        text += "\n\n--- \(item.lastPathComponent) ---\n"
        text += (try? String(contentsOf: item, encoding: .utf8)) ?? ""
      }
    }
    disk.unlock()
    do {
      try text.write(to: destination, atomically: true, encoding: .utf8)
    } catch {
      record("export", "Could not save diagnostics.")
    }
  }

  func didReceive(_ payloads: [MXMetricPayload]) {
    write("metrics", payloads.map { $0.jsonRepresentation() })
  }

  func didReceive(_ payloads: [MXDiagnosticPayload]) {
    write("diagnostics", payloads.map { $0.jsonRepresentation() })
    for payload in payloads {
      let crashes = payload.crashDiagnostics?.count ?? 0
      let hangs = payload.hangDiagnostics?.count ?? 0
      if crashes + hangs > 0 {
        report("metrickit", "MetricKit recorded \(crashes) crash and \(hangs) hang reports.", place: "MetricKit")
      }
    }
  }

  private var statusLink: String? {
    gate.lock()
    defer { gate.unlock() }
    return statusURL
  }

  // MetricKit delivers about once a day. Keep the newest reports of each
  // kind so the folder (and a saved diagnostics file) stays bounded.
  private func write(_ prefix: String, _ payloads: [Data]) {
    let stamp = ISO8601DateFormatter().string(from: Date()).replacingOccurrences(of: ":", with: "-")
    disk.lock()
    defer { disk.unlock() }
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    for (index, payload) in payloads.enumerated() {
      let url = folder.appendingPathComponent("\(prefix)-\(stamp)-\(index).json")
      try? payload.write(to: url, options: .atomic)
    }
    guard let items = try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)
    else { return }
    let reports = items.filter { $0.pathExtension == "json" && $0.lastPathComponent.hasPrefix(prefix + "-") }
      .sorted { $0.lastPathComponent > $1.lastPathComponent }
    for old in reports.dropFirst(20) { try? FileManager.default.removeItem(at: old) }
  }

  // Called with `disk` held. Cut at a line boundary: a split UTF-8 character
  // would make the whole log unreadable when it is saved for support.
  private func trim() {
    guard let bytes = try? Data(contentsOf: logURL), bytes.count > 1_000_000 else { return }
    var kept = bytes.suffix(500_000)
    if let newline = kept.firstIndex(of: 0x0A) { kept = kept[kept.index(after: newline)...] }
    try? Data(kept).write(to: logURL, options: .atomic)
  }
}

private func astraUncaughtException(_ exception: NSException) {
  AstraDiagnostics.shared.report("exception", exception.name.rawValue + ": " + (exception.reason ?? "unknown"), place: "NSException")
}
