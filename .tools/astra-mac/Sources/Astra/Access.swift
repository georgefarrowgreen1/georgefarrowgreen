import AppKit
import SwiftUI
import CoreImage
import CryptoKit
import Security

// A remembered rider is a deliberate choice on this Mac. Keep only the
// rotating device credential in Keychain. The short-lived access token
// stays in AstraAccount. No token ever enters UserDefaults or the World.
struct SavedRider: Identifiable, Equatable {
  let id, handle: String
  init?(id:String, handle:String) {
    guard id.wholeMatch(of:#/astra-[a-f0-9]{32}/#) != nil,
      handle.wholeMatch(of:#/[a-z0-9_]{3,24}/#) != nil else { return nil }
    self.id = id
    self.handle = handle
  }
}

enum RiderKeychain {
  private static var scope: [String:Any] {
    [kSecClass as String:kSecClassGenericPassword,
     kSecAttrService as String:"ai.inflite.astra.remembered.v1",
     kSecAttrSynchronizable as String:false]
  }
  private static func query(_ id:String) -> [String:Any] {
    var q = scope
    q[kSecAttrAccount as String] = id
    return q
  }
  static func profiles() -> [SavedRider] {
    var q = scope
    q[kSecMatchLimit as String] = kSecMatchLimitAll
    q[kSecReturnAttributes as String] = true
    var raw:CFTypeRef?
    guard SecItemCopyMatching(q as CFDictionary,&raw) == errSecSuccess,
      let rows = raw as? [[String:Any]] else { return [] }
    return rows.compactMap { row -> SavedRider? in
      guard let id = row[kSecAttrAccount as String] as? String,
        let handle = row[kSecAttrLabel as String] as? String else { return nil }
      return SavedRider(id:id,handle:handle)
    }.sorted { $0.handle < $1.handle }
  }
  static func read(_ id:String) -> String? {
    var q = query(id)
    q[kSecReturnData as String] = true
    var raw:CFTypeRef?
    guard SecItemCopyMatching(q as CFDictionary,&raw) == errSecSuccess,
      let data = raw as? Data, let token = String(data:data,encoding:.utf8),
      token.wholeMatch(of:#/[0-9a-f]{64}/#) != nil else { return nil }
    return token
  }
  // Compare and swap. A late refresh cannot recreate a forgotten
  // account or replace credentials from another sign-in.
  private static func fingerprint(_ token:String) -> Data {
    Data(SHA256.hash(data:Data(token.utf8)))
  }
  static func store(_ rider:SavedRider,token:String,replacing old:String?) -> Bool {
    guard token.wholeMatch(of:#/[0-9a-f]{64}/#) != nil else { return false }
    var q = query(rider.id)
    let data:[String:Any] = [
      kSecAttrLabel as String:rider.handle,
      kSecAttrGeneric as String:fingerprint(token),
      kSecValueData as String:Data(token.utf8),
      kSecAttrAccessible as String:kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
    if let old {
      q[kSecAttrGeneric as String] = fingerprint(old)
      return SecItemUpdate(q as CFDictionary,data as CFDictionary) == errSecSuccess
    }
    q.merge(data) { _,new in new }
    return SecItemAdd(q as CFDictionary,nil) == errSecSuccess
  }
  @discardableResult static func remove(_ id:String,matching token:String? = nil) -> Bool {
    var q = query(id)
    if let token { q[kSecAttrGeneric as String] = fingerprint(token) }
    let result = SecItemDelete(q as CFDictionary)
    return result == errSecSuccess || result == errSecItemNotFound
  }
}

struct PhoneChallenge: Decodable {
  let link, proof, code:String
  let expiresIn:Int
  var url:String { "https://astra.inflite.ai/#astra-phone=" + link }
  static func parse(_ data:Data) throws -> Self {
    let v = try JSONDecoder().decode(Self.self,from:data)
    guard v.link.wholeMatch(of:#/[a-f0-9]{32}/#) != nil,
      v.proof.wholeMatch(of:#/[a-f0-9]{64}/#) != nil,
      v.code.wholeMatch(of:#/[0-9]{6}/#) != nil, (1...180).contains(v.expiresIn)
    else { throw AstraAccount.Failure.invalid }
    return v
  }
  var image:NSImage? {
    guard let filter = CIFilter(name:"CIQRCodeGenerator") else { return nil }
    filter.setValue(Data(url.utf8),forKey:"inputMessage")
    filter.setValue("M",forKey:"inputCorrectionLevel")
    guard let frame = filter.outputImage?.transformed(by:CGAffineTransform(scaleX:8,y:8)),
      let cg = CIContext(options:[.useSoftwareRenderer:true]).createCGImage(frame,from:frame.extent) else { return nil }
    return NSImage(cgImage:cg,size:frame.extent.size)
  }
}

@MainActor
final class PhoneLink: ObservableObject {
  @Published private(set) var challenge:PhoneChallenge?
  @Published private(set) var approved:String?
  @Published private(set) var note:String?
  @Published private(set) var expires = Date.distantPast
  private var request:Task<Void,Never>?
  func stop() {
    request?.cancel()
    request = nil
    if let challenge { Task { await AstraAccount.cancelPhone(challenge) } }
    challenge = nil
    approved = nil
  }
  func start() {
    stop()
    note = nil
    request = Task {
      do {
        let challenge = try await AstraAccount.beginPhone()
        if Task.isCancelled { await AstraAccount.cancelPhone(challenge); return }
        self.challenge = challenge
        expires = Date().addingTimeInterval(TimeInterval(challenge.expiresIn))
        while expires > Date() {
          try await Task.sleep(nanoseconds:2_500_000_000)
          guard expires > Date() else { break }
          if approved == nil {
            let handle = try await AstraAccount.pollPhone(challenge)
            try Task.checkCancellation()
            approved = handle
          }
        }
        throw AstraAccount.Failure.expired
      } catch {
        guard !Task.isCancelled else { return }
        switch error {
        case AstraAccount.Failure.expired: note = "This code has expired. Get a new code to try again."
        case AstraAccount.Failure.limited: note = "Too many requests. Wait a few minutes and try again."
        default: note = "Couldn’t reach Astra. Check your connection and get a new code."
        }
        stop()
      }
    }
  }
  func claim() -> (PhoneChallenge,String)? {
    guard let current = challenge, let handle = approved, expires > Date() else { return nil }
    request?.cancel()
    request = nil
    challenge = nil
    approved = nil
    return (current,handle)
  }
}

struct TrustChoice: View {
  @ObservedObject var host:Host
  var body: some View {
    Toggle(isOn:$host.rememberDevice) {
      VStack(alignment:.leading,spacing:2) {
        Text("Remember me on this Mac").font(.headline)
        Text("Anyone using this Mac login could ride as you.").font(.caption)
          .fixedSize(horizontal:false,vertical:true)
      }
    }.toggleStyle(.checkbox)
  }
}

struct PhoneScan: View {
  let challenge: PhoneChallenge
  var body:some View {
    if let qr = challenge.image {
      Image(nsImage:qr).interpolation(.none).resizable()
        .frame(width:196,height:196).padding(22)
        .background(.white,in:RoundedRectangle(cornerRadius:20))
        .accessibilityLabel("Scan with your phone camera to sign in to Astra.")
      Text("Enter this code on your phone").font(.headline)
      Text(verbatim:challenge.code).font(.system(size:32,weight:.semibold,design:.monospaced))
        .tracking(5).privacySensitive()
    } else {
      Text("Couldn’t display this QR code. Use your username and password.")
    }
  }
}

struct PhoneAccess: View {
  @ObservedObject var host:Host
  @StateObject private var link = PhoneLink()
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  var body:some View {
    VStack(spacing:14) {
      if let challenge = link.challenge {
        if let name = link.approved {
          VStack(spacing:14) {
            Image(systemName:"person.crop.circle.badge.checkmark").font(.largeTitle)
              .symbolEffect(.bounce,value:reduceMotion ? "" : name)
            Text("Sign in as @" + name + "?").font(.title2.bold()).lineLimit(2)
            Text("Continue only if this is your Astra username.").font(.callout)
            Button("Confirm sign-in") {
              guard let (q,handle) = link.claim() else { return }
              host.finishPhone(q,handle:handle)
            }.buttonStyle(GlassPill(primary:true)).keyboardShortcut(.defaultAction)
          }.transition(.lift(reduceMotion))
        } else {
          VStack(spacing:14) { PhoneScan(challenge:challenge) }.transition(.lift(reduceMotion))
        }
        Text(timerInterval:link.expires.addingTimeInterval(-180)...link.expires,countsDown:true)
          .monospacedDigit().font(.callout).multilineTextAlignment(.center)
          .accessibilityLabel("Time until this code expires")
      } else if let note = link.note ?? (host.status.isEmpty ? nil : host.status) {
        Label(note,systemImage:"exclamationmark.circle")
          .fixedSize(horizontal:false,vertical:true)
        Button("Get new code") { host.clearAccessMessage(); link.start() }
          .buttonStyle(GlassPill(primary:true))
      } else {
        ProgressView(host.busy ? "Signing in…" : "Preparing sign-in…").transition(.opacity)
      }
    }.padding(24).frame(maxWidth:.infinity).astraGlass(32).disabled(!host.ready)
      .animation(Motion.fade(reduceMotion,Motion.smooth),value:link.challenge?.link)
      .animation(Motion.fade(reduceMotion,Motion.bouncy),value:link.approved)
      .animation(Motion.fade(reduceMotion,Motion.smooth),value:link.note)
      .onAppear { link.start() }.onDisappear { link.stop() }
  }
}

struct RiderPicker: View {
  @ObservedObject var host:Host
  @State private var removal:SavedRider?
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  var body:some View {
    VStack(alignment:.leading,spacing:8) {
      Text("Remembered on this Mac").font(.headline)
      ForEach(host.profiles) { rider in
        HStack(spacing:8) {
          Button { host.choose(rider) } label: {
            HStack {
              Image(systemName:"person.crop.circle.fill")
              Text(verbatim:rider.handle).lineLimit(1)
              Spacer()
              Image(systemName:"arrow.right")
            }
          }.buttonStyle(GlassPill()).accessibilityLabel("Sign in as " + rider.handle)
          Button { removal = rider } label: {
            Image(systemName:"minus.circle").font(.system(size:16,weight:.medium))
              .foregroundStyle(.white).frame(width:36,height:36).astraCapsule(interactive:true)
          }.buttonStyle(SoftPress()).help("Forget rider").accessibilityLabel("Forget " + rider.handle)
        }.transition(.lift(reduceMotion,y:-6,blur:3))
      }
    }.disabled(!host.ready)
      .animation(Motion.fade(reduceMotion,Motion.snappy),value:host.profiles)
      .alert("Forget this rider?",isPresented:Binding(get:{ removal != nil },set:{ if !$0 { removal = nil } }),
        presenting:removal) { rider in
        Button("Forget rider",role:.destructive) { host.forget(rider) }
        Button("Cancel",role:.cancel) {}
      } message: { rider in
        Text("Remove the saved sign-in for " + rider.handle + " from this Mac. Ride files stay on this Mac.")
      }
  }
}

// Moving, softly lit high clouds over the existing hand-drawn mountain
// backdrop. The Timeline exists only on the native home, never on a ride.
struct SkyLight:View {
  let region:String?
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.scenePhase) private var phase
  // Use the same lightweight view layers on physical Macs and virtual
  // displays. Opening sign-in must not require a Metal shader library.
  private func stars(_ size:CGSize) -> some View {
    ForEach(0..<46,id:\.self) { n in
      let x = CGFloat((n * 431) % 971) / 971 * size.width
      let y = CGFloat((n * 199) % 263) / 263 * size.height * 0.2
      Circle().fill(Color.white.opacity(0.7)).frame(width:1.6,height:1.6)
        .position(x:x,y:y)
    }
  }
  private func clouds(_ size:CGSize,progress:Double,night:Bool) -> some View {
    let mist = Color.white.opacity(night ? 0.044 : 0.11)
    let light = LinearGradient(colors:[.clear,mist,.clear],startPoint:.leading,endPoint:.trailing)
    return ForEach(0..<8,id:\.self) { n in
      let t = (Double(n)*0.23 + progress).truncatingRemainder(dividingBy:1)
      let x = CGFloat(1.8*t - 0.4) * size.width
      let y = (0.07 + CGFloat(n%5)*0.034) * size.height
      Ellipse().fill(light).frame(width:size.width*0.48,height:size.height*0.036)
        .position(x:x,y:y)
    }
  }
  var body:some View {
    TimelineView(.animation(minimumInterval:1.0/15,paused:still || phase != .active)) { tick in
      let hour = Calendar.current.component(.hour,from:tick.date)
      let night = hour < 6 || hour >= 21
      let twilight = hour < 9 || hour >= 17
      let tone = night ? Color(red:0.01,green:0.05,blue:0.16).opacity(0.62)
        : twilight ? Color.orange.opacity(0.07) : Color.cyan.opacity(0.09)
      let progress = still ? 0.3 : tick.date.timeIntervalSinceReferenceDate/150
      GeometryReader { box in
        ZStack(alignment:.topLeading) {
          tone
          if let region {
            let coast = ["bay","coast","lake","sea","riviera"].contains { region.contains($0) }
            let glow = coast ? Color.cyan : Color.orange
            LinearGradient(colors:[.clear,glow.opacity(0.12),.clear],startPoint:.top,endPoint:.bottom)
              .frame(height:box.size.height*0.7)
          }
          if night { stars(box.size) }
          clouds(box.size,progress:progress,night:night)
        }
      }
    }.allowsHitTesting(false).accessibilityHidden(true)
  }
}

// A local, seamless wind bed. Generate the small PCM buffer only after
// the rider asks for sound. No microphone, network or music library.
@MainActor
final class WelcomeAudio:ObservableObject {
  @Published private(set) var playing = false
  private var sound:NSSound?
  func stop() { sound?.stop(); sound = nil; playing = false }
  func toggle() {
    if playing { stop(); return }
    let samples = 96_000
    var bytes = Data()
    func word(_ number:UInt32,_ count:Int = 4) {
      for i in 0..<count { bytes.append(UInt8(truncatingIfNeeded:number >> (8*i))) }
    }
    let length = UInt32(2*samples)
    bytes.append(Data("RIFF".utf8)); word(36+length); bytes.append(Data("WAVEfmt ".utf8))
    word(16); word(1,2); word(1,2); word(16000); word(32000); word(2,2); word(16,2)
    bytes.append(Data("data".utf8)); word(length)
    var seed:UInt32 = 127, low = 0.0, fast = 0.0
    for i in 0..<samples {
      seed = 1664525 &* seed &+ 1013904223
      let noise = Double(seed)/Double(UInt32.max)-0.5
      low += (noise-low)*0.02
      fast += (noise-fast)*0.12
      let gain = sin(Double.pi*Double(i)/Double(samples))
      let sample = Int16(clamping:Int((low+0.4*fast)*gain*7500))
      word(UInt32(UInt16(bitPattern:sample)),2)
    }
    sound = NSSound(data:bytes)
    sound?.loops = true
    playing = sound?.play() == true
  }
}
