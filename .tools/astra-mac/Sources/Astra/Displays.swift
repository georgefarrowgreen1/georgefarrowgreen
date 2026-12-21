import Accessibility
import AppKit
import SwiftUI
import WebKit
import MetalKit

// The dashboard mirrors a few already formatted readings. It never owns
// a second recorder or a second Bluetooth connection.
@MainActor final class RideDisplays: NSObject, ObservableObject {
  @Published var screens = NSScreen.screens
  @Published var values: [String: String] = [:]
  @Published var zoom = UserDefaults.standard.double(forKey: "AstraHUDScale")
  weak var game: WKWebView?
  let metal = MetalRide()
  private var dashboards: [CGDirectDisplayID: NSWindow] = [:]
  private func number(_ screen: NSScreen) -> CGDirectDisplayID? {
    (screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)?.uint32Value
  }
  private var awake: NSObjectProtocol?
  private var expiry: Timer?
  private var moving = false
  private var requested: NSScreen?
  var changed: (([String: Any]) -> Void)?

  override init() {
    super.init()
    if !(0.8...1.35).contains(zoom) { zoom = 1 }
    let center = NotificationCenter.default
    for name in [NSApplication.didChangeScreenParametersNotification,
      NSWindow.didChangeScreenNotification, NSWindow.didChangeBackingPropertiesNotification] {
      center.addObserver(self, selector: #selector(refresh(_:)), name: name, object: nil)
    }
    center.addObserver(self, selector: #selector(exited(_:)), name: NSWindow.didExitFullScreenNotification, object: nil)
    center.addObserver(self, selector: #selector(closing(_:)), name: NSWindow.willCloseNotification, object: nil)
  }
  // One window moving between displays posts a screen and a backing change,
  // and an arrangement change posts one for every window. Settle them all
  // into a single pass about 100 ms later.
  private var settling = false
  private var arranged = false
  private var described: NSDictionary?
  @objc func refresh(_ note: Notification) {
    if note.name == NSApplication.didChangeScreenParametersNotification { arranged = true }
    guard !settling else { return }
    settling = true
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [weak self] in self?.settle() }
  }
  private func settle() {
    settling = false
    let current = NSScreen.screens
    if current != screens { screens = current }
    let attached = Set(current.compactMap(number))
    // AppKit can hand out new NSScreen objects when the arrangement, Dock or
    // resolution changes. Only a display that is gone closes its mirror.
    if let screen = metal.screen, let id = number(screen), !attached.contains(id) { metal.close() }
    else { metal.refreshDemand() }
    for id in Array(dashboards.keys) where !attached.contains(id) {
      dashboards.removeValue(forKey: id)?.close()
    }
    if arranged, let window = rideWindow { keepOnScreen(window) }
    arranged = false
    // The page only keeps the ride window's display. Tell it when that
    // display, or what it can do, actually changes.
    guard let screen = game?.window?.screen else { return }
    let descriptor = describe(screen)
    let fresh = descriptor as NSDictionary
    guard described.map({ !$0.isEqual(fresh) }) ?? true else { return }
    described = fresh
    changed?(descriptor)
  }
  func describe(_ s: NSScreen) -> [String: Any] {
    let scale = s.backingScaleFactor
    return ["name": s.localizedName, "width": Int(s.frame.width * scale),
      "height": Int(s.frame.height * scale), "scale": scale, "hz": s.maximumFramesPerSecond,
      "wideColour": s.colorSpace?.cgColorSpace?.isWideGamutRGB ?? false, "edr": s.maximumPotentialExtendedDynamicRangeColorComponentValue]
  }
  func title(_ s: NSScreen) -> String {
    let w = Int(s.frame.width * s.backingScaleFactor)
    let h = Int(s.frame.height * s.backingScaleFactor)
    return s.localizedName + " · " + String(w) + " × " + String(h) + " · " + String(s.maximumFramesPerSecond) + " Hz"
  }
  func scale(_ level: Double) {
    zoom = level
    UserDefaults.standard.set(level, forKey: "AstraHUDScale")
    game?.pageZoom = level
    metal.zoom(level)
  }
  func move(to screen: NSScreen) {
    guard let window = game?.window, !moving else { return }
    if window.styleMask.contains(.fullScreen) {
      moving = true
      requested = screen
      window.toggleFullScreen(nil)
    } else {
      window.setFrame(screen.visibleFrame, display: true, animate: true)
      window.saveFrame(usingName: "AstraRideWindow")
    }
  }
  @objc private func exited(_ note: Notification) {
    guard moving, let window = note.object as? NSWindow, window === game?.window else { return }
    moving = false
    defer { requested = nil }
    guard let id = requested.flatMap(number),
      let screen = NSScreen.screens.first(where: { number($0) == id }) else { return }
    window.setFrame(screen.visibleFrame, display: true)
    window.saveFrame(usingName: "AstraRideWindow")
    DispatchQueue.main.async { window.toggleFullScreen(nil) }
  }
  @objc private func closing(_ note: Notification) {
    guard let window = note.object as? NSWindow else { return }
    if window === game?.window {
      let ride = riding?() == true
      stop()
      closeData()
      // Closing the ride window ends a ride the way Quit does: through the
      // save-on-quit path. With the dashboards and the Metal mirror closed
      // that is normally the last window, and AppKit quits by itself. If
      // anything else is still open (a save panel, an update window), the
      // ride must not keep running out of sight, so quit explicitly.
      if ride {
        DispatchQueue.main.async {
          let others = NSApp.windows.contains { $0 !== window && $0.isVisible && $0.sheetParent == nil }
          if others { NSApp.terminate(nil) }
        }
      }
    } else {
      dashboards = dashboards.filter { $0.value !== window }
    }
  }
  func closeData() {
    metal.close()
    let windows = Array(dashboards.values)
    dashboards.removeAll()
    for window in windows { window.close() }
  }
  func show(on screen: NSScreen) {
    guard let id = number(screen) else { return }
    if dashboards[id] == nil {
      let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 840, height: 530),
        styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false)
      window.title = "Astra · Ride data"
      window.isReleasedWhenClosed = false
      window.contentMinSize = NSSize(width: 540, height: 335)
      window.contentView = NSHostingView(rootView: RideData(displays: self))
      dashboards[id] = window
    }
    let dashboard = dashboards[id]
    if dashboard?.styleMask.contains(.fullScreen) == false {
      let same = screen == game?.window?.screen
      let frame = screen.visibleFrame
      dashboard?.setFrame(same ? frame.insetBy(dx: frame.width * 0.15, dy: frame.height * 0.16) : frame, display: true)
    }
    dashboard?.makeKeyAndOrderFront(nil)
  }
  func feed(_ fields: [String: String]) {
    let next = fields.mapValues { String($0.prefix(90)) }
    if values != next { values = next; metal.updateData(next) }
    if awake == nil {
      awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleDisplaySleepDisabled], reason: "Astra ride")
    }
    expiry?.invalidate()
    // Common modes: a live resize or drag must not hold back the safety stop.
    let safety = Timer(timeInterval: 8, repeats: false) { [weak self] _ in
      Task { @MainActor in self?.stop() }
    }
    RunLoop.main.add(safety, forMode: .common)
    expiry = safety
  }
  func stop() {
    expiry?.invalidate()
    metal.stop()
    metal.updateData([:])
    if !values.isEmpty { values = [:] }
    if let token = awake { ProcessInfo.processInfo.endActivity(token); awake = nil }
  }

  // MARK: The ride window
  //
  // SwiftUI owns the main window and its delegate, so it is left alone. The
  // close button and ⌘W ask first while a ride is under way, and the
  // restored frame is kept on a display that is there.
  private weak var rideWindow: NSWindow?
  // The page has a recorder open (any destination, from launch until home).
  private var riding: (() -> Bool)?
  private var keys: Any?
  private var asking = false
  // A ride is under way while its readings arrive: the 3D ride is drawing.
  // Garage, Progress or the route picker close without asking.
  private var underWay: Bool { awake != nil && riding?() == true }

  func adopt(_ window: NSWindow, riding: @escaping () -> Bool) {
    self.riding = riding
    if rideWindow !== window {
      rideWindow = window
      window.setFrameAutosaveName("AstraRideWindow")
      // The saved frame can belong to a display that is no longer attached.
      keepOnScreen(window)
    }
    if let button = window.standardWindowButton(.closeButton), button.target !== self {
      button.target = self
      button.action = #selector(closeClicked(_:))
    }
    if keys == nil {
      keys = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
        let held = MainActor.assumeIsolated { self?.closeKey(event) ?? false }
        return held ? nil : event
      }
    }
  }
  /// A frame that lies wholly within one of `areas`, or nil when it already
  /// does. The area it overlaps most wins; with no overlap, the first (the
  /// display with the menu bar). The size shrinks only to fit that area.
  static func fit(_ frame: NSRect, in areas: [NSRect]) -> NSRect? {
    guard let first = areas.first, !areas.contains(where: { $0.contains(frame) }) else { return nil }
    func overlap(_ area: NSRect) -> CGFloat {
      let shared = area.intersection(frame)
      return shared.isNull ? 0 : shared.width * shared.height
    }
    let best = areas.max { overlap($0) < overlap($1) }
    let area = best.map { overlap($0) > 0 ? $0 : first } ?? first
    let width = min(frame.width, area.width), height = min(frame.height, area.height)
    return NSRect(x: min(max(frame.minX, area.minX), area.maxX - width),
      y: min(max(frame.minY, area.minY), area.maxY - height), width: width, height: height)
  }
  private func keepOnScreen(_ window: NSWindow) {
    guard !moving, !window.styleMask.contains(.fullScreen), !window.isMiniaturized, !window.inLiveResize,
      let frame = Self.fit(window.frame, in: NSScreen.screens.map(\.visibleFrame)) else { return }
    window.setFrame(frame, display: true)
  }
  @objc private func closeClicked(_ sender: Any?) {
    guard let window = rideWindow else { return }
    if underWay { confirmClose(window) } else { window.performClose(sender) }
  }
  private func closeKey(_ event: NSEvent) -> Bool {
    guard let window = rideWindow, event.window === window, underWay,
      event.modifierFlags.intersection(.deviceIndependentFlagsMask) == .command,
      event.charactersIgnoringModifiers?.lowercased() == "w" else { return false }
    confirmClose(window)
    return true
  }
  /// The End ride sheet. Return saves and closes; Esc keeps riding.
  static func endRideAlert() -> NSAlert {
    let alert = NSAlert()
    alert.messageText = "End ride?"
    alert.informativeText = "Astra saves your ride on this Mac, releases the trainer and closes. Your ride data and Metal windows close with it."
    alert.icon = NSApplication.shared.applicationIconImage
    alert.addButton(withTitle: "Save & close")
    alert.addButton(withTitle: "Keep riding").keyEquivalent = "\u{1b}"
    return alert
  }
  // Ending the ride from here takes the same path as Quit: the recorder saves
  // the unfinished ride and the trainer is released before Astra closes.
  private func confirmClose(_ window: NSWindow) {
    guard !asking else { return }
    guard window.attachedSheet == nil else { return NSSound.beep() }
    asking = true
    let alert = Self.endRideAlert()
    alert.beginSheetModal(for: window) { [weak self, weak window] response in
      self?.asking = false
      guard response == .alertFirstButtonReturn, let window else { return }
      window.close()
    }
  }
}

