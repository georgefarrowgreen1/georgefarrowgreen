import CryptoKit
import Foundation

// Keyless World patches. The Astra World patch workflow signs each manifest
// with a short-lived Fulcio certificate issued to that workflow's GitHub
// Actions identity, and Rekor records the signature. There is no long-lived
// key to keep or lose. A manifest is accepted only when all of this holds:
//   1. its SHA-256 matches the bundle's digest and the leaf key's ECDSA P-256
//      signature covers its exact bytes;
//   2. there is one Rekor v1 entry from a log in SigstoreTrust.swift, whose
//      signed entry timestamp (SET) is valid, whose inclusion proof leads to
//      the root hash of a checkpoint signed by that log, and whose
//      hashedrekord body names this digest, this signature and this
//      certificate;
//   3. Rekor's integrated time lies within the certificate's ten-minute
//      validity, the log's validity, and is not in the future;
//   4. at that time the certificate chains to an embedded Fulcio
//      intermediate and root;
//   5. the certificate is for code signing, and names the expected workflow
//      (SAN URI), OIDC issuer, repository and ref.
// .tools/astra-mac/sigstore.mjs performs the same steps in the workflow
// before anything is published.
struct SigstoreIdentity {
  var san: String
  var issuer: String
  var repository: String? = nil
  var ref: String? = nil
  static let astraWorld = SigstoreIdentity(
    san: "https://github.com/georgefarrowgreen1/georgefarrowgreen/.github/workflows/astra-world.yml@refs/heads/main",
    issuer: "https://token.actions.githubusercontent.com",
    repository: "https://github.com/georgefarrowgreen1/georgefarrowgreen",
    ref: "refs/heads/main")
}

struct SigstoreTrust {
  // chain is the intermediate first, then the root, as DER.
  struct Authority { var chain: [Data]; var start: TimeInterval; var end: TimeInterval? }
  // key is the log's SubjectPublicKeyInfo (DER); id is its SHA-256.
  struct Log { var key: Data; var id: Data; var start: TimeInterval; var end: TimeInterval? }
  var authorities: [Authority]
  var logs: [Log]
}

// A Sigstore bundle, protobuf-specs v0.3 JSON, as cosign writes it.
struct SigstoreBundle: Decodable {
  struct Integer: Decodable {
    var value: Int64
    init(_ value: Int64) { self.value = value }
    init(from decoder: Decoder) throws {
      let box = try decoder.singleValueContainer()
      if let text = try? box.decode(String.self) {
        guard (1...18).contains(text.utf8.count), text.utf8.allSatisfy({ (48...57).contains($0) }),
          let number = Int64(text) else { throw Sigstore.Refusal.format }
        value = number
      } else {
        value = try box.decode(Int64.self)
        guard value >= 0 else { throw Sigstore.Refusal.format }
      }
    }
  }
  struct Bytes: Decodable { var rawBytes: Data }
  struct LogID: Decodable { var keyId: Data }
  struct KindVersion: Decodable { var kind, version: String }
  struct Promise: Decodable { var signedEntryTimestamp: Data }
  struct Checkpoint: Decodable { var envelope: String }
  struct Proof: Decodable {
    var logIndex: Integer
    var rootHash: Data
    var treeSize: Integer
    var hashes: [Data]?
    var checkpoint: Checkpoint?
  }
  struct Entry: Decodable {
    var logIndex: Integer
    var logId: LogID
    var kindVersion: KindVersion
    var integratedTime: Integer
    var inclusionPromise: Promise?
    var inclusionProof: Proof?
    var canonicalizedBody: Data
  }
  struct Material: Decodable {
    var certificate: Bytes?
    var tlogEntries: [Entry]?
  }
  struct Digest: Decodable { var algorithm: String; var digest: Data }
  struct MessageSignature: Decodable { var messageDigest: Digest?; var signature: Data }
  var mediaType: String
  var verificationMaterial: Material
  var messageSignature: MessageSignature?
}

