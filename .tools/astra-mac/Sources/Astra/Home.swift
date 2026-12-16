import SwiftUI
import WebKit

struct RideWindow: NSViewRepresentable {
  let host: Host
  func makeNSView(context: Context) -> NSView {
    DispatchQueue.main.async { host.view.window?.setFrameAutosaveName("AstraRideWindow") }
    return host.view
  }
  func updateNSView(_ view: NSView, context: Context) {}
}

private struct AccountSheet: NSViewRepresentable {
  let browser: WKWebView
  func makeNSView(context: Context) -> WKWebView { browser }
  func updateNSView(_ view: WKWebView, context: Context) {}
}

// Paint once into a CPU bitmap. The home screen must start on a Mac without
// a usable Metal device, even when the ride renderer falls back to the map.
private struct Skyline: View {
  private static let background: NSImage = {
    let size = CGSize(width: 2400, height: 1500)
    let space = CGColorSpaceCreateDeviceRGB()
    guard let ctx = CGContext(data:nil,width:Int(size.width),height:Int(size.height),bitsPerComponent:8,
      bytesPerRow:0,space:space,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)
    else { return NSImage(size:size) }
    let w = size.width, h = size.height
    ctx.translateBy(x:0,y:h)
    ctx.scaleBy(x:1,y:-1)
    func paint() {
      func point(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x:w*x,y:h*y) }
      func color(_ red:CGFloat, _ green:CGFloat, _ blue:CGFloat, _ alpha:CGFloat = 1) -> CGColor {
        CGColor(red:red,green:green,blue:blue,alpha:alpha)
      }
      func gradient(_ colors:[CGColor]) -> CGGradient {
        CGGradient(colorsSpace:space, colors:colors as CFArray,locations:nil)!
      }
      func ridge(_ points: [CGPoint], _ ink: CGColor) {
        ctx.setFillColor(ink)
        ctx.addLines(between:points)
        ctx.closePath()
        ctx.fillPath()
      }
      let glow = point(0.71,0.34)
      ctx.drawRadialGradient(gradient([color(1,0.74,0.5),color(0.32,0.63,0.72),color(0.04,0.21,0.31)]),
        startCenter:glow,startRadius:0,endCenter:glow,endRadius:w*0.62,options:.drawsAfterEndLocation)
      ctx.setFillColor(color(1,0.91,0.73))
      ctx.fillEllipse(in:CGRect(x:glow.x-h*0.076,y:glow.y-h*0.076,width:h*0.152,height:h*0.152))
      ridge([point(0,0.2),point(0.19,0.44),point(0.34,0.28),point(0.53,0.5),
        point(0.65,0.37),point(0.71,0.44),point(0.89,0.18),point(1,0.33),point(1,1),point(0,1)],
        color(0.43,0.57,0.63))
      ridge([point(0.71,0.44),point(0.89,0.18),point(1,0.33),point(0.89,0.25),point(0.85,0.32),
        point(0.85,0.27),point(0.78,0.38),point(0.8,0.34)],color(1,1,1,0.7))
      ridge([point(0.21,0.42),point(0.34,0.28),point(0.45,0.41),point(0.34,0.33),
        point(0.32,0.4),point(0.31,0.35)],color(1,1,1,0.68))
      ridge([point(0,0.38),point(0.23,0.54),point(0.36,0.45),point(0.62,0.64),
        point(0.88,0.37),point(1,0.47),point(1,1),point(0,1)],color(0.12,0.34,0.43))
      ridge([point(0,0.32),point(0.22,0.59),point(0.45,0.68),point(0.66,0.75),
        point(1,0.5),point(1,1),point(0,1)],color(0.05,0.23,0.28))
      ridge([point(0,0.82),point(0.38,0.73),point(0.64,0.78),point(1,0.61),point(1,1),point(0,1)],
        color(0.016,0.10,0.15))
      ctx.move(to:point(0.38,1))
      ctx.addCurve(to:point(0.66,0.77),control1:point(0.48,0.85),control2:point(0.81,0.87))
      ctx.addCurve(to:point(0.59,1),control1:point(0.84,0.85),control2:point(0.63,0.9))
      ctx.setFillColor(color(1,1,1,0.13))
      ctx.fillPath()
      ctx.drawLinearGradient(gradient([color(0,0,0,0.63),color(0,0,0,0.05)]),
        start:.zero,end:point(1,0),options:[])
      ctx.drawLinearGradient(gradient([color(0,0,0,0.23),color(0,0,0,0),color(0,0,0,0.2)]),
        start:.zero,end:point(0,1),options:[])
    }
    paint()
    guard let bitmap = ctx.makeImage() else { return NSImage(size:size) }
    return NSImage(cgImage:bitmap,size:size)
  }()
  var body: some View {
    Image(nsImage:Self.background).resizable().accessibilityHidden(true)
  }
}