struct RideData: View {
  @ObservedObject var displays: RideDisplays
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    GeometryReader { box in
      let size = min(box.size.width/28,box.size.height/20)
      ZStack {
        if displays.values.isEmpty {
          RideWaiting(size:size)
            .frame(maxWidth:.infinity,maxHeight:.infinity)
            .transition(.lift(reduceMotion,y:16,blur:0))
        } else {
          RideHUD(values:displays.values,zoom:displays.zoom,announce:true)
            .transition(.opacity)
        }
      }.animation(Motion.fade(reduceMotion,Motion.smooth),value:displays.values.isEmpty)
    }
    .foregroundStyle(.white)
    // The backdrop dims with the same motion as the readings arriving over it.
    .background {
      Skyline().overlay(Color(red:0.01,green:0.06,blue:0.14).opacity(displays.values.isEmpty ? 0.25 : 0.76)
        .animation(Motion.fade(reduceMotion,Motion.smooth),value:displays.values.isEmpty))
    }
    .preferredColorScheme(.dark)
  }
}

/// Shown in the ride data and Metal windows until readings arrive. The
/// bicycle rocks gently, like a bike waiting at the start; still with Reduce Motion.
struct RideWaiting: View {
  let size: CGFloat
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  var body: some View {
    VStack(spacing:size * 0.5) {
      let well = SymbolWell(symbol:"bicycle",color:.mint,size:size*2.5)
      if reduceMotion { well } else {
        well.phaseAnimator([0.0, -3, 0, 3]) { view, tilt in
          view.rotationEffect(.degrees(tilt)).offset(y:CGFloat(abs(tilt)) * -0.6)
        } animation: { _ in .easeInOut(duration:0.9) }
      }
      Text("Waiting for ride").font(.system(size:size*1.13,weight:.bold,design:.rounded))
      Text("Start or resume a ride in Astra.").font(.system(size:max(12,size*0.62),weight:.medium))
        .foregroundStyle(HUDPalette.dim)
    }.padding(size*1.12).astraGlass(size*1.2)
      .accessibilityElement(children:.combine)
  }
}