enum Sigstore {
  enum Refusal: Error {
    case format, certificate, digest, signature, log, entry, promise, proof, checkpoint, time, chain, identity
  }
  static let ecdsaSHA256 = "1.2.840.10045.4.3.2", ecdsaSHA384 = "1.2.840.10045.4.3.3"
  static let keyUsage = "2.5.29.15", subjectAltName = "2.5.29.17", basicConstraints = "2.5.29.19"
  static let extendedKeyUsage = "2.5.29.37", codeSigning = "1.3.6.1.5.5.7.3.3"
  static let issuerV1 = "1.3.6.1.4.1.57264.1.1", issuerV2 = "1.3.6.1.4.1.57264.1.8"
  static let repository = "1.3.6.1.4.1.57264.1.12", sourceRef = "1.3.6.1.4.1.57264.1.14"
  // Any critical extension outside these refuses the certificate.
  static let understood: Set<String> = [keyUsage, subjectAltName, basicConstraints, extendedKeyUsage, "2.5.29.14", "2.5.29.35"]
  static let mediaTypes: Set<String> = [
    "application/vnd.dev.sigstore.bundle+json;version=0.3", "application/vnd.dev.sigstore.bundle.v0.3+json"
  ]

  // One DER element: tag, whole encoding and contents. Definite lengths only.
  struct Node {
    let tag: UInt8
    let raw: [UInt8]
    let body: [UInt8]
    static func read(_ bytes: [UInt8], _ at: Int = 0) throws -> Node {
      guard at >= 0, at + 2 <= bytes.count else { throw Refusal.certificate }
      let tag = bytes[at]
      var length = Int(bytes[at + 1]), head = 2
      if length & 0x80 != 0 {
        let count = length & 0x7f
        guard (1...3).contains(count), at + 2 + count <= bytes.count else { throw Refusal.certificate }
        length = 0
        for i in 0..<count { length = length << 8 | Int(bytes[at + 2 + i]) }
        head += count
      }
      let start = at + head, end = start + length
      guard end <= bytes.count else { throw Refusal.certificate }
      return Node(tag: tag, raw: Array(bytes[at..<end]), body: Array(bytes[start..<end]))
    }
    func items() throws -> [Node] {
      var out: [Node] = []
      var at = 0
      while at < body.count {
        let node = try Node.read(body, at)
        out.append(node)
        at += node.raw.count
      }
      return out
    }
  }
  static func oid(_ body: [UInt8]) -> String {
    guard let first = body.first else { return "" }
    var parts = [Int(first) / 40, Int(first) % 40]
    var value = 0
    for byte in body.dropFirst() {
      value = value << 7 | Int(byte & 0x7f)
      if byte & 0x80 == 0 { parts.append(value); value = 0 }
    }
    return parts.map { String($0) }.joined(separator: ".")
  }
  static func time(_ node: Node) throws -> TimeInterval {
    guard node.tag == 0x17 || node.tag == 0x18 else { throw Refusal.certificate }
    let digits = node.tag == 0x17 ? 12 : 14
    guard node.body.count == digits + 1, node.body.last == 0x5a,
      node.body.prefix(digits).allSatisfy({ (48...57).contains($0) }) else { throw Refusal.certificate }
    let numbers = node.body.prefix(digits).map { Int($0) - 48 }
    func number(_ from: Int, _ count: Int) -> Int {
      numbers[from..<(from + count)].reduce(0) { $0 * 10 + $1 }
    }
    var year: Int
    var at: Int
    if node.tag == 0x17 {
      year = number(0, 2)
      year += year < 50 ? 2000 : 1900
      at = 2
    } else {
      year = number(0, 4)
      at = 4
    }
    var parts = DateComponents()
    parts.calendar = Calendar(identifier: .gregorian)
    parts.timeZone = TimeZone(identifier: "UTC")
    parts.year = year
    parts.month = number(at, 2)
    parts.day = number(at + 2, 2)
    parts.hour = number(at + 4, 2)
    parts.minute = number(at + 6, 2)
    parts.second = number(at + 8, 2)
    guard let date = parts.date else { throw Refusal.certificate }
    return date.timeIntervalSince1970
  }

