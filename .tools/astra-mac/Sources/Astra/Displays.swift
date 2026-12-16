import AppKit
import SwiftUI
import WebKit

// The dashboard mirrors a few already formatted readings. It never owns
// a second recorder or a second Bluetooth connection.
@MainActor final class RideDisplays: NSObject, ObservableObject {
  @Published var screens = NSScreen.screens
  @Published var values: [String: String] = [:]
  @Published var zoom = UserDefaults.standard.double(forKey: "AstraHUDScale")
  weak var game: WKWebView?
  private var dashboard: NSWindow?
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
    if let window = note.object as? NSWindow, window === game?.window {
      stop()
      dashboard?.close()
    }
  }
  func show(on screen: NSScreen) {
    if dashboard == nil {
      let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 840, height: 530),
        styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false)
      window.title = "Astra · Ride data"
      window.isReleasedWhenClosed = false
      window.contentMinSize = NSSize(width: 540, height: 335)
      window.contentView = NSHostingView(rootView: RideData(displays: self))
      dashboard = window
    }
    if dashboard?.styleMask.contains(.fullScreen) == false {
      let same = screen == game?.window?.screen
      let frame = screen.visibleFrame
      dashboard?.setFrame(same ? frame.insetBy(dx: frame.width * 0.15, dy: frame.height * 0.16) : frame, display: true)
    }
    dashboard?.makeKeyAndOrderFront(nil)
  }
  func feed(_ fields: [String: String]) {
    let next = fields.mapValues { String($0.prefix(90)) }
    if values != next { values = next }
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
    if !values.isEmpty { values = [:] }
    if let token = awake { ProcessInfo.processInfo.endActivity(token); awake = nil }
  }
}

struct RideData: View {
  @ObservedObject var displays: RideDisplays
  private let metrics = ["Power","Speed","Grade","Heart rate","Cadence","Time","Distance","Climb"]
  var body: some View {
    GeometryReader { box in
      let size = min(box.size.width / 28, box.size.height / 17)
      VStack(alignment: .leading, spacing: size * 0.45) {
        Text("ASTRA    /    " + (displays.values["road"] ?? "RIDE DATA"))
          .font(.system(size: size * 0.61, weight: .bold)).foregroundStyle(.mint)
          .lineLimit(1).truncationMode(.tail)
        Text(displays.values["next"] ?? "Waiting for ride")
          .font(.system(size: size, weight: .bold)).lineLimit(1).minimumScaleFactor(0.55)
        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: size * 0.35) {
          ForEach(metrics, id: \.self) { metric in
            VStack(alignment: .leading, spacing: 2) {
              Text(metric).font(.system(size: size * 0.57, weight: .medium)).foregroundStyle(.mint)
              Text(displays.values[metric] ?? "—").font(.system(size: size * 1.29, weight: .bold, design: .rounded))
                .monospacedDigit().lineLimit(1).minimumScaleFactor(0.55)
            }.padding(size * 0.45).frame(maxWidth: .infinity, alignment: .leading)
              .background(.white.opacity(0.065), in: RoundedRectangle(cornerRadius: size * 0.4))
          }
        }
      }.padding(size * 0.8).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
        .foregroundStyle(.white).background(Color(red: 0.023, green: 0.079, blue: 0.132))
    }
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
    Menu("Interface size") {
      ForEach([85, 100, 115, 125], id: \.self) { percent in
        Button((Int((displays.zoom * 100).rounded()) == percent ? "✓ " : "") + String(percent) + "%") {
          displays.scale(Double(percent) / 100)
        }
      }
    }
  }
}