struct DisplayMenu: View {
  @ObservedObject var displays: RideDisplays
  var body: some View {
    Menu("Move ride to") {
      ForEach(displays.screens, id: \.self) { s in
        Button(displays.title(s)) { displays.move(to: s) }
      }
    }
    Menu("Show live ride data on") {
      ForEach(displays.screens, id: \.self) { s in
        Button(displays.title(s)) { displays.show(on: s) }
      }
    }
    Menu("Show Metal 3D ride on") {
      ForEach(displays.screens, id: \.self) { screen in
        Button(displays.title(screen)) { displays.metal.show(on:screen, beside:displays.game?.window?.screen) }
      }
    }
    Button("Close Metal 3D ride") { displays.metal.close() }
    Button("Close ride data windows") { displays.closeData() }
    // A picker, so the menu shows the native checkmark beside the current size.
    Picker("Interface size", selection: Binding(
      get: { Int((displays.zoom * 100).rounded()) },
      set: { displays.scale(Double($0) / 100) })) {
      ForEach([85, 100, 115, 125], id: \.self) { percent in
        Text(String(percent) + "%").tag(percent)
      }
    }
  }
}

// A single, on-demand pass at telemetry cadence. The dashboard never runs a
// second 3D ride loop and shares no GPU state with the WebKit ride.
struct RouteProfile: View {
  let heights: [Float]
  static func decode(_ message: String?) -> [Float]? {
    guard let bytes = message?.utf8, bytes.count == 66, bytes.allSatisfy({ (48...57).contains($0) }) else { return nil }
    let values = Array(bytes)
    return stride(from: 0, to: 66, by: 2).map { i in
      let n = Int(values[i] - 48) * 10 + Int(values[i + 1] - 48)
      return Float(n) / 99
    }
  }
  var body: some View {
    ZStack(alignment: .topTrailing) {
      if let renderer = TerrainPass.shared {
        MetalProfile(renderer: renderer, heights: heights)
      } else {
        Canvas { context, size in
          var path = Path()
          path.move(to: CGPoint(x: 0, y: size.height))
          for (i, h) in heights.enumerated() {
            path.addLine(to: CGPoint(x: size.width * CGFloat(i) / 32, y: size.height * (0.84 - 0.63 * CGFloat(h))))
          }
          path.addLine(to: CGPoint(x: size.width, y: size.height))
          context.fill(path, with: .color(.mint.opacity(0.65)))
        }
      }
      Text("800 m").font(.caption.bold()).padding(4)
    }
  }
}

