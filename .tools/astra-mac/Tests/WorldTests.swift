import CryptoKit
import Foundation

// The store's own checks (delta, rollback, integrity) use a stand-in signer:
// a Sigstore bundle can only come from Fulcio and Rekor. The keyless check
// itself is tested below against real public-good bundles.
struct TestEnvelope: Codable { let payload, signature: Data }

@main struct WorldTests {
  static func main() async throws {
    try sigstore()
    let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    let bundled = root.appendingPathComponent("World")
    let cache = root.appendingPathComponent("Cache")
    try FileManager.default.createDirectory(at: bundled, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: root) }
    let key = Curve25519.Signing.PrivateKey()
    let original = Data("base".utf8), updated = Data("new engine".utf8)
    func store(at folder: URL? = nil) -> WorldStore {
      WorldStore(bundled: bundled, root: folder ?? cache, verify: { raw in
        guard let envelope = try? JSONDecoder().decode(TestEnvelope.self, from: raw),
          key.publicKey.isValidSignature(envelope.signature, for: envelope.payload) else { return nil }
        return envelope.payload
      }, host: 1, version: "1.0.0")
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
      return try JSONEncoder().encode(TestEnvelope(payload: raw, signature: try signer.signature(for: raw)))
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
    // The app's own store refuses anything that is not a keyless signature by
    // the Astra World workflow, including another workflow's valid bundle.
    let production = WorldStore(bundled: bundled, root: root.appendingPathComponent("Production"),
      verify: { WorldStore.signed($0) }, host: 1, version: "1.0.0")
    do { _ = try production.candidate(release(5, key)); fatalError("Accepted a stand-in signature") }
    catch WorldStore.Fault.invalid {}
    do { _ = try production.candidate(try conformanceWorld()); fatalError("Accepted another workflow") }
    catch WorldStore.Fault.invalid {}
    try await stickyRestoreAndPrune({ store(at: $0) }, { try release($0, key, changed: ["astra.js"]) }, updated)
    print("PASS verified delta, wrong key, incompatible bridge, resumable interruption, rollback, disk integrity, a restore that sticks and pruned patch folders")
  }