struct AstraWindow: View {
  @ObservedObject var host: Host
  private let mint = Color(red:0.57,green:1,blue:0.83)
  private func devices(online: Bool) -> some View {
    VStack(alignment: .leading,spacing: 13) {
      HStack {
        Text("Devices").font(.title2.bold())
        Spacer()
        Label("Mac Bluetooth", systemImage:"antenna.radiowaves.left.and.right")
          .font(.caption.weight(.medium)).foregroundStyle(mint)
      }
      ForEach(SensorRole.allCases, id:\.rawValue) { role in
        let link = host.paired[role]
        HStack(spacing:12) {
          Image(systemName:role.symbol).font(.title2).foregroundStyle(mint).frame(width:24)
          VStack(alignment:.leading,spacing:3) {
            Text(role.label).font(.headline)
            if let link { Text(link.name).font(.caption).lineLimit(1).foregroundStyle(.secondary) }
          }
          Spacer()
          if host.pairing == role { ProgressView().controlSize(.small) }
          else {
            Button(link == nil ? "Pair" : "Disconnect") { host.pair(role) }
              .disabled(!host.ready).accessibilityLabel((link == nil ? "Pair " : "Disconnect ") + role.label)
          }
        }.frame(minHeight:36)
        Divider()
      }
      if online {
        Toggle(isOn:$host.companion) {
          Label("Phone Companion",systemImage:"iphone")
            .font(.headline).help("Share live directions and readings with Fitness on your phone.")
        }.toggleStyle(.switch).tint(.mint)
        if host.companion {
          Text("Fitness → Settings → Astra → Open Companion").font(.caption).foregroundStyle(mint)
        }
      } else {
        Toggle("Sync rides when I sign back in",isOn:$host.autoSync)
      }
    }
    .padding(24).frame(width:354)
    .background(Color(red:0.02,green:0.09,blue:0.14).opacity(0.92),in:RoundedRectangle(cornerRadius:25))
    .overlay(RoundedRectangle(cornerRadius:25).stroke(.white.opacity(0.19)))
  }
  func welcome(rider: String?, online: Bool) -> some View {
    VStack(alignment:.leading,spacing:0) {
      HStack(spacing:12) {
        Image(nsImage:NSApplication.shared.applicationIconImage).resizable().frame(width:44,height:44)
        Text("ASTRA").font(.system(size:16,weight:.heavy)).tracking(5)
        Spacer()
        if let name = rider {
          Label(name,systemImage:"person.crop.circle").font(.headline).lineLimit(1)
          if !online { Text("Offline").foregroundStyle(mint) }
          Button("Sign out") { host.signOut() }.disabled(!host.ready)
        }
      }
      Spacer(minLength:12)
      HStack(spacing:26) {
        VStack(alignment:.leading,spacing:20) {
          Text("Ride Astra").font(.system(size:74,weight:.bold,design:.rounded)).tracking(-3)
            .lineLimit(1).minimumScaleFactor(0.62)
          if !host.engineReady {
            ProgressView("Opening ride engine…")
          } else if rider == nil {
            Button("Sign in with InFlite") { host.signIn() }
              .buttonStyle(.borderedProminent).controlSize(.extraLarge).tint(mint).foregroundStyle(.black)
              .keyboardShortcut(.defaultAction).disabled(!host.ready)
            if host.available { Button("Ride offline") { host.rideOffline() }.disabled(!host.ready) }
          } else {
            HStack(spacing:10) {
              Button { host.launch() } label: { Label("Ride",systemImage:"bicycle") }
                .buttonStyle(.borderedProminent).tint(mint).foregroundStyle(.black)
                .keyboardShortcut(.defaultAction)
              if online {
                Button { host.launch(watch:true) } label: { Label("Astra TV",systemImage:"play.rectangle") }
              } else { Button("Sign in") { host.signIn() } }
            }.controlSize(.extraLarge).disabled(!host.ready)
          }
          if !host.status.isEmpty { Text(host.status).font(.headline).fixedSize(horizontal:false,vertical:true) }
          if rider != nil && !host.pending.isEmpty {
            Text(host.pending).font(.callout)
            if host.canExport { Button("Export pending FIT") { host.exportPending() } }
          }
        }.frame(maxWidth:.infinity,alignment:.leading)
        if rider != nil { devices(online:online) }
      }
      Spacer(minLength:12)
      HStack {
        Text("ASTRA   /   " + host.version + "   BETA").font(.caption.weight(.semibold)).tracking(2).foregroundStyle(mint)
        Spacer()
        Toggle("Download world updates in background", isOn: $host.automaticWorld)
          .help("Verified updates load next time you open Astra.")
        Button(host.updateLabel) { host.updates() }.disabled(!host.ready || host.fetching)
      }
    }.padding(.horizontal,50).padding(.vertical,32)
      .background(Skyline()).preferredColorScheme(.dark)
  }
  var body: some View {
    ZStack {
      RideWindow(host:host).opacity(host.riding ? 1 : 0)
        .allowsHitTesting(host.riding).accessibilityHidden(!host.riding)
      if !host.riding { welcome(rider:host.rider, online:host.online) }
    }.sheet(isPresented:$host.showingLogin) {
      VStack(spacing:0) {
        HStack {
          Text("Sign in to Astra").font(.headline)
          Spacer()
          Button("Cancel") { host.cancelSignIn() }.keyboardShortcut(.cancelAction)
        }.padding(14)
        Divider()
        AccountSheet(browser:host.login)
      }.frame(minWidth:440,idealWidth:500,minHeight:460,idealHeight:615)
        .interactiveDismissDisabled()
    }
  }
}