@MainActor final class TerrainPass {
  static let shared = TerrainPass()
  let queue: MTLCommandQueue
  let pipeline: MTLRenderPipelineState
  private init?() {
    guard let device = MTLCreateSystemDefaultDevice(), let queue = device.makeCommandQueue() else { return nil }
    self.queue = queue
    let code = """
    #include <metal_stdlib>
    using namespace metal;
    struct Vertex { float4 p [[position]]; float2 uv; };
    vertex Vertex terrainVertex(uint i [[vertex_id]]) {
      float2 uv = float2((i << 1) & 2, i & 2);
      return Vertex{float4(uv*2.0-1.0,0,1),uv};
    }
    fragment float4 terrainFragment(Vertex in [[stage_in]], constant float *elevation [[buffer(0)]]) {
      float x = in.uv.x * 32.0;
      int i = min(31, int(x));
      float slope = elevation[i+1]-elevation[i];
      float h = 0.16 + 0.63 * (elevation[i] + fract(x) * slope);
      float depth = h-in.uv.y;
      float pixel = max(fwidth(depth), 0.001);
      float3 sky = mix(float3(0.035,0.09,0.15),float3(0.09,0.21,0.29),in.uv.y);
      float3 ground = mix(float3(0.18,0.83,0.72),float3(1.0,0.57,0.25),smoothstep(0.025,0.18,slope));
      ground *= (0.36+0.52*smoothstep(0.0,h,in.uv.y)) * (0.95+0.05*cos(48.0*depth));
      float3 colour = mix(sky,ground,smoothstep(-pixel,pixel,depth));
      colour += 0.58 * (1.0-smoothstep(0.0,1.6*pixel,abs(depth)));
      return float4(colour,1);
    }
    """
    guard let lib = try? device.makeLibrary(source: code, options: nil) else { return nil }
    let layout = MTLRenderPipelineDescriptor()
    layout.vertexFunction = lib.makeFunction(name: "terrainVertex")
    layout.fragmentFunction = lib.makeFunction(name: "terrainFragment")
    layout.colorAttachments[0].pixelFormat = .bgra8Unorm
    guard let pipeline = try? device.makeRenderPipelineState(descriptor: layout) else { return nil }
    self.pipeline = pipeline
  }
}

private final class ProfileView: MTKView {
  var heights: [Float] = []
  override func draw(_ dirtyRect: NSRect) {
    guard heights.count == 33, let renderer = TerrainPass.shared,
      let pass = currentRenderPassDescriptor, let drawable = currentDrawable,
      let command = renderer.queue.makeCommandBuffer(),
      let encoder = command.makeRenderCommandEncoder(descriptor: pass) else { return }
    encoder.setRenderPipelineState(renderer.pipeline)
    heights.withUnsafeBytes { raw in
      encoder.setFragmentBytes(raw.baseAddress!, length: raw.count, index: 0)
    }
    encoder.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
    encoder.endEncoding()
    command.present(drawable)
    command.commit()
  }
}

private struct MetalProfile: NSViewRepresentable {
  let renderer: TerrainPass
  let heights: [Float]
  func makeNSView(context: Context) -> ProfileView {
    let view = ProfileView(frame: .zero, device: renderer.queue.device)
    view.isPaused = true
    view.enableSetNeedsDisplay = true
    return view
  }
  func updateNSView(_ view: ProfileView, context: Context) {
    if view.heights != heights {
      view.heights = heights
      view.needsDisplay = true
    }
  }
}

// MARK: - Ride instrument bar and Pulses
//
// The native counterpart of the web ride HUD: one centred glass bar along the
// bottom (Speed · Cadence · Power · Heart · Time, with Distance and Climbed at
// the ends when there is room) and up to two Pulses at the top. It reads only
// the formatted readings the ride already sends with "telemetry".

enum HUDPalette {
  static let mint = Color(red:0.557,green:0.961,blue:0.812)   // #8ef5cf
  static let amber = Color(red:1,green:0.773,blue:0.420)      // #ffc56b
  static let sky = Color(red:0.549,green:0.784,blue:1)        // #8cc8ff
  static let rose = Color(red:1,green:0.561,blue:0.639)       // #ff8fa3
  static let dim = Color(red:0.624,green:0.690,blue:0.800)    // #9fb0cc
  static let detail = Color(red:0.776,green:0.827,blue:0.918) // #c6d3ea
}

/// "245 W · sim" → number "245", unit "W", notes ["sim"]. "24:13" → number only.
struct RideReading: Equatable {
  let raw: String
  let number: String
  let unit: String
  let notes: [String]
  init(_ value: String?, unit fallback: String = "") {
    let text = (value ?? "").trimmingCharacters(in:.whitespaces)
    raw = text.isEmpty ? "—" : text
    var parts = text.components(separatedBy:" · ")
    let main = parts.isEmpty ? "" : parts.removeFirst()
    notes = parts.filter { !$0.isEmpty }
    if let space = main.firstIndex(of:" ") {
      number = String(main[..<space])
      unit = String(main[main.index(after:space)...])
    } else {
      number = main.isEmpty ? "—" : main
      unit = main.isEmpty ? fallback : ""
    }
  }
  var value: Double? { RideReading.parse(number) }
  static func parse(_ text: String?) -> Double? {
    guard let text else { return nil }
    let cleaned = text.replacingOccurrences(of:"−",with:"-").filter { "0123456789.-".contains($0) }
    // A reading is at most 90 characters: a run of digits is not a distance.
    // Pulses turn values into Int milestones, which would trap past Int.max.
    guard !cleaned.isEmpty, let value = Double(cleaned), value.isFinite, abs(value) < 1e9 else { return nil }
    return value
  }
}

/// The shared overlay: where you are, Pulses, and the instrument bar.
struct RideHUD: View {
  let values: [String: String]
  let zoom: Double
  var announce = false
  @StateObject private var deck = PulseDeck()

