import AppKit
import Foundation
import MetricKit

// Crash and error notes stay on this Mac. MetricKit delivers Apple's reports
// to the app; nothing here uploads them. The rider attaches a copy when they
// choose to email support.
final class AstraDiagnostics: NSObject, MXMetricManagerSubscriber {
  static let shared = AstraDiagnostics()
  private let folder: URL
  private let logURL: URL
  private let support = "geo@inflite.ai"
  private let contactPage = URL(string: "https://georgefarrowgreen.com/contact/")!

  private override init() {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
      ?? URL(fileURLWithPath: NSTemporaryDirectory())
    folder = base.appendingPathComponent("Astra/Diagnostics", isDirectory: true)
    logURL = folder.appendingPathComponent("astra.log")
    super.init()
  }

  func releaseTitle(_ version: String) -> String {
    let beta = Bundle.main.object(forInfoDictionaryKey: "AstraBeta") as? Bool ?? true
    return beta ? "Astra " + version + " · Unsigned beta" : "Astra " + version
  }

  func start() {
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    NSSetUncaughtExceptionHandler(astraUncaughtException)
    MXMetricManager.shared.add(self)
    record("launch", "Astra opened.")
  }

  func record(_ kind: String, _ message: String) {
    let line = ISO8601DateFormatter().string(from: Date()) + " " + kind + " " + message
      .replacingOccurrences(of: "\n", with: " ")
    guard let data = (line + "\n").data(using: .utf8) else { return }
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    if !FileManager.default.fileExists(atPath: logURL.path) {
      try? data.write(to: logURL, options: .atomic)
    } else if let handle = try? FileHandle(forWritingTo: logURL) {
      defer { try? handle.close() }
      _ = try? handle.seekToEnd()
      try? handle.write(contentsOf: data)
    }
    trim()
  }

  func contact() {
    record("support", "Contact support opened.")
    var parts = URLComponents()
    parts.scheme = "mailto"
    parts.path = support
    parts.queryItems = [
      URLQueryItem(name: "subject", value: "Astra for Mac"),
      URLQueryItem(name: "body", value: "Tell us what happened.\n\nIf you can, attach the diagnostics file from Astra → Save diagnostics. That file stays on this Mac until you send it.\n\nYou can also write via https://georgefarrowgreen.com/contact/")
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
    var text = (try? String(contentsOf: logURL, encoding: .utf8)) ?? "No local log yet.\n"
    if let items = try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil) {
      for item in items.sorted(by: { $0.lastPathComponent < $1.lastPathComponent }) where item.pathExtension == "json" {
        text += "\n\n--- \(item.lastPathComponent) ---\n"
        text += (try? String(contentsOf: item, encoding: .utf8)) ?? ""
      }
    }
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
    record("metrickit", "A diagnostic report was saved on this Mac.")
  }

  private func write(_ prefix: String, _ payloads: [Data]) {
    let stamp = ISO8601DateFormatter().string(from: Date()).replacingOccurrences(of: ":", with: "-")
    for (index, payload) in payloads.enumerated() {
      let url = folder.appendingPathComponent("\(prefix)-\(stamp)-\(index).json")
      try? payload.write(to: url, options: .atomic)
    }
  }

  private func trim() {
    guard let bytes = try? Data(contentsOf: logURL), bytes.count > 1_000_000 else { return }
    let kept = bytes.suffix(500_000)
    try? kept.write(to: logURL, options: .atomic)
  }
}

private func astraUncaughtException(_ exception: NSException) {
  AstraDiagnostics.shared.record("exception", exception.name.rawValue + ": " + (exception.reason ?? ""))
}
