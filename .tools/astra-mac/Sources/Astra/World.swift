import CryptoKit
import Foundation

// Native executables, entitlements, the sign-in window and the Bluetooth
// bridge never come from a World patch. An index always describes a complete
// release, so a rider can jump versions without installing intermediate ones.
final class WorldStore {
  static let names: Set<String> = [
    "index.html", "astra.js", "astra.svg", "alpine.css", "interface.css", "mac.css", "styles.css"
  ]
  struct File: Codable { let sha256: String; let bytes: Int }
  struct Manifest: Codable {
    let product: String
    let bridge, minimumHost, build: Int
    let version, notes: String
    let files: [String: File]
  }
  // world.json is {payload, bundle}: the manifest's exact bytes, and the
  // Sigstore bundle that the Astra World patch workflow made for them.
  struct Envelope: Decodable { let payload: Data; let bundle: SigstoreBundle }
  static let limit = 65536
  // The manifest bytes, only when the envelope is a keyless signature by the
  // Astra World workflow on main (see Sigstore.swift).
  static func signed(_ raw: Data, identity: SigstoreIdentity = .astraWorld, trust: SigstoreTrust = .publicGood,
                     now: Date = Date()) -> Data? {
    guard let envelope = try? JSONDecoder().decode(Envelope.self, from: raw),
      (try? Sigstore.verify(envelope.payload, envelope.bundle, identity: identity, trust: trust, now: now)) != nil
    else { return nil }
    return envelope.payload
  }
  struct Candidate {
    let envelope: Data
    let manifest: Manifest
    let downloadSize: Int
  }
  private struct Selection: Codable {
    var good, highest: Int
    var pending: Int?
  }
  enum Fault: LocalizedError {
    case invalid, host, offline
    var errorDescription: String? {
      switch self {
      case .invalid: return "This patch could not be verified. Your installed version is unchanged."
      case .host: return "This release needs a newer Astra for Mac. Check Fitness settings."
      case .offline: return "Can’t reach the update service. Try again when connected."
      }
    }
  }
  private let manager = FileManager.default
  private let root, bundled: URL
  private let verify: (Data) -> Data?
  private let host: Int
  private var state: Selection
  private(set) var running: Int
  private(set) var version: String
  private let shipped: String
  private var pointer: URL { root.appendingPathComponent("selection.json") }
  @MainActor private var staging = false
  private var parts: URL { root.appendingPathComponent("verified-parts", isDirectory: true) }
  var waiting: Bool { state.pending != nil }
  // Restore Bundled Ride Engine was chosen in this run. The ride view can
  // still be showing the patch until relaunch, and a reload of it reports
  // ready again: that must not make the patch the working engine once more.
  private(set) var restored = false
  var canRestore: Bool { running != host || waiting }
  var index: URL { directory(running).appendingPathComponent("index.html") }