  var body: some View {
    GeometryReader { box in
      // A big external display gets the larger bar, as the web HUD does past 2000 px.
      let base: CGFloat = box.size.width >= 1900 && box.size.height >= 1000 ? 1.3 : 1
      let scale = base * CGFloat(zoom)
      let margin = max(16, min(36, box.size.width * 0.025))
      let room = max(1, box.size.width - margin * 2)
      let wide = room >= RideInstrumentBar.width(cells:7) * scale
      let need = RideInstrumentBar.width(cells:wide ? 7 : 5)
      let unit = max(0.45, min(scale, room / need, box.size.height / 360))
      let pulseWidth = min(560 * unit, room)
      let roomy = box.size.width >= 1150
      VStack(spacing:14 * unit) {
        if roomy {
          ZStack(alignment:.top) {
            RideHeader(values:values, unit:unit, side:max(140, (room - pulseWidth) / 2 - 20))
            PulseStack(deck:deck, unit:unit, width:pulseWidth, announce:announce)
          }
        } else {
          RideHeader(values:values, unit:unit, side:room)
          PulseStack(deck:deck, unit:unit, width:pulseWidth, announce:announce)
        }
        Spacer(minLength:0)
        RideInstrumentBar(values:values, unit:unit, wide:wide)
      }
      .padding(margin)
      .frame(width:box.size.width, height:box.size.height)
    }
    .foregroundStyle(.white)
    .onAppear { deck.observe(values) }
    .onChange(of:values) { _, fresh in deck.observe(fresh) }
  }
}

private struct RideHeader: View {
  let values: [String: String]
  let unit: CGFloat
  let side: CGFloat
  var body: some View {
    let road = values["road"].flatMap { $0.isEmpty ? nil : $0 } ?? "Astra"
    HStack(alignment:.center, spacing:12 * unit) {
      SymbolWell(symbol:"location.fill", color:HUDPalette.mint, size:40 * unit)
      VStack(alignment:.leading, spacing:3 * unit) {
        Text(road).font(.system(size:20 * unit, weight:.bold))
          .lineLimit(1).truncationMode(.tail)
        if let next = values["next"], !next.isEmpty {
          Text(next).font(.system(size:14 * unit, weight:.medium))
            .foregroundStyle(HUDPalette.dim).lineLimit(1).truncationMode(.tail)
        }
      }
      .frame(maxWidth:side, alignment:.leading)
      .accessibilityElement(children:.combine)
      Spacer(minLength:12 * unit)
      if let grade = values["Grade"], RideReading.parse(grade) != nil {
        GradeChip(text:grade, unit:unit)
      }
    }
  }
}

private struct GradeChip: View {
  let text: String
  let unit: CGFloat
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  var body: some View {
    let grade = RideReading.parse(text) ?? 0
    let tint: Color = grade >= 4 ? HUDPalette.amber : grade <= -3 ? HUDPalette.sky : Color.white
    HStack(spacing:6 * unit) {
      Image(systemName:grade < 0 ? "arrowtriangle.down.fill" : "arrowtriangle.up.fill")
        .font(.system(size:10 * unit, weight:.bold))
      Text(text).font(.system(size:13 * unit, weight:.bold)).monospacedDigit()
        .contentTransition(.numericText(value:grade))
        .animation(Motion.or(reduceMotion, Motion.snappy), value:text)
    }
    .foregroundStyle(tint)
    .padding(.horizontal, 14 * unit).padding(.vertical, 7 * unit)
    .astraCapsule()
    .accessibilityElement(children:.ignore)
    .accessibilityLabel("Grade").accessibilityValue(text)
  }
}

struct RideInstrumentBar: View {
  let values: [String: String]
  let unit: CGFloat
  let wide: Bool

  /// Unscaled width of a bar with this many cells: 168 pt cells, a 240 pt power cell, 10 pt ends.
  static func width(cells: Int) -> CGFloat { CGFloat(cells - 1) * 168 + 240 + 20 }

  var body: some View {
    let power = RideReading(values["Power"], unit:"W")
    let cadence = RideReading(values["Cadence"], unit:"rpm")
    let time = RideReading(values["Time"])
    let distance = RideReading(values["Distance"])
    let climb = RideReading(values["Climb"])
    // A laptop-size window drops the end cells; their totals ride under Time instead.
    let totals = [distance, climb].filter { $0.value != nil }.map(\.raw).joined(separator:" · ")
    let spokenTime = wide || totals.isEmpty ? time.raw
      : time.raw + ", distance " + distance.raw + ", climbed " + climb.raw
    let simulated = power.notes.contains { $0.lowercased().hasPrefix("sim") }
    HStack(alignment:.top, spacing:0) {
      if wide {
        InstrumentCell(name:"Distance", label:"Distance", reading:distance, unit:unit, divided:false)
      }
      InstrumentCell(name:"Speed", label:"Speed", reading:RideReading(values["Speed"]), unit:unit, divided:wide)
      InstrumentCell(name:"Cadence", label:"Cadence", reading:cadence, unit:unit,
        meter:true)
      InstrumentCell(name:"Power", label:"Power", reading:power, unit:unit, main:true,
        note:simulated ? "Simulated" : nil, noteTint:HUDPalette.amber)
      InstrumentCell(name:"Heart rate", label:"Heart", reading:RideReading(values["Heart rate"], unit:"bpm"), unit:unit)
      InstrumentCell(name:"Time", label:"Time", reading:time, unit:unit,
        note:wide || totals.isEmpty ? nil : totals, spoken:spokenTime)
      if wide {
        InstrumentCell(name:"Climb", label:"Climbed", reading:climb, unit:unit)
      }
    }
    .fixedSize(horizontal:false, vertical:true)
    .padding(.horizontal, 10 * unit)
    .background(alignment:.bottom) {
      if let heights = RouteProfile.decode(values["profile"]) {
        ProfileRibbon(heights:heights, unit:unit)
          .frame(height:34 * unit)
          .accessibilityElement()
          .accessibilityLabel("Elevation ahead, next 800 metres")
      }
    }
    .clipShape(RoundedRectangle(cornerRadius:34 * unit, style:.continuous))
    .astraGlass(34 * unit)
  }
}