  struct Extension { let critical: Bool; let value: [UInt8] }
  struct Certificate {
    let der: [UInt8]
    let tbs: [UInt8]
    let algorithm: String
    let signature: [UInt8]
    let issuer: [UInt8]
    let subject: [UInt8]
    let spki: [UInt8]
    let notBefore: TimeInterval
    let notAfter: TimeInterval
    let extensions: [String: Extension]
    init(_ der: [UInt8]) throws {
      let top = try Node.read(der)
      guard top.tag == 0x30, top.raw.count == der.count else { throw Refusal.certificate }
      let parts = try top.items()
      guard parts.count == 3, parts[0].tag == 0x30, parts[1].tag == 0x30, parts[2].tag == 0x03,
        parts[2].body.first == 0 else { throw Refusal.certificate }
      var fields = try parts[0].items()
      if fields.first?.tag == 0xa0 { fields.removeFirst() }
      guard fields.count >= 6, fields[1].raw == parts[1].raw, fields[3].tag == 0x30, fields[5].tag == 0x30
      else { throw Refusal.certificate }
      let validity = try fields[3].items()
      guard validity.count == 2, let algorithm = try parts[1].items().first, algorithm.tag == 0x06
      else { throw Refusal.certificate }
      var extensions: [String: Extension] = [:]
      for field in fields.dropFirst(6) where field.tag == 0xa3 {
        guard let list = try field.items().first, list.tag == 0x30 else { throw Refusal.certificate }
        for item in try list.items() {
          let pieces = try item.items()
          guard pieces.count >= 2, pieces[0].tag == 0x06, let value = pieces.last, value.tag == 0x04
          else { throw Refusal.certificate }
          let id = Sigstore.oid(pieces[0].body)
          guard extensions[id] == nil else { throw Refusal.certificate }
          let critical = pieces.count == 3 && pieces[1].tag == 0x01 && pieces[1].body.first != 0
          extensions[id] = Extension(critical: critical, value: value.body)
        }
      }
      self.der = der
      tbs = parts[0].raw
      self.algorithm = Sigstore.oid(algorithm.body)
      signature = Array(parts[2].body.dropFirst())
      issuer = fields[2].raw
      subject = fields[4].raw
      spki = fields[5].raw
      notBefore = try Sigstore.time(validity[0])
      notAfter = try Sigstore.time(validity[1])
      self.extensions = extensions
    }
    // The text of a Fulcio extension that holds a DER UTF8String.
    func text(_ id: String) -> String? {
      guard let value = extensions[id]?.value, let node = try? Node.read(value), node.tag == 0x0c,
        node.raw.count == value.count else { return nil }
      return String(bytes: node.body, encoding: .utf8)
    }
  }

  // ECDSA over SHA-256 or SHA-384 with a P-256 or P-384 public key (DER SPKI).
  static func valid(key spki: [UInt8], signature: [UInt8], message: [UInt8], algorithm: String) -> Bool {
    let data = Data(message)
    if let key = try? P256.Signing.PublicKey(derRepresentation: spki),
      let seal = try? P256.Signing.ECDSASignature(derRepresentation: signature) {
      switch algorithm {
      case ecdsaSHA256: return key.isValidSignature(seal, for: SHA256.hash(data: data))
      case ecdsaSHA384: return key.isValidSignature(seal, for: SHA384.hash(data: data))
      default: return false
      }
    }
    if let key = try? P384.Signing.PublicKey(derRepresentation: spki),
      let seal = try? P384.Signing.ECDSASignature(derRepresentation: signature) {
      switch algorithm {
      case ecdsaSHA256: return key.isValidSignature(seal, for: SHA256.hash(data: data))
      case ecdsaSHA384: return key.isValidSignature(seal, for: SHA384.hash(data: data))
      default: return false
      }
    }
    return false
  }
  static func signed(_ child: Certificate, by parent: Certificate) -> Bool {
    child.issuer == parent.subject &&
      valid(key: parent.spki, signature: child.signature, message: child.tbs, algorithm: child.algorithm)
  }
  static func within(_ time: TimeInterval, _ start: TimeInterval, _ end: TimeInterval?) -> Bool {
    time >= start && time <= (end ?? .infinity)
  }
  static func hash(_ parts: Data...) -> Data {
    var hasher = SHA256()
    for part in parts { hasher.update(data: part) }
    return Data(hasher.finalize())
  }
  static func hex(_ data: Data) -> String { data.map { String(format: "%02x", $0) }.joined() }

