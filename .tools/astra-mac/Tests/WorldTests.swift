import CryptoKit
import Foundation

@main struct WorldTests {
  static func main() async throws {
    let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    let bundled = root.appendingPathComponent("World")
    let cache = root.appendingPathComponent("Cache")
    try FileManager.default.createDirectory(at: bundled, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: root) }
    let key = Curve25519.Signing.PrivateKey()
    let original = Data("base".utf8), updated = Data("new engine".utf8)
    func store() -> WorldStore {
      WorldStore(bundled: bundled, root: cache, key: key.publicKey.rawRepresentation, host: 1, version: "1.0.0")
    }
    func release(_ build: Int, _ signer: Curve25519.Signing.PrivateKey, _ bridge: Int = 1,
                 changed: Set<String> = ["astra.js"]) throws -> Data {
      var files: [String: WorldStore.File] = [:]
      for name in WorldStore.names {
        let bytes = changed.contains(name) ? updated : original
        let hash = SHA256.hash(data: bytes).map { String(format: "%02x", $0) }.joined()
        files[name] = WorldStore.File(sha256: hash, bytes: bytes.count)
      }
      let manifest = WorldStore.Manifest(product: "ai.inflite.astra.world", bridge: bridge, minimumHost: 1,
        build: build, version: "1.1.0", notes: "Test", files: files)
      let raw = try JSONEncoder().encode(manifest)
      return try JSONEncoder().encode(WorldStore.Envelope(payload: raw, signature: try signer.signature(for: raw)))
    }
    for name in WorldStore.names { try original.write(to: bundled.appendingPathComponent(name)) }
    let app = store()
    precondition(app.running == 1)
    do { _ = try app.candidate(release(2, .init())); fatalError("Wrong signer") }
    catch WorldStore.Fault.invalid {}
    do { _ = try app.candidate(release(2, key, 2)); fatalError("Wrong bridge") }
    catch WorldStore.Fault.host {}
    let patch = try app.candidate(release(2, key))!
    precondition(patch.downloadSize == updated.count)
    do { try await app.stage(patch) { _, _ in original }; fatalError("Corrupt download") }
    catch WorldStore.Fault.invalid {}
    do { try await app.stage(patch) { _, _ in throw WorldStore.Fault.offline }; fatalError("Interrupted download") }
    catch WorldStore.Fault.offline {}
    precondition(store().running == 1)
    let cancelled = Task {
      try await app.stage(patch) { _, _ in
        withUnsafeCurrentTask { $0?.cancel() }
        return updated
      }
    }
    do { try await cancelled.value; fatalError("Staged cancelled patch") } catch is CancellationError {}
    precondition(!app.waiting && store().running == 1)
    try await app.stage(patch) { _, _ in updated }
    precondition(app.running == 1 && app.waiting)
    precondition(store().running == 2)
    // Failed boot before ready. Revert and refuse a replay of the broken release.
    let restored = store()
    precondition(restored.running == 1)
    let replay = try restored.candidate(release(2, key))
    precondition(replay == nil)
    try await restored.stage(restored.candidate(release(3, key))!) { _, _ in updated }
    let healthy = store()
    healthy.ready()
    precondition(store().running == 3)
    try original.write(to: healthy.index.deletingLastPathComponent().appendingPathComponent("astra.js"))
    precondition(store().running == 1)
    let restart = store()
    let envelope = try release(4, key, changed: ["astra.js","mac.css"])
    let both = try restart.candidate(envelope)!
    precondition(both.downloadSize == updated.count * 2)
    var calls = 0
    do {
      try await restart.stage(both) { _, _ in
        calls += 1
        guard calls == 1 else { throw WorldStore.Fault.offline }
        return updated
      }
      fatalError("Activated incomplete patch")
    } catch WorldStore.Fault.offline {}
    let resumed = store()
    let remaining = try resumed.candidate(envelope)!
    precondition(!resumed.waiting && resumed.running == 1 && remaining.downloadSize == updated.count)
    let parts = cache.appendingPathComponent("verified-parts")
    let cached = try FileManager.default.contentsOfDirectory(at: parts, includingPropertiesForKeys: nil)
    precondition(cached.count == 1)
    try Data(repeating: 0, count: updated.count).write(to: cached[0])
    let tampered = try resumed.candidate(envelope)!
    precondition(tampered.downloadSize == both.downloadSize)
    try updated.write(to: cached[0])
    try await resumed.stage(remaining) { _, _ in
      calls += 1
      return updated
    }
    precondition(calls == 3 && resumed.waiting && store().running == 4)
    precondition(!FileManager.default.fileExists(atPath: cached[0].path))
    print("PASS verified delta, wrong key, incompatible bridge, resumable interruption, rollback and disk integrity")
  }
}