  // MARK: Restore and old patch folders
  // Restore Bundled Ride Engine survives the ride view reloading on the patch
  // and a later download; folders no selection names are removed, and the
  // running engine's never is.
  static func stickyRestoreAndPrune(_ store: (URL) -> WorldStore, _ release: (Int) throws -> Data,
                                    _ updated: Data) async throws {
    let files = FileManager.default
    let later = files.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? files.removeItem(at: later) }
    let exists = { (name: String) in files.fileExists(atPath: later.appendingPathComponent(name).path) }
    let first = store(later)
    try await first.stage(first.candidate(release(5))!) { _, _ in updated }
    let trial = store(later)
    precondition(trial.running == 5)
    trial.ready()
    try trial.restore()
    trial.ready()
    precondition(trial.restored && store(later).running == 1, "A reload undid the restore")
    let second = store(later)
    precondition(!exists("5"), "Kept a restored patch")
    try await second.stage(second.candidate(release(6))!) { _, _ in updated }
    try second.restore()
    precondition(!second.waiting && store(later).running == 1, "A restore left a staged patch")
    let third = store(later)
    try await third.stage(third.candidate(release(7))!) { _, _ in updated }
    try files.createDirectory(at: later.appendingPathComponent(UUID().uuidString), withIntermediateDirectories: true)
    try files.createDirectory(at: later.appendingPathComponent("keep-me"), withIntermediateDirectories: true)
    try files.createDirectory(at: later.appendingPathComponent("42"), withIntermediateDirectories: true)
    let trying = store(later)
    precondition(trying.running == 7 && exists("7"), "Removed the running patch")
    precondition(!exists("6") && !exists("42") && exists("keep-me"))
    let left = try files.contentsOfDirectory(atPath: later.path)
    precondition(left.allSatisfy { UUID(uuidString: $0) == nil }, "Kept an unfinished download")
    let after = store(later)
    precondition(after.running == 1 && !exists("7"), "Kept a trial that never reached ready")
  }

  // Real bundles from sigstore-conformance (Tests/Sigstore/README.md): a.txt
  // signed keylessly on Sigstore public good by a GitHub Actions workflow.
  static let fixtures = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Sigstore")
  static let beacon = SigstoreIdentity(
    san: "https://github.com/sigstore-conformance/extremely-dangerous-public-oidc-beacon/.github/workflows/extremely-dangerous-oidc-beacon.yml@refs/heads/main",
    issuer: "https://token.actions.githubusercontent.com",
    repository: "https://github.com/sigstore-conformance/extremely-dangerous-public-oidc-beacon",
    ref: "refs/heads/main")
  static func fixture(_ name: String) throws -> Data {
    try Data(contentsOf: fixtures.appendingPathComponent(name))
  }
  static func bundle(_ name: String) throws -> SigstoreBundle {
    try JSONDecoder().decode(SigstoreBundle.self, from: fixture(name + ".sigstore.json"))
  }
  static func conformanceWorld() throws -> Data {
    let payload = try fixture("a.txt").base64EncodedString()
    let bundle = String(decoding: try fixture("happy-path.sigstore.json"), as: UTF8.self)
    return Data(("{\"payload\":\"" + payload + "\",\"bundle\":" + bundle + "}").utf8)
  }
  static func expect(_ refusal: Sigstore.Refusal, _ label: String, _ check: () throws -> Void) {
    do {
      try check()
      fatalError("Accepted: " + label)
    } catch let error as Sigstore.Refusal {
      precondition(error == refusal, label + ": expected \(refusal), got \(error)")
    } catch {
      fatalError(label + ": unexpected \(error)")
    }
  }
  static func flip(_ data: Data, at index: Int = 10) -> Data {
    var copy = data
    copy[copy.startIndex + index] ^= 0x01
    return copy
  }
  static func sigstore() throws {
    let message = try fixture("a.txt")
    let good = try bundle("happy-path")
    let trust = SigstoreTrust.publicGood
    func check(_ bytes: Data? = nil, _ candidate: SigstoreBundle? = nil, identity: SigstoreIdentity? = nil,
               trust custom: SigstoreTrust? = nil, now: Date? = nil) throws {
      try Sigstore.verify(bytes ?? message, candidate ?? good, identity: identity ?? beacon, trust: custom ?? trust,
        now: now ?? Date())
    }
    // The embedded trust material is self-consistent.
    for authority in trust.authorities {
      let chain = try authority.chain.map { try Sigstore.Certificate([UInt8]($0)) }
      precondition(chain.count >= 2)
      for (child, parent) in zip(chain, chain.dropFirst()) { precondition(Sigstore.signed(child, by: parent)) }
      precondition(Sigstore.signed(chain.last!, by: chain.last!))
    }
    for log in trust.logs { precondition(Sigstore.hash(log.key) == log.id) }

    try check()
    try check(identity: SigstoreIdentity(san: beacon.san, issuer: beacon.issuer))
    try check(message, try bundle("happy-path-v0.3-new-mediaType"))
    let world = try conformanceWorld()
    precondition(WorldStore.signed(world, identity: beacon) == message)
    precondition(WorldStore.signed(world) == nil)
    precondition(WorldStore.signed(Data("{}".utf8), identity: beacon) == nil)

    // The message.
    var tampered = message
    tampered[tampered.startIndex] ^= 0x20
    expect(.digest, "tampered manifest byte") { try check(tampered) }
    var undigested = good
    undigested.messageSignature?.messageDigest = nil
    expect(.signature, "tampered manifest byte without a digest") { try check(tampered, undigested) }
    var digest = good
    digest.messageSignature?.messageDigest?.digest = flip(good.messageSignature!.messageDigest!.digest)
    expect(.digest, "digest mismatch") { try check(message, digest) }
    var signature = good
    signature.messageSignature?.signature = flip(good.messageSignature!.signature, at: 12)
    expect(.signature, "message signature") { try check(message, signature) }
    var format = good
    format.mediaType = "application/vnd.dev.sigstore.bundle+json;version=0.1"
    expect(.format, "old bundle") { try check(message, format) }

    // The transparency log.
    var promise = good
    promise.verificationMaterial.tlogEntries![0].inclusionPromise!.signedEntryTimestamp =
      flip(good.verificationMaterial.tlogEntries![0].inclusionPromise!.signedEntryTimestamp, at: 20)
    expect(.promise, "bad SET") { try check(message, promise) }
    var moved = good
    moved.verificationMaterial.tlogEntries![0].integratedTime.value += 1
    expect(.promise, "integrated time changed") { try check(message, moved) }
    var unpromised = good
    unpromised.verificationMaterial.tlogEntries![0].inclusionPromise = nil
    expect(.promise, "no SET") { try check(message, unpromised) }
    var path = good
    path.verificationMaterial.tlogEntries![0].inclusionProof!.hashes!.reverse()
    expect(.proof, "inclusion proof") { try check(message, path) }
    var unproven = good
    unproven.verificationMaterial.tlogEntries![0].inclusionProof = nil
    expect(.proof, "no inclusion proof") { try check(message, unproven) }
    var twice = good
    twice.verificationMaterial.tlogEntries!.append(good.verificationMaterial.tlogEntries![0])
    expect(.log, "two log entries") { try check(message, twice) }
    expect(.log, "unknown log") { try check(trust: SigstoreTrust(authorities: trust.authorities, logs: [])) }

    // Time, the chain, and the identity.
    let integrated = TimeInterval(good.verificationMaterial.tlogEntries![0].integratedTime.value)
    expect(.time, "integrated time in the future") { try check(now: Date(timeIntervalSince1970: integrated - 3600)) }
    var late = trust
    late.logs[0].start = integrated + 1
    expect(.time, "log not yet valid") { try check(trust: late) }
    var rootOnly = trust
    rootOnly.authorities = trust.authorities.map { var a = $0; a.chain = [a.chain.last!]; return a }
    expect(.chain, "cert not chaining to the embedded intermediate") { try check(trust: rootOnly) }
    var swapped = trust
    swapped.authorities = trust.authorities.map { var a = $0; a.chain = [a.chain[0], a.chain[0]]; return a }
    expect(.chain, "intermediate not chaining to the root") { try check(trust: swapped) }
    var future = trust
    future.authorities = trust.authorities.map { var a = $0; a.start = integrated + 1; return a }
    expect(.chain, "authority not valid at integrated time") { try check(trust: future) }
    expect(.identity, "wrong SAN") {
      try check(identity: SigstoreIdentity(san: SigstoreIdentity.astraWorld.san, issuer: beacon.issuer))
    }
    expect(.identity, "SAN prefix") {
      try check(identity: SigstoreIdentity(san: String(beacon.san.dropLast()), issuer: beacon.issuer))
    }
    expect(.identity, "wrong issuer") {
      try check(identity: SigstoreIdentity(san: beacon.san, issuer: "https://accounts.google.com"))
    }
    expect(.identity, "wrong repository") {
      try check(identity: SigstoreIdentity(san: beacon.san, issuer: beacon.issuer,
        repository: "https://github.com/georgefarrowgreen1/georgefarrowgreen"))
    }
    expect(.identity, "wrong ref") {
      try check(identity: SigstoreIdentity(san: beacon.san, issuer: beacon.issuer, ref: "refs/heads/dev"))
    }
    expect(.identity, "the app's identity") { try check(identity: .astraWorld) }

    // Each conformance case must fail at the step it was made for.
    let cases: [(String, Sigstore.Refusal)] = [
      ("bundle-from-wrong-instance", .log), ("checkpoint-bad-keyhint", .checkpoint),
      ("checkpoint-wrong-roothash", .checkpoint), ("inclusion-proof-corrupted-hash", .proof),
      ("invalid-checkpoint-signature", .checkpoint), ("invalid-inclusion-proof", .proof),
      ("message-digest-mismatch", .digest), ("set-invalid-signature", .promise),
      ("signature-mismatch", .signature), ("wrong-hashedrekord-cert-and-sig", .entry),
      ("wrong-hashedrekord-entry", .entry)
    ]
    for (name, refusal) in cases {
      let candidate = try bundle(name)
      expect(refusal, name) { try check(message, candidate) }
    }
    print("PASS keyless Sigstore: chain, identity, signature, digest, SET, inclusion proof and checkpoint")
  }
}