  convenience init() {
    let app = Bundle.main
    self.init(bundled: app.resourceURL!.appendingPathComponent("World"),
      root: URL.applicationSupportDirectory.appendingPathComponent("Astra/World-v1"),
      verify: { WorldStore.signed($0) },
      host: Int(app.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "") ?? 126200,
      version: app.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "12.12.1")
  }
  // verify returns the manifest bytes of a world.json it accepts. The app
  // passes the Sigstore check above; tests may pass their own.
  init(bundled: URL, root: URL, verify: @escaping (Data) -> Data?, host: Int, version: String) {
    self.root = root
    self.bundled = bundled
    self.verify = verify
    self.host = host
    self.shipped = version
    self.version = version
    running = host
    state = Selection(good: host, highest: host)
    resume()
    prune(launching: true)
  }
  private func resume() {
    guard let raw = try? Data(contentsOf: pointer),
      let old = try? JSONDecoder().decode(Selection.self, from: raw) else { return }
    state = old
    // Consume the trial marker before loading any patched code. A crash or
    // force quit before WebKit reaches ready starts the last working engine.
    if let pending = state.pending {
      var next = old
      next.pending = nil
      if (try? save(next)) != nil, select(pending) { return }
    }
    if !select(state.good) { fallback() }
  }
  private func save(_ next: Selection) throws {
    try manager.createDirectory(at: root, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    try JSONEncoder().encode(next).write(to: pointer, options: .atomic)
    state = next
  }
  private func directory(_ build: Int) -> URL {
    build == host ? bundled : root.appendingPathComponent(String(build), isDirectory: true)
  }
  private func decode(_ raw: Data) throws -> Manifest {
    guard raw.count < Self.limit, let payload = verify(raw),
      let manifest = try? JSONDecoder().decode(Manifest.self, from: payload),
      manifest.product == "ai.inflite.astra.world", manifest.notes.count <= 300,
      manifest.version.range(of: #"^[0-9]+\.[0-9]+\.[0-9]+$"#, options: .regularExpression) != nil
    else { throw Fault.invalid }
    guard manifest.minimumHost <= host, manifest.bridge == 1 else { throw Fault.host }
    guard Set(manifest.files.keys) == Self.names,
      manifest.files.values.allSatisfy({
        (1...8388608).contains($0.bytes) &&
        $0.sha256.range(of: "^[a-f0-9]{64}$", options: .regularExpression) != nil
      }) else { throw Fault.invalid }
    return manifest
  }
  private func valid(_ data: Data, _ asset: File) -> Bool {
    data.count == asset.bytes &&
      SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined() == asset.sha256
  }
  private func local(_ folder: URL, _ name: String, _ asset: File) -> Data? {
    let path = folder.appendingPathComponent(name)
    guard let attr = try? path.resourceValues(forKeys: [.isRegularFileKey,.isSymbolicLinkKey,.fileSizeKey]),
      attr.isRegularFile == true, attr.isSymbolicLink != true, attr.fileSize == asset.bytes,
      let data = try? Data(contentsOf: path), valid(data, asset) else { return nil }
    return data
  }
  // Interrupted idle updates keep at most one complete asset per allowed
  // filename. Never boot from this folder or trust a previous verification.
  private var canUseParts: Bool {
    guard let info = try? parts.resourceValues(forKeys: [.isDirectoryKey,.isSymbolicLinkKey])
    else { return false }
    return info.isDirectory == true && info.isSymbolicLink == false
  }
  private func reusable(_ name: String, _ asset: File) -> Data? {
    if let data = local(directory(running), name, asset) { return data }
    if running != host, let data = local(bundled, name, asset) { return data }
    return canUseParts ? local(parts, name, asset) : nil
  }
  private func remember(_ data: Data, as name: String) {
    try? manager.createDirectory(at: parts, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    guard canUseParts else { return }
    let file = parts.appendingPathComponent(name)
    if manager.fileExists(atPath: file.path) {
      guard let info = try? file.resourceValues(forKeys: [.isRegularFileKey,.isSymbolicLinkKey]),
        info.isRegularFile == true, info.isSymbolicLink == false else { return }
    }
    try? data.write(to: file, options: .atomic)
  }
  private func select(_ build: Int) -> Bool {
    if build == host { running = host; version = shipped; return true }
    let folder = directory(build)
    guard build > host,
      let raw = try? Data(contentsOf: folder.appendingPathComponent("world.json")),
      let manifest = try? decode(raw), manifest.build == build,
      manifest.files.allSatisfy({ local(folder, $0.key, $0.value) != nil }) else { return false }
    running = build
    version = manifest.version
    return true
  }
  func fallback() {
    if running == state.good || !select(state.good) { running = host; version = shipped }
    try? save(Selection(good: running, highest: max(host, state.highest)))
  }
  func ready() {
    guard running != state.good, !restored else { return }
    try? save(Selection(good: running, highest: max(state.highest, running)))
    prune(launching: false)
  }
  func restore() throws {
    try save(Selection(good: host, highest: state.highest))
    restored = true
  }
  // Remove patch folders the selection no longer names: a superseded or
  // restored patch, a failed trial, or one an older Mac build installed.
  // Never the running engine, the working one or a staged one, and only
  // folders named as a patch build. A download in progress writes to a
  // UUID-named folder, so those go only at launch, before any download.
  private func prune(launching: Bool) {
    let keep = Set([running, state.good, state.pending ?? running].map { String($0) })
    guard let items = try? manager.contentsOfDirectory(at: root,
      includingPropertiesForKeys: [.isDirectoryKey, .isSymbolicLinkKey], options: [.skipsHiddenFiles])
    else { return }
    for item in items {
      let name = item.lastPathComponent
      guard !keep.contains(name),
        let info = try? item.resourceValues(forKeys: [.isDirectoryKey, .isSymbolicLinkKey]),
        info.isDirectory == true, info.isSymbolicLink != true else { continue }
      let patch = !name.isEmpty && name.utf8.allSatisfy { (48...57).contains($0) }
      if patch || (launching && UUID(uuidString: name) != nil) { try? manager.removeItem(at: item) }
    }
  }
  func candidate(_ raw: Data) throws -> Candidate? {
    let manifest = try decode(raw)
    guard manifest.build > max(host, state.highest) else { return nil }
    let count = manifest.files.reduce(0) { n, item in
      n + (reusable(item.key, item.value) == nil ? item.value.bytes : 0)
    }
    return Candidate(envelope: raw, manifest: manifest, downloadSize: count)
  }
  @MainActor func stage(_ update: Candidate, fetch: (String, Int) async throws -> Data) async throws {
    guard !staging, !waiting, let release = try candidate(update.envelope) else { throw Fault.invalid }
    staging = true
    defer { staging = false }
    let folder = root.appendingPathComponent(UUID().uuidString, isDirectory: true)
    try manager.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    defer { try? manager.removeItem(at: folder) }
    for (name, asset) in release.manifest.files {
      try Task.checkCancellation()
      let content: Data
      if let data = reusable(name, asset) {
        content = data
      } else {
        content = try await fetch(asset.sha256 + ".bin", asset.bytes)
        try Task.checkCancellation()
        guard valid(content, asset) else { throw Fault.invalid }
        remember(content, as: name)
      }
      try Task.checkCancellation()
      try content.write(to: folder.appendingPathComponent(name), options: .atomic)
    }
    try Task.checkCancellation()
    try release.envelope.write(to: folder.appendingPathComponent("world.json"), options: .atomic)
    let build = release.manifest.build
    let target = directory(build)
    if manager.fileExists(atPath: target.path) { try manager.removeItem(at: target) }
    try manager.moveItem(at: folder, to: target)
    // The working engine stays the fallback: after a restore that is the
    // bundled one, not the patch still on screen.
    try save(Selection(good: state.good, highest: build, pending: build))
    if canUseParts {
      for (name, asset) in release.manifest.files where local(parts, name, asset) != nil {
        try? manager.removeItem(at: parts.appendingPathComponent(name))
      }
    }
  }
}

enum WorldFeed {
  static let origin = URL(string: "https://github.com/georgefarrowgreen1/georgefarrowgreen/releases/download/astra-world-v1/")!
  static func fetch(_ name: String, _ limit: Int) async throws -> Data {
    do { return try await request(name, limit) }
    catch let error as URLError where [.networkConnectionLost, .timedOut, .cannotConnectToHost].contains(error.code) {
      // One retry for a momentary Wi-Fi handoff. Cancellation (including
      // starting a ride) and validation failures must never retry.
      try await Task.sleep(nanoseconds: 900_000_000)
      return try await request(name, limit)
    }
  }
  private static func request(_ name: String, _ limit: Int) async throws -> Data {
    try Task.checkCancellation()
    let config = URLSessionConfiguration.ephemeral
    config.httpCookieStorage = nil
    config.urlCredentialStorage = nil
    config.timeoutIntervalForResource = 45
    config.requestCachePolicy = .reloadIgnoringLocalCacheData
    let client = URLSession(configuration: config)
    defer { client.invalidateAndCancel() }
    let (bytes, response) = try await client.bytes(from: origin.appendingPathComponent(name))
    guard let result = response as? HTTPURLResponse, result.url?.scheme == "https",
      let host = result.url?.host,
      ["github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"].contains(host)
    else { throw WorldStore.Fault.invalid }
    if result.statusCode == 404 && name == "world.json" { return Data() }
    guard result.statusCode == 200, result.expectedContentLength <= limit else { throw WorldStore.Fault.offline }
    var data = Data()
    for try await byte in bytes {
      guard data.count < limit else { throw WorldStore.Fault.invalid }
      data.append(byte)
    }
    return data
  }
}