private struct InstrumentCell: View {
  let name: String
  let label: String
  let reading: RideReading
  let unit: CGFloat
  var main = false
  var divided = true
  var note: String? = nil
  var noteTint: Color? = nil
  var meter = false
  var spoken: String? = nil
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    VStack(spacing:0) {
      Text(label.uppercased())
        .font(.system(size:10.5 * unit, weight:.semibold))
        .tracking(1.5 * unit)
        .foregroundStyle(HUDPalette.dim)
        .lineLimit(1)
      HStack(alignment:.firstTextBaseline, spacing:3 * unit) {
        Text(reading.number)
          .font(.system(size:(main ? 66 : 42) * unit, weight:.bold, design:.rounded))
          .monospacedDigit()
          // Digits roll like a watch, up as the value rises and down as it
          // falls; with Reduce Motion they change in place.
          .contentTransition(.numericText(value:reading.value ?? 0))
          .animation(Motion.or(reduceMotion, Motion.snappy), value:reading.number)
        if !reading.unit.isEmpty {
          Text(reading.unit)
            .font(.system(size:(main ? 16 : 12.5) * unit, weight:.semibold))
            .foregroundStyle(HUDPalette.dim)
        }
      }
      .lineLimit(1).minimumScaleFactor(0.5)
      .padding(.top, (main ? 2 : 4) * unit)
      if meter {
        CadenceMeter(rpm:reading.value, unit:unit).padding(.top, 9 * unit)
      }
      if let note {
        Text(note)
          .font(.system(size:11.5 * unit, weight:.semibold))
          .foregroundStyle(noteTint ?? HUDPalette.dim)
          .lineLimit(1).minimumScaleFactor(0.7)
          .padding(.top, 7 * unit)
      }
    }
    .padding(.top, (main ? 12 : 16) * unit)
    .padding(.bottom, 30 * unit)
    .padding(.horizontal, 14 * unit)
    .frame(width:(main ? 240 : 168) * unit)
    .frame(maxHeight:.infinity, alignment:.top)
    .overlay(alignment:.leading) {
      // Soft fading dividers, never a hard border.
      if divided {
        LinearGradient(colors:[.clear, Color.white.opacity(0.16), .clear], startPoint:.top, endPoint:.bottom)
          .frame(width:1)
          .padding(.vertical, 22 * unit)
          .accessibilityHidden(true)
      }
    }
    .accessibilityElement(children:.ignore)
    .accessibilityLabel(name)
    .accessibilityValue(spoken ?? reading.raw)
  }
}

/// A thin track with the mint 80–95 rpm band and a white marker.
private struct CadenceMeter: View {
  let rpm: Double?
  let unit: CGFloat
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  var body: some View {
    let width = 92 * unit
    let low = 40.0, high = 120.0
    ZStack(alignment:.leading) {
      Capsule().fill(Color.white.opacity(0.14))
      Capsule().fill(HUDPalette.mint)
        .frame(width:width * CGFloat((95 - 80) / (high - low)))
        .offset(x:width * CGFloat((80 - low) / (high - low)))
      if let rpm {
        RoundedRectangle(cornerRadius:1.5).fill(Color.white)
          .frame(width:3, height:12 * unit)
          .offset(x:width * CGFloat(min(max((rpm - low) / (high - low), 0), 1)) - 1.5)
          // The marker glides between readings rather than jumping.
          .animation(Motion.or(reduceMotion, Motion.smooth), value:rpm)
      }
    }
    .frame(width:width, height:4 * unit)
    .accessibilityHidden(true)
  }
}

/// The 800 m ahead, drawn faintly along the bar's base. The rider is at the
/// left end: mint where you are, fading out ahead, with a white marker.
private struct ProfileRibbon: View {
  let heights: [Float]
  let unit: CGFloat
  var body: some View {
    Canvas { context, size in
      guard heights.count > 1 else { return }
      let inset = 34 * unit
      let span = max(1, size.width - inset * 2)
      let last = CGFloat(heights.count - 1)
      func point(_ i: Int) -> CGPoint {
        CGPoint(x:inset + span * CGFloat(i) / last, y:size.height * (0.92 - 0.62 * CGFloat(heights[i])))
      }
      var line = Path()
      line.move(to:point(0))
      for i in 1..<heights.count { line.addLine(to:point(i)) }
      var area = line
      area.addLine(to:CGPoint(x:inset + span, y:size.height))
      area.addLine(to:CGPoint(x:inset, y:size.height))
      area.closeSubpath()
      context.fill(area, with:.linearGradient(
        Gradient(colors:[HUDPalette.mint.opacity(0.16), HUDPalette.mint.opacity(0)]),
        startPoint:CGPoint(x:0, y:0), endPoint:CGPoint(x:0, y:size.height)))
      context.stroke(line, with:.linearGradient(
        Gradient(colors:[HUDPalette.mint, HUDPalette.mint.opacity(0.35), Color.white.opacity(0.12)]),
        startPoint:CGPoint(x:inset, y:0), endPoint:CGPoint(x:inset + span, y:0)), lineWidth:1.6)
      let here = point(0)
      let marker = CGRect(x:here.x - 1, y:here.y - 9 * unit, width:2, height:size.height - here.y + 9 * unit)
      context.fill(Path(roundedRect:marker, cornerRadius:1), with:.color(Color.white.opacity(0.9)))
    }
    .allowsHitTesting(false)
  }
}

// MARK: Pulses

struct RidePulse: Identifiable, Equatable {
  enum Tone: Equatable {
    case amber, mint, sky, rose
    var color: Color {
      switch self {
      case .amber: return HUDPalette.amber
      case .mint: return HUDPalette.mint
      case .sky: return HUDPalette.sky
      case .rose: return HUDPalette.rose
      }
    }
  }
  let id = UUID()
  let born = Date()
  let key: String
  let tone: Tone
  let symbol: String
  let title: String
  let detail: String
  var life: TimeInterval = 5.5
}

