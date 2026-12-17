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
      center.addObserver(self, selector: #selector(refresh), name: name, object: nil)
    }
    center.addObserver(self, selector: #selector(exited(_:)), name: NSWindow.didExitFullScreenNotification, object: nil)
    center.addObserver(self, selector: #selector(closing(_:)), name: NSWindow.willCloseNotification, object: nil)
  }
  @objc func refresh() {
    screens = NSScreen.screens
    let attached = Set(screens.compactMap(number))
    if let screen = metal.screen, !screens.contains(screen) { metal.close() }
    else { metal.refreshDemand() }
    for id in Array(dashboards.keys) where !attached.contains(id) {
      dashboards.removeValue(forKey: id)?.close()
    }
    if let screen = game?.window?.screen { changed?(describe(screen)) }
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
    guard let screen = requested, screens.contains(screen) else { return }
    window.setFrame(screen.visibleFrame, display: true)
    window.saveFrame(usingName: "AstraRideWindow")
    DispatchQueue.main.async { window.toggleFullScreen(nil) }
  }
  @objc private func closing(_ note: Notification) {
    guard let window = note.object as? NSWindow else { return }
    if window === game?.window {
      stop()
      closeData()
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
    expiry = Timer.scheduledTimer(withTimeInterval: 8, repeats: false) { [weak self] _ in
      Task { @MainActor in self?.stop() }
    }
  }
  func stop() {
    expiry?.invalidate()
    metal.stop()
    if !values.isEmpty { values = [:] }
    if let token = awake { ProcessInfo.processInfo.endActivity(token); awake = nil }
  }
}

struct RideData: View {
  @ObservedObject var displays: RideDisplays
  private let metrics = ["Power","Speed","Grade","Heart rate","Cadence","Time","Distance","Climb"]
  private let symbols = ["bolt.fill","speedometer","angle","heart.fill","gauge.with.dots.needle.67percent",
    "timer","road.lanes","mountain.2.fill"]
  private let colors:[Color] = [.orange,.cyan,.mint,.pink,.purple,.yellow,.cyan,.mint]

  private func reading(_ index:Int,size:CGFloat) -> some View {
    let metric = metrics[index]
    let value = displays.values[metric] ?? "—"
    return HStack(spacing:size*0.47) {
      SymbolWell(symbol:symbols[index],color:colors[index],size:size*1.7)
      VStack(alignment:.leading,spacing:1) {
        Text(metric).font(.system(size:max(11,size*0.55),weight:.medium))
          .lineLimit(1)
        Text(value).font(.system(size:size*1.23,weight:.bold,design:.rounded))
          .monospacedDigit().lineLimit(1).minimumScaleFactor(0.55)
      }
    }
    .padding(.vertical,size*0.32).padding(.horizontal,size*0.62)
    .frame(maxWidth:.infinity,alignment:.leading)
    .astraGlass(size*1.03)
    .accessibilityElement(children:.ignore)
    .accessibilityLabel(metric).accessibilityValue(value)
  }

  var body: some View {
    GeometryReader { box in
      let size = min(box.size.width/28,box.size.height/20)
      if displays.values.isEmpty {
        VStack(spacing:12) {
          SymbolWell(symbol:"bicycle",color:.mint,size:size*2.5)
          Text("Waiting for ride").font(.system(size:size*1.13,weight:.bold,design:.rounded))
        }.padding(size*1.12).astraGlass(size*1.2)
          .frame(maxWidth:.infinity,maxHeight:.infinity)
      } else {
        VStack(alignment:.leading,spacing:size*0.37) {
          Label(displays.values["road"] ?? "Astra",systemImage:"location.fill")
            .font(.system(size:max(12,size*0.64),weight:.semibold))
            .lineLimit(1).truncationMode(.tail)
          if let next = displays.values["next"], !next.isEmpty {
            Text(next).font(.system(size:size,weight:.bold,design:.rounded)).lineLimit(1).minimumScaleFactor(0.55)
          }
          if let heights = RouteProfile.decode(displays.values["profile"]) {
            RouteProfile(heights:heights)
              .frame(height:size*2.1).clipShape(RoundedRectangle(cornerRadius:size*0.56))
              .accessibilityLabel("Elevation ahead, next 800 metres")
          }
          let column = GridItem(.flexible(),spacing:size*0.38)
          LazyVGrid(columns:[column,column],spacing:size*0.33) {
            ForEach(metrics.indices,id:\.self) { index in reading(index,size:size) }
          }
        }.padding(size*0.72).frame(maxWidth:.infinity,maxHeight:.infinity,alignment:.center)
      }
    }
    .foregroundStyle(.white)
    .background { Skyline().overlay(Color(red:0.01,green:0.06,blue:0.14).opacity(displays.values.isEmpty ? 0.25 : 0.76)) }
    .preferredColorScheme(.dark)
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
    Menu("Interface size") {
      ForEach([85, 100, 115, 125], id: \.self) { percent in
        Button((Int((displays.zoom * 100).rounded()) == percent ? "✓ " : "") + String(percent) + "%") {
          displays.scale(Double(percent) / 100)
        }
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