  // RFC 9162 section 2.1.3.2: the leaf at index is in the tree of this size and root.
  static func included(index: Int64, size: Int64, leaf: Data, path: [Data], root: Data) -> Bool {
    guard index >= 0, index < size else { return false }
    var fn = UInt64(index), sn = UInt64(size - 1), node = leaf
    for sibling in path {
      guard sn != 0, sibling.count == 32 else { return false }
      if fn & 1 == 1 || fn == sn {
        node = hash(Data([1]), sibling, node)
        if fn & 1 == 0 {
          while fn & 1 == 0 && fn != 0 { fn >>= 1; sn >>= 1 }
        }
      } else {
        node = hash(Data([1]), node, sibling)
      }
      fn >>= 1
      sn >>= 1
    }
    return sn == 0 && node == root
  }
  // A signed note: origin, tree size and root hash, then a blank line and
  // signature lines "— name base64(keyhint ‖ signature)".
  static func checkpoint(_ envelope: String, _ log: SigstoreTrust.Log, size: Int64, root: Data) -> Bool {
    guard let split = envelope.range(of: "\n\n") else { return false }
    let note = String(envelope[..<split.lowerBound]) + "\n"
    let lines = note.dropLast().split(separator: "\n", omittingEmptySubsequences: false)
    guard lines.count >= 3, !lines[0].isEmpty, String(lines[1]) == String(size),
      String(lines[2]) == root.base64EncodedString() else { return false }
    let hint = Data(log.id.prefix(4))
    return envelope[split.upperBound...].split(separator: "\n").contains { line in
      guard line.hasPrefix("\u{2014} ") else { return false }
      let words = line.dropFirst(2).split(separator: " ", omittingEmptySubsequences: false)
      guard words.count == 2, !words[0].isEmpty, let raw = Data(base64Encoded: String(words[1])), raw.count > 4,
        Data(raw.prefix(4)) == hint else { return false }
      return valid(key: [UInt8](log.key), signature: [UInt8](raw.dropFirst(4)), message: Array(note.utf8),
        algorithm: ecdsaSHA256)
    }
  }
  private struct Record: Decodable {
    struct Hash: Decodable { let algorithm, value: String }
    struct Content: Decodable { let hash: Hash }
    struct Key: Decodable { let content: Data }
    struct Signature: Decodable { let content: Data; let publicKey: Key }
    struct Spec: Decodable { let data: Content; let signature: Signature }
    let apiVersion, kind: String
    let spec: Spec
  }
  static func pem(_ data: Data) -> [UInt8]? {
    guard let text = String(data: data, encoding: .utf8) else { return nil }
    let begin = "-----BEGIN CERTIFICATE-----\n", end = "-----END CERTIFICATE-----"
    guard text.hasPrefix(begin), let close = text.range(of: end),
      text[close.upperBound...] == "" || text[close.upperBound...] == "\n" else { return nil }
    let body = text[text.index(text.startIndex, offsetBy: begin.count)..<close.lowerBound]
    guard body.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || "+/=\n".contains($0)) }),
      let der = Data(base64Encoded: body.replacingOccurrences(of: "\n", with: "")) else { return nil }
    return [UInt8](der)
  }

  static func verify(_ message: Data, _ bundle: SigstoreBundle, identity: SigstoreIdentity,
                     trust: SigstoreTrust, now: Date = Date()) throws {
    guard mediaTypes.contains(bundle.mediaType), let raw = bundle.verificationMaterial.certificate?.rawBytes,
      let sealed = bundle.messageSignature else { throw Refusal.format }
    let leaf = try Certificate([UInt8](raw))
    let digest = hash(message)
    // 1. The message.
    if let stated = sealed.messageDigest {
      guard stated.algorithm == "SHA2_256", stated.digest == digest else { throw Refusal.digest }
    }
    guard let key = try? P256.Signing.PublicKey(derRepresentation: leaf.spki) else { throw Refusal.certificate }
    guard let signature = try? P256.Signing.ECDSASignature(derRepresentation: sealed.signature),
      key.isValidSignature(signature, for: message) else { throw Refusal.signature }
    // 2. The transparency log.
    guard let entries = bundle.verificationMaterial.tlogEntries, entries.count == 1,
      let log = trust.logs.first(where: { $0.id == entries[0].logId.keyId }) else { throw Refusal.log }
    let entry = entries[0]
    guard entry.kindVersion.kind == "hashedrekord", entry.kindVersion.version == "0.0.1" else { throw Refusal.entry }
    let body = entry.canonicalizedBody, integrated = entry.integratedTime.value
    guard let promise = entry.inclusionPromise else { throw Refusal.promise }
    let canonical = "{\"body\":\"" + body.base64EncodedString() + "\",\"integratedTime\":" + String(integrated) +
      ",\"logID\":\"" + hex(log.id) + "\",\"logIndex\":" + String(entry.logIndex.value) + "}"
    guard valid(key: [UInt8](log.key), signature: [UInt8](promise.signedEntryTimestamp), message: Array(canonical.utf8),
      algorithm: ecdsaSHA256) else { throw Refusal.promise }
    guard let proof = entry.inclusionProof, let note = proof.checkpoint,
      included(index: proof.logIndex.value, size: proof.treeSize.value, leaf: hash(Data([0]), body),
        path: proof.hashes ?? [], root: proof.rootHash) else { throw Refusal.proof }
    guard checkpoint(note.envelope, log, size: proof.treeSize.value, root: proof.rootHash) else { throw Refusal.checkpoint }
    guard let record = try? JSONDecoder().decode(Record.self, from: body), record.apiVersion == "0.0.1",
      record.kind == "hashedrekord", record.spec.data.hash.algorithm == "sha256",
      record.spec.data.hash.value == hex(digest), record.spec.signature.content == sealed.signature,
      pem(record.spec.signature.publicKey.content) == leaf.der else { throw Refusal.entry }
    // 3. Time, from the log, never from this Mac's clock alone.
    let seen = TimeInterval(integrated)
    guard seen <= now.timeIntervalSince1970 + 60, within(seen, log.start, log.end),
      within(seen, leaf.notBefore, leaf.notAfter) else { throw Refusal.time }
    // 4. The certificate chain at that time.
    let chained = trust.authorities.contains { authority in
      guard within(seen, authority.start, authority.end),
        let chain = try? authority.chain.map({ try Certificate([UInt8]($0)) }),
        let intermediate = chain.first, signed(leaf, by: intermediate) else { return false }
      var child = intermediate
      for parent in chain.dropFirst() {
        guard within(seen, child.notBefore, child.notAfter), signed(child, by: parent) else { return false }
        child = parent
      }
      return within(seen, child.notBefore, child.notAfter)
    }
    guard chained else { throw Refusal.chain }
    // 5. What the certificate is for, and whom it names.
    guard leaf.extensions.allSatisfy({ !$0.value.critical || understood.contains($0.key) }),
      let usage = leaf.extensions[keyUsage].flatMap({ try? Node.read($0.value) }), usage.tag == 0x03,
      usage.body.count >= 2, usage.body[1] & 0x80 != 0,
      let purposes = leaf.extensions[extendedKeyUsage].flatMap({ try? Node.read($0.value).items() }),
      purposes.contains(where: { $0.tag == 0x06 && oid($0.body) == codeSigning })
    else { throw Refusal.certificate }
    if let basic = leaf.extensions[basicConstraints] {
      guard let items = try? Node.read(basic.value).items(),
        items.first.map({ $0.tag != 0x01 || $0.body.first == 0 }) ?? true else { throw Refusal.certificate }
    }
    guard let names = leaf.extensions[subjectAltName].flatMap({ try? Node.read($0.value).items() }),
      names.count == 1, names[0].tag == 0x86, String(bytes: names[0].body, encoding: .ascii) == identity.san
    else { throw Refusal.identity }
    let v1 = leaf.extensions[issuerV1].map { String(bytes: $0.value, encoding: .utf8) }
    let v2 = leaf.extensions[issuerV2].map { _ in leaf.text(issuerV2) }
    guard v1 != nil || v2 != nil, v1 == nil || v1! == identity.issuer, v2 == nil || v2! == identity.issuer
    else { throw Refusal.identity }
    if let repository = identity.repository, leaf.text(Sigstore.repository) != repository { throw Refusal.identity }
    if let ref = identity.ref, leaf.text(sourceRef) != ref { throw Refusal.identity }
  }
}