/// Derives a few insights from changes in the readings. Deduped by key with a
/// cool-down, at most two on screen, only the front one counts down.
@MainActor final class PulseDeck: ObservableObject {
  @Published private(set) var live: [RidePulse] = []
  private var waiting: [RidePulse] = []
  private var last: [String: String] = [:]
  private var shown: [String: Date] = [:]
  private var clock: Task<Void, Never>?
  private var front: UUID?
  private var settledRoad = ""
  private var candidateRoad = ""
  private var candidateCount = 0
  static let cooldown: TimeInterval = 45

  func observe(_ values: [String: String]) {
    defer { last = values }
    guard !values.isEmpty else { return clear() }
    let road = Self.place(values["road"])
    guard !last.isEmpty else {
      settledRoad = road
      return
    }
    for pulse in insights(from:last, to:values, road:road) { post(pulse) }
  }

  func dismiss(_ id: UUID) {
    guard live.contains(where: { $0.id == id }) else { return }
    live.removeAll { $0.id == id }
    if front == id {
      front = nil
      clock?.cancel()
      clock = nil
    }
    arm()
    if live.count < 2, !waiting.isEmpty {
      Task { @MainActor [weak self] in
        try? await Task.sleep(nanoseconds:260_000_000)
        self?.admit()
      }
    }
  }

  private func clear() {
    clock?.cancel()
    clock = nil
    front = nil
    waiting = []
    if !live.isEmpty { live = [] }
    settledRoad = ""
    candidateRoad = ""
    candidateCount = 0
  }

  private func post(_ pulse: RidePulse) {
    let now = Date()
    shown = shown.filter { now.timeIntervalSince($0.value) < Self.cooldown }
    guard shown[pulse.key] == nil,
      !live.contains(where: { $0.key == pulse.key }),
      !waiting.contains(where: { $0.key == pulse.key }) else { return }
    shown[pulse.key] = now
    if live.count < 2 {
      live.append(pulse)
      arm()
    } else {
      waiting.append(pulse)
      if waiting.count > 3 { waiting.removeFirst() }
    }
  }

  private func admit() {
    let now = Date()
    waiting.removeAll { now.timeIntervalSince($0.born) > 10 }
    while live.count < 2, !waiting.isEmpty { live.append(waiting.removeFirst()) }
    arm()
  }

  private func arm() {
    guard let first = live.first, front != first.id else { return }
    front = first.id
    clock?.cancel()
    let id = first.id
    let nanoseconds = UInt64(first.life * 1_000_000_000)
    clock = Task { @MainActor [weak self] in
      try? await Task.sleep(nanoseconds:nanoseconds)
      guard !Task.isCancelled else { return }
      self?.dismiss(id)
    }
  }

  private func insights(from old: [String: String], to new: [String: String], road: String) -> [RidePulse] {
    var found: [RidePulse] = []
    let next = new["next"] ?? "", before = old["next"] ?? ""
    if let grade = RideReading.parse(new["Grade"]), let previous = RideReading.parse(old["Grade"]) {
      if previous < 4, grade >= 4 {
        found.append(RidePulse(key:"grade.up", tone:.amber, symbol:"arrow.up.right",
          title:"Grade rising to " + Self.percent(grade),
          detail:Self.mentionsClimb(next) ? next : "Shift early and keep your cadence up"))
      } else if previous > -3, grade <= -3 {
        found.append(RidePulse(key:"grade.down", tone:.sky, symbol:"arrow.down.right",
          title:"Descending at " + Self.percent(grade), detail:"Ease off and look well ahead"))
      }
    }
    if next.hasPrefix("Brake · "), !before.hasPrefix("Brake · ") {
      found.append(RidePulse(key:"brake", tone:.rose, symbol:"exclamationmark.triangle.fill",
        title:"Brake for the bend", detail:String(next.dropFirst("Brake · ".count)), life:4.5))
    } else if next.hasPrefix("Next · "), next != before {
      found.append(RidePulse(key:"fork." + next, tone:.sky, symbol:"arrow.triangle.branch",
        title:next, detail:road.isEmpty ? "Junction ahead" : "From " + road))
    } else if Self.mentionsClimb(next), !Self.mentionsClimb(before) {
      found.append(RidePulse(key:"climb." + road, tone:.amber, symbol:"mountain.2.fill",
        title:next.lowercased().contains("climb") ? next : "Climb · " + next,
        detail:road.isEmpty ? "Climb ahead" : road))
    }
    // A new road only counts once it has held for three readings, so labels
    // that flicker in for a moment never announce themselves.
    if road.isEmpty || road == settledRoad {
      candidateRoad = ""
      candidateCount = 0
    } else if road == candidateRoad {
      candidateCount += 1
      if candidateCount >= 3 {
        if !settledRoad.isEmpty {
          found.append(RidePulse(key:"road." + road, tone:.sky, symbol:"signpost.right.fill",
            title:road, detail:next.isEmpty ? "New road" : next))
        }
        settledRoad = road
        candidateRoad = ""
        candidateCount = 0
      }
    } else {
      candidateRoad = road
      candidateCount = 1
    }
    let time = new["Time"].flatMap { $0.isEmpty ? nil : "In " + $0 }
    let distance = RideReading(new["Distance"])
    if let now = distance.value, let then = RideReading(old["Distance"]).value {
      let mark = (now / 5).rounded(.down)
      if mark >= 1, mark > (then / 5).rounded(.down) {
        found.append(RidePulse(key:"distance." + String(Int(mark)), tone:.mint, symbol:"flag.checkered",
          title:String(Int(mark * 5)) + " " + distance.unit + " ridden", detail:time ?? "Keep it rolling"))
      }
    }
    let climb = RideReading(new["Climb"])
    if let now = climb.value, let then = RideReading(old["Climb"]).value {
      let step: Double = climb.unit == "m" ? 100 : 300
      let mark = (now / step).rounded(.down)
      if mark >= 1, mark > (then / step).rounded(.down) {
        found.append(RidePulse(key:"climb.total." + String(Int(mark)), tone:.mint, symbol:"mountain.2.fill",
          title:String(Int(mark * step)) + " " + climb.unit + " climbed", detail:time ?? "Steady climbing"))
      }
    }
    return found
  }

  /// The road's name without the parts that tick (distances, bend counts).
  static func place(_ road: String?) -> String {
    (road ?? "").components(separatedBy:" · ")
      .filter { part in !part.isEmpty && !part.contains(where: { $0.isNumber }) }
      .joined(separator:" · ")
  }
  static func mentionsClimb(_ text: String) -> Bool {
    let lower = text.lowercased()
    return lower.contains("summit") || lower.contains("climb") || lower.contains("pb pace")
  }
  static func percent(_ grade: Double) -> String {
    String(format:"%.1f%%", grade)
  }
}

private struct PulseStack: View {
  @ObservedObject var deck: PulseDeck
  let unit: CGFloat
  let width: CGFloat
  let announce: Bool
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  private var motion: AnyTransition {
    if reduceMotion { return AnyTransition.opacity }
    return AnyTransition.asymmetric(
      insertion:.modifier(active:PulseMotion(y:-34 * unit, scale:0.9, blur:10, opacity:0), identity:PulseMotion.rest),
      removal:.modifier(active:PulseMotion(y:-22 * unit, scale:0.93, blur:8, opacity:0), identity:PulseMotion.rest))
  }

  var body: some View {
    VStack(spacing:12 * unit) {
      ForEach(Array(deck.live.enumerated()), id:\.element.id) { index, pulse in
        PulseCard(pulse:pulse, unit:unit, front:index == 0, announce:announce)
          .frame(width:width)
          .scaleEffect(index == 0 ? 1 : 0.94, anchor:.top)
          .opacity(index == 0 ? 1 : 0.72)
          .zIndex(Double(2 - index))
          .transition(motion)
          .onTapGesture { deck.dismiss(pulse.id) }
          .accessibilityAction(named:"Dismiss") { deck.dismiss(pulse.id) }
      }
    }
    .animation(Motion.fade(reduceMotion, Motion.bouncy), value:deck.live.map(\.id))
  }
}

private struct PulseMotion: ViewModifier {
  let y: CGFloat
  let scale: CGFloat
  let blur: CGFloat
  let opacity: Double
  static let rest = PulseMotion(y:0, scale:1, blur:0, opacity:1)
  func body(content: Content) -> some View {
    content.scaleEffect(scale, anchor:.top).blur(radius:blur).offset(y:y).opacity(opacity)
  }
}

private struct PulseCard: View {
  let pulse: RidePulse
  let unit: CGFloat
  let front: Bool
  let announce: Bool
  @State private var drained = false

  var body: some View {
    let tint = pulse.tone.color
    let plate = RoundedRectangle(cornerRadius:22 * unit, style:.continuous)
    HStack(spacing:14 * unit) {
      Image(systemName:pulse.symbol)
        .font(.system(size:20 * unit, weight:.semibold))
        .foregroundStyle(tint)
        .frame(width:46 * unit, height:46 * unit)
        .background(tint.opacity(0.2), in:RoundedRectangle(cornerRadius:15 * unit, style:.continuous))
        .accessibilityHidden(true)
      VStack(alignment:.leading, spacing:3 * unit) {
        Text(pulse.title).font(.system(size:16 * unit, weight:.bold)).lineLimit(1)
        Text(pulse.detail).font(.system(size:13.5 * unit, weight:.medium))
          .foregroundStyle(HUDPalette.detail).lineLimit(1)
      }
      Spacer(minLength:0)
    }
    .padding(.leading, 12 * unit).padding(.trailing, 20 * unit).padding(.vertical, 12 * unit)
    .overlay(alignment:.bottomLeading) {
      // The countdown drains along the base; only the front card ticks.
      Capsule().fill(tint)
        .frame(height:3)
        .scaleEffect(x:drained ? 0.001 : 1, y:1, anchor:.leading)
        .accessibilityHidden(true)
    }
    .clipShape(plate)
    .astraGlass(22 * unit)
    .accessibilityElement(children:.combine)
    .onAppear {
      if announce { AccessibilityNotification.Announcement(pulse.title + ". " + pulse.detail).post() }
      if front { drain() }
    }
    .onChange(of:front) { _, isFront in
      if isFront { drain() }
    }
  }

  private func drain() {
    withAnimation(.linear(duration:pulse.life)) { drained = true }
  }
}

/// The Metal 3D window's overlay reads the same readings through this feed.
@MainActor final class HUDFeed: ObservableObject {
  @Published var values: [String: String] = [:]
  @Published var zoom: Double = {
    let level = UserDefaults.standard.double(forKey:"AstraHUDScale")
    return (0.8...1.35).contains(level) ? level : 1
  }()
}

struct MetalRideHUD: View {
  @ObservedObject var feed: HUDFeed
  var body: some View {
    if !feed.values.isEmpty {
      RideHUD(values:feed.values, zoom:feed.zoom)
        .environment(\.colorScheme, .dark)
    }
  }
}
