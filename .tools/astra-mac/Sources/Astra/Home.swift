import Accessibility
import SwiftUI
import WebKit

struct RideWindow: NSViewRepresentable {
  let host: Host
  func makeNSView(context: Context) -> NSView {
    DispatchQueue.main.async { adopt() }
    return host.view
  }
  // Again on later updates, in case the view reached its window late or
  // AppKit rebuilt the title bar's buttons. Adopting is idempotent.
  func updateNSView(_ view: NSView, context: Context) { adopt() }
  private func adopt() {
    let host = self.host
    guard let window = host.view.window else { return }
    // The page has a recorder open from launch until it goes home.
    host.displays.adopt(window) { [weak host] in host?.riding == true }
  }
}

private struct AccountSheet: NSViewRepresentable {
  let browser: WKWebView
  func makeNSView(context: Context) -> WKWebView { browser }
  func updateNSView(_ view: WKWebView, context: Context) {}
}

// Draw once. The login screen remains available without a Metal device.
// Every ridge, reflection and tree is generated locally in the same space.
struct Skyline: View {
  private static let background = landscape()
  private static func landscape() -> NSImage {
    let size = CGSize(width:2400,height:1500)
    let space = CGColorSpaceCreateDeviceRGB()
    guard let c = CGContext(data:nil,width:2400,height:1500,bitsPerComponent:8,
      bytesPerRow:0,space:space,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)
    else { return NSImage(size:size) }
    c.translateBy(x:0,y:size.height)
    c.scaleBy(x:1,y:-1)
    func point(_ x: CGFloat,_ y: CGFloat) -> CGPoint { CGPoint(x:x,y:y) }
    func ink(_ rgb:Int,_ alpha:CGFloat = 1) -> CGColor {
      CGColor(red:CGFloat(rgb >> 16)/255,green:CGFloat(rgb >> 8 & 255)/255,
        blue:CGFloat(rgb & 255)/255,alpha:alpha)
    }
    func gradient(_ colors:[CGColor]) -> CGGradient {
      CGGradient(colorsSpace:space,colors:colors as CFArray,locations:nil)!
    }
    func wash(_ start:CGFloat,_ end:CGFloat,_ colors:[Int]) {
      c.drawLinearGradient(gradient(colors.map { ink($0) }), start:point(0,start),end:point(0,end),
        options:[.drawsBeforeStartLocation,.drawsAfterEndLocation])
    }
    func polygon(_ vertices:[CGPoint],_ color:CGColor) {
      c.setFillColor(color)
      c.addLines(between:vertices)
      c.closePath()
      c.fillPath()
    }
    var seed:UInt64 = 43891
    func random() -> CGFloat {
      seed = seed &* 6364136223846793005 &+ 1
      return CGFloat(seed >> 40) / 16777216
    }
    let sun = point(1370,447)
    wash(0,740,[0x1e4882,0x5898c6,0xceb2d1,0xffb899,0xffdfac])
    c.drawRadialGradient(gradient([ink(0xffffdb),ink(0xffbc79,0.74),ink(0xff8887,0)]),
      startCenter:sun,startRadius:38,endCenter:sun,endRadius:560,options:[])
    c.setFillColor(ink(0xffffe4))
    c.fillEllipse(in:CGRect(x:sun.x-56,y:sun.y-56,width:112,height:112))
    for _ in 0..<38 {
      let x = random()*2400
      let y = 120+random()*300
      let length = 90+random()*520
      polygon([point(x,y),point(x+length*0.52,y-3-random()*11),point(x+length,y-7)],
        ink(0xffedd1,random()*0.15))
    }
    // Fine broken summits, alternating faces and apricot light on the snow.
    func range(_ outline:[CGPoint],_ colors:[Int],_ snow:CGFloat) {
      var ridge:[CGPoint] = []
      for i in 1..<outline.count {
        let a = outline[i-1], b = outline[i]
        let count = max(1,Int((b.x-a.x)/3))
        for j in 0..<count {
          let t = CGFloat(j)/CGFloat(count)
          let x = a.x+(b.x-a.x)*t
          let detail:CGFloat = sin(x/17)*6 + sin(x/6)*3 + random()*6
          ridge.append(point(x,a.y+(b.y-a.y)*t+detail))
        }
      }
      ridge.append(outline.last!)
      c.saveGState()
      c.addLines(between:ridge)
      c.addLine(to:point(2400,1500))
      c.addLine(to:point(0,1500))
      c.closePath()
      c.clip()
      wash(ridge.map(\.y).min()!,900,colors)
      for i in stride(from:0,to:ridge.count-5,by:4) {
        let a = ridge[i], b = ridge[i+4]
        let direction:CGFloat = a.x < sun.x ? 1 : -1
        let lit = (b.y-a.y)*direction > 0
        let foot = point(a.x+direction*(140+random()*180),a.y+190+random()*185)
        let edge = point(b.x+direction*random()*46,b.y+44+random()*96)
        polygon([a,b,edge,foot],lit ? ink(0xffb396,0.19) : ink(0x102d5c,0.16))
        let melt = snow-a.y+random()*65
        if melt>0 {
          let depth = min(235,melt)*(0.25+random()*0.9)
          let ice = point(a.x+direction*depth*0.39,a.y+depth*0.57)
          let tip = point(b.x+direction*depth*0.5,a.y+depth)
          let glint = lit ? ink(0xffead6,0.85) : ink(0xc6d6ff,0.53)
          polygon([a,ridge[i+2],b,ice,tip,point(a.x-3,a.y+depth*0.22)],glint)
        }
      }
      c.restoreGState()
    }
    range([point(0,551),point(460,417),point(705,498),point(926,310),point(1048,432),
      point(1111,407),point(1262,572),point(1460,516),point(1587,422),point(1711,526),
      point(1892,319),point(2400,443)],[0xbc9dbb,0xffb097,0xfbd5bf],408)
    range([point(0,425),point(251,241),point(382,341),point(538,172),point(621,270),
      point(650,243),point(826,444),point(908,414),point(1033,542),point(1096,510),
      point(1305,718),point(1587,550),point(1692,372),point(1774,409),point(1906,278),
      point(1975,305),point(2103,160),point(2228,358),point(2400,294)],
      [0x485782,0x7773a0,0xe49d9a],368)
    range([point(0,270),point(160,453),point(263,438),point(537,651),point(672,612),
      point(1115,775),point(1537,780),point(1770,592),point(1892,577),point(2163,364),
      point(2293,416),point(2400,373)],[0x162f56,0x355174,0x64759b],0)
    c.drawRadialGradient(gradient([ink(0xffc579,0.53),ink(0xf98e72,0)]),
      startCenter:sun,startRadius:32,endCenter:sun,endRadius:550,options:[])
    let shore:CGFloat = 772
    c.saveGState()
    c.clip(to:CGRect(x:0,y:shore,width:2400,height:728))
    wash(shore,1500,[0xeca098,0x557a9e,0x1a6883,0x122953])
    for _ in 0..<2400 {
      let x = random()*2400, y = random()*728
      let glow = abs(x-sun.x) < (45+y*0.65)*random()
      let tone = glow ? ink(0xffdda1,0.48*random()) : ink(0x9de8f1,0.13*random())
      c.setFillColor(tone)
      c.fillEllipse(in:CGRect(x:x,y:shore+y,width:4+random()*92,height:1+y/260))
    }
    c.restoreGState()
    func grove(_ start:CGFloat,_ stop:CGFloat,_ y:CGFloat,_ rise:CGFloat,_ height:CGFloat,_ color:Int) {
      let dark = ink(color)
      let count = Int(abs(stop-start)/3)
      for i in 0..<count {
        let t = CGFloat(i)/CGFloat(count)
        let x = start+(stop-start)*t
        let base:CGFloat = y+rise*t*t+sin(t*19)*14*t
        let h:CGFloat = 5+height*t*(0.3+random()*0.72)
        c.setFillColor(dark)
        c.fill(CGRect(x:x-2,y:base,width:5,height:y+9+44*t-base))
        for j in 0...3 {
          let width = h*(0.064+CGFloat(j)*0.032)
          let bottom = base-h*CGFloat(3-j)*0.19
          polygon([point(x-width,bottom+4),point(x,bottom-h*0.47),point(x+width,bottom+4)],dark)
        }
      }
    }
    grove(1115,0,775,-264,68,0x233c60)
    grove(1510,2400,765,-243,78,0x293b5b)
    grove(893,0,852,-391,137,0x122f50)
    grove(1680,2400,910,-514,173,0x102f49)
    grove(522,0,1020,-277,251,0x0a233c)
    grove(1810,2400,1210,-367,279,0x0a233c)
    c.drawLinearGradient(gradient([ink(0x041634,0.48),ink(0x031830,0),ink(0x091634,0.34),ink(0x030e21,0.75)]),
      start:.zero,end:point(0,1500),options:[])
    guard let image = c.makeImage() else { return NSImage(size:size) }
    return NSImage(cgImage:image,size:size)
  }
  var body: some View {
    Image(nsImage:Self.background).resizable().accessibilityHidden(true)
  }
}

enum RideDestination: String, CaseIterable {
  case ride, explore, race, clubhouse, garage, progress, crossing
  var label: String { self == .crossing ? "Grand Crossing" : rawValue.capitalized }
  var symbol: String {
    switch self {
    case .ride: return "bicycle"
    case .explore: return "globe.europe.africa"
    case .race: return "flag.checkered"
    case .clubhouse: return "person.3.fill"
    case .garage: return "tshirt.fill"
    case .progress: return "chart.xyaxis.line"
    case .crossing: return "mountain.2.fill"
    }
  }
  var detail: String {
    switch self {
    case .ride: return "Route & workout"
    case .explore: return "Earth & GPX"
    case .race: return "Grand Tour"
    case .clubhouse: return "Events & groups"
    case .garage: return "Bike, kit & fit"
    case .progress: return "Passport & records"
    case .crossing: return "Open your next stage"
    }
  }
  func available(online: Bool) -> Bool { online || self != .clubhouse }
}

struct RidePassport {
  struct Crossing {
    let complete, total, percent: Int
    var detail: String {
      if complete == total { return "All \(total) stages complete" }
      return "Stage \(complete + 1) of \(total) · \(percent)% complete"
    }
    init?(_ raw: Any?) {
      guard let fields = raw as? [Int], fields.count == 3, (1...100).contains(fields[1]),
            (0...fields[1]).contains(fields[0]), (0...100).contains(fields[2]),
            (fields[0] == fields[1]) == (fields[2] == 100) else { return nil }
      complete = fields[0]
      total = fields[1]
      percent = fields[2]
    }
  }
  /// This calendar year on this Mac: the six figures of "Your riding year"
  /// in Progress, then the days ridden in each month.
  struct Year {
    let year, rides, distance, ascent, days, minutes, longest: Int
    let months: [Int]
    var hours: String { String(format:"%.1f",Double(minutes)/60) }
    init?(_ raw: Any?) {
      guard let fields = raw as? [Int], fields.count == 19, (2000...9999).contains(fields[0]),
            fields.allSatisfy({ (0..<1_000_000_000).contains($0) }), fields[4] <= 366 else { return nil }
      year = fields[0]
      rides = fields[1]
      distance = fields[2]
      ascent = fields[3]
      days = fields[4]
      minutes = fields[5]
      longest = fields[6]
      months = Array(fields[7...])
    }
  }
  /// Grand Tour: the stages saved so far and the public name of the next one.
  struct Tour {
    let done, total: Int
    let stage, kind: String?
    init?(_ raw: Any?, stage: Any?, kind: Any?) {
      guard let fields = raw as? [Int], fields.count == 2, (1...50).contains(fields[1]),
            (0...fields[1]).contains(fields[0]) else { return nil }
      done = fields[0]
      total = fields[1]
      self.stage = (stage as? String).flatMap { text -> String? in text.isEmpty ? nil : String(text.prefix(48)) }
      self.kind = (kind as? String).flatMap { text -> String? in text.isEmpty ? nil : String(text.prefix(48)) }
    }
  }
  /// This week's community challenge, by its public route name.
  struct Weekly {
    let title: String
    let distance: Int
    let won: Bool
    init?(_ q: [String: Any]) {
      guard let name = q["weekly"] as? String, !name.isEmpty,
            let length = q["weeklyDistance"] as? Int, (0..<1_000_000_000).contains(length) else { return nil }
      title = String(name.prefix(48))
      distance = length
      won = q["weeklyWon"] as? Bool == true
    }
  }
  let crossing: Crossing?
  let year: Year?
  let tour: Tour?
  let weekly: Weekly?
  /// All-time ascent, in metres or feet.
  let gain: Int?
  /// Days ridden in the last five weeks, as yyyymmdd.
  let active: Set<Int>
  let bike:String
  let jersey:Color
  let last:String?
  let favorites:[String]
  let region:String?
  let rides, distance, peaks: Int
  let imperial: Bool
  init?(_ q: [String: Any]) {
    guard let rides = q["rides"] as? Int, let distance = q["distance"] as? Int,
      let peaks = q["peaks"] as? Int, let imperial = q["imperial"] as? Bool,
      [rides, distance, peaks].allSatisfy({ (0..<1_000_000_000).contains($0) }) else { return nil }
    self.rides = rides
    self.distance = distance
    self.peaks = peaks
    self.imperial = imperial
    crossing = Crossing(q["crossing"])
    year = Year(q["year"])
    tour = Tour(q["tour"],stage:q["tourStage"],kind:q["tourKind"])
    weekly = Weekly(q)
    gain = (q["gain"] as? Int).flatMap { value -> Int? in (0..<1_000_000_000).contains(value) ? value : nil }
    active = Set(((q["days"] as? [Int]) ?? []).prefix(64).filter { (20000101...99991231).contains($0) })
    let choices = ["Road","Aero","Climbing","Time trial","Gravel","Aurora","Endurance"]
    let palette:[Color] = [.orange,.mint,.purple,.yellow,.blue,.pink,.gray,.green,.white,.cyan]
    let frame = q["frame"] as? Int ?? 0, shade = q["jersey"] as? Int ?? 0
    bike = choices[choices.indices.contains(frame) ? frame : 0]
    jersey = palette[palette.indices.contains(shade) ? shade : 0]
    last = (q["last"] as? String).map { String($0.prefix(100)) }
    region = (q["region"] as? String).map { String($0.prefix(48)) }
    favorites = ((q["favorites"] as? [String]) ?? []).prefix(8).map { String($0.prefix(100)) }
  }
}

/// Stand-in data for previews and the screenshot tests. The app never sets it.
struct HomeSample {
  var passport: RidePassport?
  var paired: [SensorRole: SensorLink] = [:]
}

/// The last seven days, oldest first, for Home's strip of days ridden.
struct WeekStrip {
  struct Day: Identifiable, Equatable {
    let id: Int
    let letter: String
    let ridden, today: Bool
  }
  /// The ride page's calendar: JavaScript dates are Gregorian, in this Mac's time zone.
  static var gregorian: Calendar {
    var calendar = Calendar(identifier:.gregorian)
    calendar.timeZone = TimeZone.current
    calendar.locale = Locale.current
    return calendar
  }
  static func days(_ active: Set<Int>, now: Date = Date(), calendar: Calendar = WeekStrip.gregorian) -> [Day] {
    let start = calendar.startOfDay(for:now)
    let symbols = calendar.veryShortWeekdaySymbols
    var week: [Day] = []
    for back in stride(from:6,through:0,by:-1) {
      guard let date = calendar.date(byAdding:.day,value:-back,to:start) else { continue }
      let parts = calendar.dateComponents([.year,.month,.day,.weekday],from:date)
      guard let year = parts.year, let month = parts.month, let day = parts.day,
            let weekday = parts.weekday else { continue }
      let key = year*10000 + month*100 + day
      let letter = symbols.indices.contains(weekday-1) ? symbols[weekday-1] : ""
      week.append(Day(id:key,letter:letter,ridden:active.contains(key),today:back == 0))
    }
    return week
  }
}

/// Home's sizes for a window. At the smallest windows everything is as it
/// always was; a larger window grows type, rows and controls by up to a fifth,
/// in steps of 5% so a live resize does not restyle every label on every frame.
struct HomeMetrics: Equatable {
  let size: CGSize
  let compact: Bool
  let scale: CGFloat
  init(_ size: CGSize) {
    self.size = size
    compact = size.width < 1040
    let fit = min(size.width/1360,size.height/840)
    let stepped = (fit*20).rounded(.down)/20
    scale = size.width < 1040 ? 1 : min(1.2,max(1,stepped))
  }
  var pad: CGFloat { compact ? 14 : (18*scale).rounded() }
  var gap: CGFloat { (18*scale).rounded() }
  var bar: CGFloat { (44*scale).rounded() }
  var sidebar: CGFloat { (236 + 200*(scale-1)).rounded() }
  var column: CGFloat { (320 + 400*(scale-1)).rounded() }
  /// The hero and the column beside it: the window less its padding and the toolbar.
  var stage: CGFloat { max(430,size.height - pad*2 - bar - gap) }
}

private let pearl = Color(red:0.62,green:1,blue:0.94)
private let ink = Color(red:0.015,green:0.10,blue:0.17)
private let iris = Color(red:0.81,green:0.73,blue:1)
private let dawn = Color(red:1,green:0.78,blue:0.62)
private let sky = Color(red:0.59,green:0.88,blue:1)
private let bloom = Color(red:1,green:0.64,blue:0.72)
// Ride-first home: opaque surfaces and one mint accent for the primary action.
private let night = Color(red:0.024,green:0.055,blue:0.102)
private let panel = Color(red:0.059,green:0.118,blue:0.192)
private let raised = Color(red:0.082,green:0.157,blue:0.247)
private let mint = Color(red:0.56,green:0.97,blue:0.85)
private let mintInk = Color(red:0.012,green:0.149,blue:0.122)
private let soft = Color(red:0.66,green:0.72,blue:0.80)

private struct PlateSurface: ViewModifier {
  let radius:CGFloat
  var fill:Color = panel
  @Environment(\.colorSchemeContrast) private var contrast
  func body(content: Content) -> some View {
    let plate = RoundedRectangle(cornerRadius:radius,style:.continuous)
    // No outline: the solid fill separates the surface. Increased contrast adds an edge.
    content.background(fill,in:plate)
      .overlay(plate.strokeBorder(Color.white.opacity(contrast == .increased ? 0.6 : 0),lineWidth:1)
        .allowsHitTesting(false))
  }
}

extension View {
  fileprivate func astraSurface(_ radius:CGFloat,fill:Color = panel) -> some View {
    modifier(PlateSurface(radius:radius,fill:fill))
  }
}

// MARK: Motion
//
// One small vocabulary for every native screen, so a pill, a sensor row and a
// page change all move alike. Springs settle on their own and nothing loops
// unless it shows work in progress. Reduce Motion turns movement into a plain
// fade (`Motion.fade`) or none at all (`Motion.or`).
enum Motion {
  /// Hover, toggles and small reflows: quick, with a hint of bounce.
  static let snappy = Animation.snappy(duration:0.26,extraBounce:0.06)
  /// Something arriving that matters: a sensor connected, a code copied.
  static let bouncy = Animation.bouncy(duration:0.46,extraBounce:0.12)
  /// Pages, sections and notices changing place.
  static let smooth = Animation.smooth(duration:0.38)
  /// Press-down feedback. Short and firm, like a physical key.
  static let press = Animation.spring(response:0.2,dampingFraction:0.64)
  /// The motion, or nothing when Reduce Motion is on.
  static func or(_ reduce:Bool,_ motion:Animation) -> Animation? { reduce ? nil : motion }
  /// The motion, or a short fade when Reduce Motion is on.
  static func fade(_ reduce:Bool,_ motion:Animation) -> Animation { reduce ? .easeOut(duration:0.18) : motion }
}

/// A view arriving: it rises a little into focus and scale, then leaves the
/// same way, slightly quicker. Blur is for small views only.
struct Lift: ViewModifier {
  var y:CGFloat = 0
  var scale:CGFloat = 1
  var blur:CGFloat = 0
  var opacity:Double = 1
  static let rest = Lift()
  func body(content: Content) -> some View {
    content.scaleEffect(scale).blur(radius:blur).offset(y:y).opacity(opacity)
  }
}

extension AnyTransition {
  @MainActor static func lift(_ reduce:Bool, y:CGFloat = 10, blur:CGFloat = 6) -> AnyTransition {
    if reduce { return .opacity }
    return .asymmetric(
      insertion:.modifier(active:Lift(y:y,scale:0.96,blur:blur,opacity:0),identity:.rest),
      removal:.modifier(active:Lift(y:-y*0.6,scale:0.98,blur:blur*0.6,opacity:0),identity:.rest))
  }
}

/// Hover lifts and brightens a control a touch; pressing sinks it. Both on springs.
private struct Springy<Label: View>: View {
  let label:Label
  let pressed:Bool
  let enabled:Bool
  var grow:CGFloat = 1.02
  var sink:CGFloat = 0.965
  @Environment(\.accessibilityReduceMotion) private var reduce
  @State private var hover = false
  var body: some View {
    label
      .brightness(hover && enabled && !pressed ? 0.06 : 0)
      .scaleEffect(reduce || !enabled ? 1 : pressed ? sink : hover ? grow : 1)
      .animation(Motion.or(reduce,Motion.press),value:pressed)
      .animation(Motion.or(reduce,Motion.snappy),value:hover)
      .onHover { hover = $0 }
  }
}

/// Exactly one per screen: Ride now on Home.
private struct MintButton: ButtonStyle {
  var scale:CGFloat = 1
  @Environment(\.isEnabled) var enabled
  func makeBody(configuration: Configuration) -> some View {
    Springy(label:configuration.label
      .font(.system(size:17*scale,weight:.semibold,design:.rounded))
      .lineLimit(1).fixedSize()
      .foregroundStyle(mintInk)
      .padding(.horizontal,26*scale).frame(minHeight:52*scale)
      .background(mint,in:Capsule(style:.circular))
      .shadow(color:mint.opacity(configuration.isPressed ? 0.12 : 0.24),radius:configuration.isPressed ? 8 : 14,y:configuration.isPressed ? 3 : 6)
      .opacity(enabled ? configuration.isPressed ? 0.9 : 1 : 0.5),
      pressed:configuration.isPressed,enabled:enabled,grow:1.03,sink:0.96)
  }
}

private struct QuietButton: ButtonStyle {
  var scale:CGFloat = 1
  @Environment(\.isEnabled) var enabled
  func makeBody(configuration: Configuration) -> some View {
    Springy(label:configuration.label
      .font(.system(size:16*scale,weight:.semibold,design:.rounded))
      .lineLimit(1).fixedSize()
      .foregroundStyle(Color.white)
      .padding(.horizontal,22*scale).frame(minHeight:52*scale)
      .background(raised,in:Capsule(style:.circular))
      .opacity(enabled ? configuration.isPressed ? 0.85 : 1 : 0.5),
      pressed:configuration.isPressed,enabled:enabled)
  }
}

/// Sidebar rows highlight in place, as Finder's do, rather than growing.
private struct SidebarRow: ButtonStyle {
  @Environment(\.isEnabled) var enabled
  func makeBody(configuration: Configuration) -> some View {
    Highlight(label:configuration.label,pressed:configuration.isPressed,enabled:enabled)
  }
  private struct Highlight<Label: View>: View {
    let label:Label
    let pressed:Bool
    let enabled:Bool
    @Environment(\.accessibilityReduceMotion) private var reduce
    @State private var hover = false
    var body: some View {
      label
        .background(Color.white.opacity(!enabled ? 0 : pressed ? 0.12 : hover ? 0.065 : 0),
          in:RoundedRectangle(cornerRadius:8,style:.continuous))
        .opacity(enabled ? 1 : 0.5)
        .scaleEffect(reduce || !pressed ? 1 : 0.985)
        .animation(Motion.or(reduce,Motion.snappy),value:hover)
        .animation(Motion.or(reduce,Motion.press),value:pressed)
        .onHover { hover = $0 }
    }
  }
}

/// Labels inside full-width pills: symbol, then title, both leading, so a
/// column of pills lines up on its text.
private struct PillLabel: LabelStyle {
  func makeBody(configuration: Configuration) -> some View {
    HStack(spacing:8) {
      configuration.icon.frame(width:18).accessibilityHidden(true)
      configuration.title
      Spacer(minLength:0)
    }.frame(maxWidth:.infinity)
  }
}

/// Liquid Glass shapes that sit side by side blend and morph together on
/// macOS 26. Elsewhere it is a plain container.
struct GlassGroup<Content: View>: View {
  var spacing:CGFloat = 12
  @ViewBuilder let content:Content
  var body: some View {
    #if compiler(>=6.2)
    if #available(macOS 26.0, *) {
      GlassEffectContainer(spacing:spacing) { content }
    } else { content }
    #else
    content
    #endif
  }
}

/// A one-shot pop when `trigger` changes: a connected sensor, a copied code.
/// Still when Reduce Motion is on.
private struct Pop<Trigger: Equatable>: ViewModifier {
  let trigger:Trigger
  var scale:CGFloat = 1.6
  @Environment(\.accessibilityReduceMotion) private var reduce
  func body(content: Content) -> some View {
    if reduce { content } else {
      content.phaseAnimator([false,true],trigger:trigger) { view, up in
        view.scaleEffect(up ? scale : 1)
      } animation: { up in up ? Animation.spring(response:0.18,dampingFraction:0.5) : Motion.bouncy }
    }
  }
}

private extension RideDestination {
  var light: Color {
    switch self {
    case .ride: return pearl
    case .explore: return sky
    case .race: return dawn
    case .clubhouse: return iris
    case .garage: return bloom
    case .progress: return pearl
    case .crossing: return dawn
    }
  }
}

// The 26 SDK supplies native refraction. Older systems get the same silhouettes,
// legible ink and bevel using materials. Reduced transparency skips both paths.
private struct Lens<S: InsettableShape>: ViewModifier {
  let plate: S
  let primary: Bool
  // A control: native glass answers the pointer itself on macOS 26.
  var interactive = false
  @Environment(\.accessibilityReduceTransparency) private var reduce
  @Environment(\.colorSchemeContrast) private var contrast
  private var solid: Bool { reduce || contrast == .increased }
  private var enamel:LinearGradient {
    let light = [Color(red:0.89,green:1,blue:1),pearl,Color(red:0.52,green:0.93,blue:0.88)]
    let dark = [Color(red:0.16,green:0.27,blue:0.37),Color(red:0.07,green:0.15,blue:0.24),ink]
    return LinearGradient(colors:primary ? light : dark,startPoint:.topLeading,endPoint:.bottomTrailing)
  }
  @ViewBuilder private func surface(_ content:Content) -> some View {
    if contrast == .increased {
      content.background(primary ? pearl : ink,in:plate)
    } else if reduce {
      content.background(enamel,in:plate)
    } else {
      #if compiler(>=6.2)
      if #available(macOS 26.0, *) {
        let glass = Glass.regular.tint(primary ? pearl.opacity(0.52) : ink.opacity(0.27))
        content
          .background(primary ? pearl.opacity(0.81) : ink.opacity(0.38),in:plate)
          .glassEffect(interactive ? glass.interactive() : glass,in:plate)
      } else { material(content) }
      #else
      material(content)
      #endif
    }
  }
  private func material(_ content:Content) -> some View {
    content
      .background(primary ? pearl.opacity(0.91) : ink.opacity(0.46),in:plate)
      .background(.ultraThinMaterial,in:plate)
  }
  func body(content: Content) -> some View {
    let glint = LinearGradient(colors:[.white.opacity(0.87),.white.opacity(0.16),
      .white.opacity(0.06),pearl.opacity(0.43)],startPoint:.topLeading,endPoint:.bottomTrailing)
    let sheen = LinearGradient(colors:[.white.opacity(primary ? 0.45 : 0.14),.white.opacity(0),
      sky.opacity(0.045)],startPoint:.topLeading,endPoint:.bottomTrailing)
    surface(content)
      .overlay {
        if contrast == .increased { plate.strokeBorder(Color.white.opacity(0.75),lineWidth:1.5).allowsHitTesting(false) }
        else {
          if !solid { plate.fill(sheen).allowsHitTesting(false) }
          plate.strokeBorder(glint,lineWidth:1).allowsHitTesting(false)
        }
      }
      .contentShape(plate)
      .shadow(color:Color.black.opacity(solid ? 0 : 0.19),radius:14,x:0,y:8)
  }
}

extension View {
  func astraGlass(_ radius:CGFloat) -> some View {
    modifier(Lens(plate:RoundedRectangle(cornerRadius:radius,style:.continuous),primary:false))
  }
  func astraCapsule(primary:Bool = false, interactive:Bool = false) -> some View {
    modifier(Lens(plate:Capsule(style:.circular),primary:primary,interactive:interactive))
  }
}

struct SymbolWell: View {
  let symbol:String
  let color:Color
  var size:CGFloat = 40
  var dark = false
  @Environment(\.colorSchemeContrast) private var contrast
  var body: some View {
    let inner = dark ? ink : color
    let ring = LinearGradient(colors:[inner.opacity(0.58),inner.opacity(0.05),inner.opacity(0.29)],
      startPoint:.topLeading,endPoint:.bottomTrailing)
    Image(systemName:symbol)
      .font(.system(size:size*0.44,weight:.semibold))
      .foregroundStyle(contrast == .increased && !dark ? Color.white : inner)
      .frame(width:size,height:size)
      .background(Circle().fill(LinearGradient(colors:[inner.opacity(0.22),inner.opacity(0.04)],
        startPoint:.topLeading,endPoint:.bottomTrailing)))
      .overlay(Circle().strokeBorder(ring))
      .shadow(color:inner.opacity(dark ? 0 : 0.32),radius:9)
      .accessibilityHidden(true)
  }
}

struct SoftPress: ButtonStyle {
  @Environment(\.isEnabled) var enabled
  func makeBody(configuration: Configuration) -> some View {
    Springy(label:configuration.label.opacity(enabled ? configuration.isPressed ? 0.84 : 1 : 0.61),
      pressed:configuration.isPressed,enabled:enabled)
  }
}

struct GlassPill: ButtonStyle {
  var primary = false
  var compact = false
  @Environment(\.isEnabled) var enabled
  func makeBody(configuration: Configuration) -> some View {
    Springy(label:configuration.label
      .font(.system(size:compact ? 13 : 15,weight:.semibold,design:.rounded))
      // A pill is one line: it shrinks its text a little before it would wrap.
      .lineLimit(1).minimumScaleFactor(0.82)
      .foregroundStyle(primary ? ink : Color.white)
      .padding(.horizontal,compact ? 14 : 18)
      .frame(minHeight:compact ? 32 : 44)
      .astraCapsule(primary:primary,interactive:enabled)
      .opacity(enabled ? configuration.isPressed ? 0.82 : 1 : 0.54),
      pressed:configuration.isPressed,enabled:enabled,grow:compact ? 1.03 : 1.02,sink:0.96)
  }
}

enum AstraAccess: Hashable {
  case entry, signIn, licence, create, recover, renew, phone

  var title:String {
    switch self {
    case .phone: return "Use your phone"
    case .entry, .signIn: return "Welcome back"
    case .licence: return "Your licence"
    case .create: return "Your account"
    case .recover: return "Reset password"
    case .renew: return "Recovery code"
    }
  }
  var detail:String {
    switch self {
    case .phone:
      return "Scan with your phone camera. Sign in to Astra with your passkey or password and enter the six digits shown here. Approve on your phone, then confirm your username on this Mac."
    case .entry, .signIn:
      return "Use your Astra username and password. InFlite riders can go back and choose Sign in with InFlite."
    case .licence:
      return "Paste your invitation or licence key. Checking it won’t use it up. InFlite accounts already include Astra."
    case .create:
      return "Choose the username and password you’ll use on Mac and web. Next, save your personal recovery code."
    case .recover:
      return "Use the recovery code you saved for this account. Resetting your password signs out other devices and replaces that code."
    case .renew:
      return "Generate a code to reset your password if you forget it. Any previous code will stop working. Your password stays the same."
    }
  }
  var action:String {
    switch self {
    case .phone: return "Use your phone"
    case .entry, .signIn: return "Sign in to Astra"
    case .licence: return "Check licence key"
    case .create: return "Create Astra account"
    case .recover: return "Reset password"
    case .renew: return "Generate recovery code"
    }
  }
  var progress:String {
    switch self {
    case .phone, .entry, .signIn: return "Signing in…"
    case .licence: return "Checking key…"
    case .create: return "Creating account…"
    case .recover: return "Resetting password…"
    case .renew: return "Generating code…"
    }
  }
  var back:AstraAccess {
    switch self {
    case .create: return .licence
    case .recover: return .signIn
    default: return .entry
    }
  }
  var backLabel:String {
    switch self {
    case .create: return "Change licence key"
    case .recover: return "Back to Astra sign-in"
    case .renew: return "Back to home"
    default: return "Back to sign-in options"
    }
  }
}

// This is native-only. A code is never automatically copied, persisted or
// passed to the ride engine. Leave any subsequent clipboard contents alone.
struct AstraRecoveryReceipt: View {
  let code:String
  let done:() -> Void
  @State private var copied = false
  @State private var copyFailed = false
  @State private var copies = 0
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  private func copyCode() {
    let board = NSPasteboard.general
    let item = NSPasteboardItem()
    item.setData(Data(),forType:NSPasteboard.PasteboardType("org.nspasteboard.ConcealedType"))
    item.setData(Data(),forType:NSPasteboard.PasteboardType("org.nspasteboard.TransientType"))
    item.setString(code,forType:.string)
    board.clearContents()
    copied = board.writeObjects([item])
    copyFailed = !copied
    guard copied else { return }
    copies += 1
    let change = board.changeCount
    AccessibilityNotification.Announcement("Recovery code copied for one minute.").post()
    Task { @MainActor in
      try? await Task.sleep(nanoseconds:60_000_000_000)
      if NSPasteboard.general.changeCount == change { NSPasteboard.general.clearContents() }
    }
  }
  var body: some View {
    VStack(alignment:.leading,spacing:16) {
      SymbolWell(symbol:"key.fill",color:pearl,size:44)
        .symbolEffect(.bounce,value:reduceMotion ? 0 : copies)
      Text("Save your recovery code").font(.system(size:29,weight:.bold,design:.rounded))
        .accessibilityAddTraits(.isHeader)
      Text("Keep this code in a password manager. You’ll need it if you forget your Astra password. It works once and won’t be shown again.")
        .font(.body).fixedSize(horizontal:false,vertical:true)
      Text(verbatim:code).font(.system(size:15,weight:.semibold,design:.monospaced))
        .lineLimit(1).minimumScaleFactor(0.73).padding(14).frame(maxWidth:.infinity)
        .background(ink.opacity(0.85),in:RoundedRectangle(cornerRadius:15))
        .foregroundStyle(pearl).privacySensitive()
      Group {
        if copyFailed {
          Label("Copy failed. Write down your code before continuing.",systemImage:"exclamationmark.circle")
            .font(.callout).foregroundStyle(dawn)
        } else if copied {
          Label("Copied. Astra clears this copy after one minute while the app is open.",systemImage:"checkmark.circle.fill")
            .font(.callout)
        }
      }.transition(.lift(reduceMotion,y:-6,blur:3))
      HStack(spacing:12) {
        Button(action:copyCode) {
          Label(copied ? "Copied" : "Copy code",systemImage:copied ? "checkmark" : "doc.on.doc")
            .contentTransition(.symbolEffect(.replace))
        }.buttonStyle(GlassPill())
        Spacer(minLength:0)
        Button("I’ve saved my code",action:done).buttonStyle(GlassPill(primary:true))
          .accessibilityHint("Dismisses this code permanently.")
      }
    }.padding(26).frame(maxWidth:540,alignment:.leading).astraGlass(34)
      .animation(Motion.fade(reduceMotion,Motion.bouncy),value:copied)
      .animation(Motion.fade(reduceMotion,Motion.bouncy),value:copyFailed)
  }
}

private struct AstraLogin: View {
  @ObservedObject var host: Host
  @Binding var access: AstraAccess
  private enum Field: Hashable { case username, password, confirm, licence, recovery }
  @FocusState private var focus: Field?
  @State private var handle = ""
  @State private var password = ""
  @State private var confirmation = ""
  @State private var key = ""
  @State private var recoveryCode = ""
  @State private var issue = ""
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  private var newPassword: Bool { access == .create || access == .recover }
  private var message: String { issue.isEmpty ? host.status : issue }

  private func clearCredentials() { password = ""; confirmation = ""; recoveryCode = "" }
  private func startStep() {
    clearCredentials()
    if access != .create { key = "" }
    if access == .recover { host.rememberDevice = false }
    resetMessage()
    focus = access == .licence ? .licence : access == .renew ? .password : .username
  }
  private func resetMessage() {
    issue = ""
    host.clearAccessMessage()
  }
  private func submit() {
    guard host.ready, access != .entry else { return }
    let username = handle.trimmingCharacters(in:.whitespacesAndNewlines).lowercased()
    let licence = AstraAccount.invitationKey(key)
    let saved = recoveryCode.trimmingCharacters(in:.whitespacesAndNewlines)
    if access == .licence {
      guard AstraAccount.validCode(licence,recovery:false) else {
        issue = "Enter the complete Astra licence key, including the ASTRA prefix."
        focus = .licence
        return
      }
      key = licence
      host.checkAstraKey(licence) { access = .create }
      return
    }
    if access != .renew && username.wholeMatch(of:#/[a-z0-9_]{3,24}/#) == nil {
      issue = "Use 3–24 letters, numbers or underscores for your username."
      focus = .username
    } else if access == .recover && !AstraAccount.validCode(saved,recovery:true) {
      issue = "Enter your full recovery code, starting with ASTRA-R."
      focus = .recovery
    } else if !(12...128).contains(password.utf16.count) {
      issue = "Enter a password with 12–128 characters."
      focus = .password
    } else if newPassword && !password.utf8.elementsEqual(confirmation.utf8) {
      issue = "The passwords don’t match. Enter the same password twice."
      focus = .confirm
    } else if access == .create && !AstraAccount.validCode(licence,recovery:false) {
      access = .licence
    } else {
      issue = ""
      if access == .renew {
        host.renewAstraCode(password:password)
      } else {
        host.signInAstra(handle:username,password:password,key:access == .create ? licence : nil,
          recoveryCode:access == .recover ? saved : nil)
      }
      clearCredentials()
    }
  }

  private func input(_ field:Field, _ label:String, _ icon:String, _ value:Binding<String>,
                     hint:String = "") -> some View {
    let active = focus == field
    // Only edits dismiss an error. Clearing secrets on submit must never
    // erase a response that arrived before the next SwiftUI render.
    let text = Binding<String>(get:{ value.wrappedValue },set:{ edited in
      if host.ready { resetMessage() }
      value.wrappedValue = edited
    })
    let border = active ? pearl : Color.white.opacity(contrast == .increased ? 0.74 : 0.25)
    let shape = RoundedRectangle(cornerRadius:14,style:.continuous)
    return VStack(alignment:.leading,spacing:5) {
      HStack(alignment:.firstTextBaseline) {
        Text(label).font(.system(size:14,weight:.semibold))
        Spacer(minLength:4)
        if !hint.isEmpty { Text(hint).font(.caption).foregroundStyle(.white.opacity(0.9)) }
      }.accessibilityHidden(true)
      HStack(spacing:10) {
        Image(systemName:icon).foregroundStyle(active ? pearl : Color.white)
          .frame(width:18).accessibilityHidden(true)
        Group {
          if field == .username {
            TextField("",text:text).autocorrectionDisabled()
          } else {
            SecureField("",text:text)
          }
        }.textFieldStyle(.plain).labelsHidden().focused($focus,equals:field)
          .accessibilityLabel(label).accessibilityHint(hint)
      }.font(.system(size:15)).padding(.horizontal,13).frame(minHeight:40)
        .background(ink.opacity(contrast == .increased ? 1 : 0.64),in:shape)
        .overlay(shape.strokeBorder(border,lineWidth:active ? 2 : 1).allowsHitTesting(false))
        .shadow(color:pearl.opacity(active && !reduceMotion ? 0.28 : 0),radius:8)
        .animation(Motion.or(reduceMotion,Motion.snappy),value:active)
        .contentShape(shape).onTapGesture { focus = field }
    }
  }

  @ViewBuilder private var fields: some View {
    if access == .licence {
      Label("Step 1 of 2  ·  Check your key",systemImage:"key").font(.headline).foregroundStyle(pearl)
      input(.licence,"Licence key","key",$key,hint:"Starts with ASTRA")
    } else if access == .renew {
      Label("Account security",systemImage:"lock.shield").font(.headline).foregroundStyle(pearl)
      input(.password,"Current Astra password","lock",$password)
    } else {
      if access == .create {
        Label("Step 2 of 2  ·  Licence checked",systemImage:"checkmark.circle")
          .font(.headline).foregroundStyle(pearl)
      }
      input(.username,"Astra username","person",$handle,
        hint:access == .create ? "3–24 letters, numbers or underscores" : "")
      if access == .recover {
        input(.recovery,"Recovery code","key",$recoveryCode,hint:"Starts with ASTRA-R")
      }
      input(.password,newPassword ? "New password" : "Password","lock",$password,
        hint:newPassword ? "12–128 characters" : "")
      if newPassword { input(.confirm,"Confirm password","lock.fill",$confirmation) }
    }
  }

  var body: some View {
    VStack(alignment:.leading,spacing:12) {
      fields
      if access == .signIn || access == .create { TrustChoice(host:host) }
      if !message.isEmpty && !host.busy {
        Label(message,systemImage:"exclamationmark.circle.fill")
          .font(.callout.weight(.medium)).foregroundStyle(dawn)
          .fixedSize(horizontal:false,vertical:true)
          .symbolEffect(.bounce,value:reduceMotion ? "" : message)
          .transition(.lift(reduceMotion,y:-6,blur:3))
      }
      Button(action:submit) {
        HStack(spacing:10) {
          if host.busy {
            ProgressView().controlSize(.small).accessibilityHidden(true)
            Text(access.progress)
          } else {
            Text(access.action)
            Image(systemName:"arrow.right").accessibilityHidden(true)
          }
        }.frame(maxWidth:.infinity).contentTransition(.opacity)
      }.buttonStyle(GlassPill(primary:true)).keyboardShortcut(.defaultAction)
      if access == .signIn {
        Button { access = .recover } label: {
          Text("Forgot password?").font(.headline).foregroundStyle(pearl)
            .frame(maxWidth:.infinity,minHeight:34).contentShape(Rectangle())
        }.buttonStyle(SoftPress())
      }
    }.padding(22).astraGlass(32).disabled(!host.ready)
      .animation(Motion.fade(reduceMotion,Motion.smooth),value:access)
      .animation(Motion.fade(reduceMotion,Motion.snappy),value:message)
      .animation(Motion.fade(reduceMotion,Motion.snappy),value:host.busy)
      .onAppear(perform:startStep)
      .onChange(of:access) { _,_ in startStep() }
      .onChange(of:message) { _,text in
        if !text.isEmpty && !host.busy { AccessibilityNotification.Announcement(text).post() }
      }
      .onDisappear { clearCredentials(); key = "" }
  }
}

struct AstraWindow: View {
  @ObservedObject var host: Host
  var sample: HomeSample? = nil
  @State private var access: AstraAccess = .entry
  @State private var showAccount = false
  @State private var showUpdates = false
  @StateObject private var sound = WelcomeAudio()
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.colorSchemeContrast) private var contrast
  private var opaque:Bool { contrast == .increased }
  private var passport: RidePassport? { sample?.passport ?? host.passport }
  private var paired: [SensorRole: SensorLink] { sample?.paired ?? host.paired }

  private func account(_ name:String, online:Bool, standalone:Bool) -> some View {
    Button { showAccount.toggle() } label: {
      HStack(spacing:8) {
        if let p = passport {
          Image(systemName:"tshirt.fill").font(.title2).foregroundStyle(p.jersey)
            .shadow(color:.white.opacity(0.38),radius:2)
        } else { Image(systemName:"person.crop.circle.fill").font(.title2).foregroundStyle(pearl) }
        Text(name).font(.system(size:14,weight:.semibold)).lineLimit(1).truncationMode(.tail)
          .frame(maxWidth:online ? 203 : 164,alignment:.leading)
        if !online { Text("Offline").foregroundStyle(pearl).font(.caption).fixedSize().layoutPriority(2) }
        Image(systemName:"chevron.down").font(.caption.bold())
          .rotationEffect(.degrees(showAccount ? 180 : 0))
          .animation(Motion.or(reduceMotion,Motion.snappy),value:showAccount)
      }.padding(.horizontal,14).frame(height:44).astraCapsule(interactive:true)
    }.buttonStyle(SoftPress()).accessibilityLabel("Account, " + name)
      .accessibilityValue(online ? "" : "Offline")
      .popover(isPresented:$showAccount,arrowEdge:.bottom) {
        accountCard(name,online:online,standalone:standalone)
      }
  }

  /// The account popover. Every action is a full-width pill, primary first.
  func accountCard(_ name:String, online:Bool, standalone:Bool) -> some View {
    VStack(alignment:.leading,spacing:12) {
      VStack(alignment:.leading,spacing:3) {
        Text(standalone ? "Astra account" : online ? "InFlite account" : "Riding offline")
          .font(.callout.weight(.semibold)).foregroundStyle(pearl)
        Label(name,systemImage:"person.crop.circle").font(.headline).lineLimit(2)
      }.accessibilityElement(children:.combine)
      if !online {
        Button { showAccount=false; host.signIn() } label: {
          Label("Sign in with InFlite",systemImage:"person.badge.key")
        }.buttonStyle(GlassPill(primary:true))
      }
      if standalone {
        Button {
          showAccount = false
          access = .renew
        } label: {
          Label("Recovery code",systemImage:"key")
        }.buttonStyle(GlassPill(primary:online))
          .accessibilityHint("Generate a new recovery code with your current password.")
        Button {
          showAccount = false
          NSWorkspace.shared.open(URL(string:"https://astra.inflite.ai/#account")!)
        } label: {
          Label("Account settings in browser",systemImage:"safari")
        }.buttonStyle(GlassPill())
      }
      Divider()
      if standalone && host.remembered {
        Button {
          showAccount=false; host.signOut(switching:true)
        } label: {
          Label("Switch rider",systemImage:"person.2")
        }.buttonStyle(GlassPill())
      }
      Button {
        showAccount=false; host.signOut()
      } label: {
        Label("Sign out",systemImage:"rectangle.portrait.and.arrow.right")
      }.buttonStyle(GlassPill())
      Text(standalone && host.remembered ?
        "Switching keeps your sign-in in Keychain. Signing out removes it. Your FIT files stay on this Mac." :
        "Signing out keeps your saved rides and FIT files on this Mac.")
        .font(.caption).foregroundStyle(.white.opacity(0.8)).fixedSize(horizontal:false,vertical:true)
    }
    .labelStyle(PillLabel())
    .padding(18).frame(width:320).fixedSize(horizontal:false,vertical:true).disabled(!host.ready)
    .foregroundStyle(.white).background(night.opacity(0.6))
    .preferredColorScheme(.dark)
  }

  private func updates(standalone:Bool) -> some View {
    Button { showUpdates.toggle() } label: {
      Image(systemName:"gearshape").font(.system(size:19,weight:.medium))
        .rotationEffect(.degrees(showUpdates && !reduceMotion ? 60 : 0))
        .animation(Motion.or(reduceMotion,Motion.bouncy),value:showUpdates)
        .frame(width:44,height:44).astraCapsule(interactive:true)
        .overlay(alignment:.topTrailing) {
          if host.fetching { ProgressView().controlSize(.mini).transition(.opacity) }
        }
    }.buttonStyle(SoftPress()).accessibilityLabel("Settings and updates")
      .accessibilityValue(host.fetching ? "Checking for ride updates" : "")
      .help("Settings and updates")
      .popover(isPresented:$showUpdates,arrowEdge:.bottom) {
        settings(standalone:standalone)
      }
  }

  private func info(_ symbol:String, _ title:String, _ detail:String) -> some View {
    HStack(alignment:.top,spacing:12) {
      SymbolWell(symbol:symbol,color:pearl,size:36)
      VStack(alignment:.leading,spacing:4) {
        Text(title).font(.headline)
        Text(detail).font(.callout).foregroundStyle(.white.opacity(0.9))
          .fixedSize(horizontal:false,vertical:true)
      }
    }.accessibilityElement(children:.combine)
  }

  func settings(standalone:Bool) -> some View {
    VStack(alignment:.leading,spacing:14) {
      Text(standalone ? "Astra settings" : "Settings").font(.title2.bold()).accessibilityAddTraits(.isHeader)
      if standalone {
        info("doc","Ride files","Choose Save FIT on Mac when you finish a ride.")
        info("icloud","Bike and kit","Open Cloud setup in Garage, then choose Save to Astra or Load from Astra.")
        Divider()
      }
      VStack(alignment:.leading,spacing:6) {
        Text(AstraDiagnostics.shared.releaseTitle(host.version)).font(.headline)
        Toggle("Download world updates in background",isOn:$host.automaticWorld)
          .toggleStyle(.switch).tint(mint).font(.callout)
        Button {
          showUpdates=false; host.updates()
        } label: {
          HStack(spacing:8) {
            if host.fetching { ProgressView().controlSize(.small).accessibilityHidden(true) }
            else { Image(systemName:"arrow.down.circle").accessibilityHidden(true) }
            Text(host.updateLabel).contentTransition(.opacity)
          }.frame(maxWidth:.infinity)
        }.buttonStyle(GlassPill(primary:true)).disabled(!host.ready || host.fetching)
      }
      Divider()
      VStack(alignment:.leading,spacing:8) {
        Text("Help").font(.headline)
        Text("A crash report goes to InFlite’s status page. The fuller log stays on this Mac until you attach it to a support email.")
          .font(.caption).foregroundStyle(.white.opacity(0.8)).fixedSize(horizontal:false,vertical:true)
        Button { AstraDiagnostics.shared.contact() } label: {
          Label("Contact support",systemImage:"envelope")
        }.buttonStyle(GlassPill(compact:true))
        Button { AstraDiagnostics.shared.export() } label: {
          Label("Save diagnostics",systemImage:"square.and.arrow.down")
        }.buttonStyle(GlassPill(compact:true))
      }
    }
    .labelStyle(PillLabel())
    .padding(20).frame(width:standalone ? 360 : 340)
    .fixedSize(horizontal:false,vertical:true)
    .foregroundStyle(.white).background(night.opacity(0.6))
    .preferredColorScheme(.dark)
  }

  private func header(_ rider: String?, online: Bool, standalone: Bool) -> some View {
    HStack(spacing:12) {
      Image(nsImage:NSApplication.shared.applicationIconImage).resizable().frame(width:48,height:48)
        .accessibilityHidden(true)
      Text("Astra").font(.system(size:32,weight:.bold,design:.rounded)).tracking(-0.7)
        .shadow(color:.black.opacity(0.35),radius:8,y:2)
      Spacer()
      headerControls(rider,online:online,standalone:standalone)
    }
  }

  private func toolbar(_ rider:String, online:Bool, standalone:Bool, scale s:CGFloat) -> some View {
    HStack(spacing:10*s) {
      Image(nsImage:NSApplication.shared.applicationIconImage).resizable().frame(width:30*s,height:30*s)
        .accessibilityHidden(true)
      Text("Home").font(.system(size:20*s,weight:.semibold,design:.rounded)).accessibilityAddTraits(.isHeader)
      Spacer()
      headerControls(rider,online:online,standalone:standalone)
    }
  }

  @ViewBuilder private func headerControls(_ rider: String?, online: Bool, standalone: Bool) -> some View {
    GlassGroup(spacing:12) { HStack(spacing:12) {
      if let name = rider {
        if online && !standalone {
          Button { host.launch(watch:true) } label: {
            Label("Astra TV",systemImage:"play.fill")
          }.buttonStyle(GlassPill()).fixedSize().disabled(!host.ready)
        } else if !online {
          Button("Sign in") { host.signIn() }.buttonStyle(GlassPill(primary:true)).fixedSize()
            .disabled(!host.ready)
        }
        account(name,online:online,standalone:standalone)
      }
      if rider == nil && host.issuedRecoveryCode == nil {
        Button { sound.toggle() } label: {
          Image(systemName:sound.playing ? "speaker.wave.2" : "speaker.slash")
            .font(.system(size:17))
            .contentTransition(.symbolEffect(.replace))
            .symbolEffect(.variableColor.iterative,isActive:sound.playing && !reduceMotion)
            .frame(width:44,height:44).astraCapsule(interactive:true)
        }.buttonStyle(SoftPress()).accessibilityLabel(sound.playing ? "Mute mountain wind" : "Play mountain wind")
          .help(sound.playing ? "Mute mountain wind" : "Play mountain wind")
      }
      updates(standalone:standalone)
    } }
  }

  private func signIn(scale s:CGFloat) -> some View {
    VStack(alignment:.leading,spacing:22) {
      Text("Ride Astra").font(.system(size:74*s,weight:.bold,design:.rounded)).tracking(-3)
        .lineLimit(1).minimumScaleFactor(0.62).shadow(color:.black.opacity(0.42),radius:14,y:4)
        .accessibilityAddTraits(.isHeader)
      if !host.engineReady {
        HStack(spacing:10) {
          ProgressView().controlSize(.small)
          Text("Opening ride engine…").font(.headline)
        }.padding(.horizontal,16).frame(minHeight:44).astraCapsule()
          .accessibilityElement(children:.combine)
          .transition(.lift(reduceMotion))
      } else {
        HStack(spacing:14) {
          Button { host.signIn() } label: {
            HStack(spacing:20) {
              Text("Sign in with InFlite")
              Image(systemName:"arrow.right").accessibilityHidden(true)
            }.font(.system(size:18,weight:.semibold,design:.rounded)).padding(.vertical,16).padding(.horizontal,10)
          }.buttonStyle(GlassPill(primary:true)).keyboardShortcut(.defaultAction).disabled(!host.ready)
          if host.available {
            Button("Ride offline") { host.rideOffline() }.buttonStyle(GlassPill()).disabled(!host.ready)
          }
        }
        .transition(.lift(reduceMotion))
        Text("All InFlite accounts include Astra. No licence key needed.").foregroundStyle(pearl)
          .transition(.opacity)
      }
    }.animation(Motion.fade(reduceMotion,Motion.smooth),value:host.engineReady)
  }

  /// The sign-in choices share one shape: symbol, title, then an arrow at the end.
  private func entryRow(_ title:String,symbol:String) -> some View {
    HStack(spacing:10) {
      Image(systemName:symbol).frame(width:18).accessibilityHidden(true)
      Text(title)
      Spacer(minLength:0)
      Image(systemName:"arrow.right").accessibilityHidden(true)
    }
  }

  private func entry(_ page:Binding<AstraAccess>) -> some View {
    VStack(alignment:.leading,spacing:16) {
      HStack(spacing:12) {
        SymbolWell(symbol:"person.crop.circle",color:pearl)
        VStack(alignment:.leading,spacing:3) {
          Text("Astra account").font(.system(size:22,weight:.bold,design:.rounded))
            .accessibilityAddTraits(.isHeader)
          Text("Use your Astra username and password.").font(.callout)
        }
      }
      if !host.profiles.isEmpty {
        RiderPicker(host:host)
        Divider()
      }
      Button {
        host.clearAccessMessage()
        page.wrappedValue = .signIn
      } label: {
        entryRow("Sign in to Astra",symbol:"person.fill")
      }.buttonStyle(GlassPill())
      Button {
        host.clearAccessMessage()
        page.wrappedValue = .phone
      } label: {
        entryRow("Sign in with phone",symbol:"qrcode")
      }.buttonStyle(GlassPill())
      Divider()
      Button {
        host.clearAccessMessage()
        page.wrappedValue = .licence
      } label: {
        HStack {
          VStack(alignment:.leading,spacing:4) {
            Text("New to Astra?").font(.callout)
            Text("Create with a licence key").font(.headline).foregroundStyle(pearl)
          }
          Spacer()
          Image(systemName:"chevron.right").foregroundStyle(pearl).accessibilityHidden(true)
        }.frame(minHeight:44).contentShape(Rectangle())
      }.buttonStyle(SoftPress()).accessibilityLabel("Create Astra account with a licence key")
    }.padding(22).astraGlass(32).disabled(!host.ready)
  }

  private func accountAccess(_ page:Binding<AstraAccess>, compact:Bool, scale s:CGFloat) -> some View {
    HStack(alignment:.bottom,spacing:compact ? 24 : 48) {
      if page.wrappedValue == .entry {
        VStack(alignment:.leading,spacing:16) {
          signIn(scale:s)
          if !host.status.isEmpty || !host.pending.isEmpty { notices.transition(.lift(reduceMotion)) }
        }.frame(maxWidth:.infinity,alignment:.leading)
          .animation(Motion.fade(reduceMotion,Motion.smooth),value:host.status)
          .animation(Motion.fade(reduceMotion,Motion.smooth),value:host.pending)
          .transition(.lift(reduceMotion,y:-12,blur:0))
        if host.engineReady {
          entry(page).frame(width:compact ? 336 : 390)
            .transition(.lift(reduceMotion,y:18,blur:0))
        }
      } else {
        VStack(alignment:.leading,spacing:18) {
          Text(page.wrappedValue.title)
            .font(.system(size:compact ? 44 : 58*s,weight:.bold,design:.rounded)).tracking(-1.4)
            .lineLimit(1).minimumScaleFactor(0.8)
            .shadow(color:.black.opacity(0.55),radius:10,y:3)
            .accessibilityAddTraits(.isHeader)
          Text(page.wrappedValue.detail)
            .font(.system(size:16,weight:.medium)).lineSpacing(3)
            .frame(maxWidth:420,alignment:.leading).fixedSize(horizontal:false,vertical:true)
          if page.wrappedValue == .signIn || page.wrappedValue == .licence {
            Label("Internet required to start or resume a ride",systemImage:"wifi")
              .font(.callout.weight(.medium)).foregroundStyle(pearl)
          }
          Button {
            host.clearAccessMessage()
            if page.wrappedValue.back == .entry { host.rememberDevice = false }
            page.wrappedValue = page.wrappedValue.back
          } label: {
            Label(page.wrappedValue.backLabel,systemImage:"chevron.left")
          }.buttonStyle(GlassPill()).keyboardShortcut(.cancelAction).disabled(!host.ready)
        }.frame(maxWidth:.infinity,alignment:.leading)
          .transition(.lift(reduceMotion,y:12,blur:0))
        if page.wrappedValue == .phone {
          PhoneAccess(host:host).frame(width:compact ? 408 : 446)
            .transition(.lift(reduceMotion,y:18,blur:0))
        } else {
          AstraLogin(host:host,access:page).frame(width:compact ? 408 : 446)
            .transition(.lift(reduceMotion,y:18,blur:0))
        }
      }
    }
  }

  private var notices:some View {
    VStack(alignment:.leading,spacing:10) {
      if !host.status.isEmpty {
        // A status that ends in an ellipsis is work under way; anything else needs a look.
        let working = host.status.hasSuffix("…")
        HStack(alignment:.firstTextBaseline,spacing:10) {
          if working {
            ProgressView().controlSize(.small).accessibilityHidden(true)
          } else {
            Image(systemName:"exclamationmark.circle.fill").foregroundStyle(dawn)
              .symbolEffect(.bounce,value:reduceMotion ? "" : host.status).accessibilityHidden(true)
          }
          Text(host.status).font(.headline).fixedSize(horizontal:false,vertical:true)
            .contentTransition(.opacity)
        }.accessibilityElement(children:.combine)
      }
      if !host.pending.isEmpty {
        HStack(alignment:.firstTextBaseline,spacing:10) {
          Image(systemName:host.exportsUnreadable ? "exclamationmark.triangle.fill" : "arrow.triangle.2.circlepath")
            .foregroundStyle(host.exportsUnreadable ? dawn : pearl).accessibilityHidden(true)
          Text(host.pending).font(.callout).fixedSize(horizontal:false,vertical:true)
        }.accessibilityElement(children:.combine)
        if host.canExport {
          Button { host.exportPending() } label: {
            Label(host.exportsUnreadable ? "Export unreadable sync data" : "Export pending FIT",
              systemImage:"square.and.arrow.up")
          }.buttonStyle(GlassPill(compact:true)).padding(.leading,26)
        }
      }
    }.padding(16).frame(maxWidth:.infinity,alignment:.leading).astraGlass(22)
  }

  // MARK: Ride-first home: a sidebar, one hero and what's next beside it.
  //
  // Home fills the window at every size (HomeMetrics). The sidebar and the
  // column each offer several versions of themselves, fullest first, and
  // ViewThatFits takes the first that fits the height: nothing is cut off on a
  // small window and nothing is left empty on a large one.

  private func sideItem(_ item:RideDestination,online:Bool,scale s:CGFloat,roomy:Bool) -> some View {
    let available = item.available(online:online)
    let row:CGFloat = roomy ? 36 : 32
    return Button { host.launch(item) } label: {
      HStack(spacing:11*s) {
        Image(systemName:item.symbol).font(.system(size:14*s,weight:.semibold))
          .foregroundStyle(item == .ride ? mint : soft).frame(width:20*s)
        Text(item.label).font(.system(size:14*s,weight:.medium)).foregroundStyle(.white)
        Spacer(minLength:0)
      }.padding(.horizontal,10).frame(height:row*s).contentShape(Rectangle())
    }.buttonStyle(SidebarRow()).disabled(!available)
      .accessibilityLabel(item.label).accessibilityHint(available ? item.detail : "Sign in to join")
      .help(available ? item.detail : "Sign in to join")
  }

  private func sideTitle(_ title:String,scale s:CGFloat,roomy:Bool) -> some View {
    Text(title).font(.system(size:11*s,weight:.semibold)).foregroundStyle(soft.opacity(0.8))
      .padding(.horizontal,10).padding(.top,roomy ? 18 : 14).padding(.bottom,3)
      .accessibilityAddTraits(.isHeader)
  }

  /// A favourite route, one click from its ride setup, as in Ride options.
  private func sideFavorite(_ name:String,index:Int,scale s:CGFloat,roomy:Bool) -> some View {
    let row:CGFloat = roomy ? 36 : 32
    return Button { host.launch(option:"favorite",favorite:index) } label: {
      HStack(spacing:11*s) {
        Image(systemName:"star.fill").font(.system(size:11*s,weight:.semibold))
          .foregroundStyle(dawn).frame(width:20*s)
        Text(name).font(.system(size:14*s,weight:.medium)).foregroundStyle(.white)
          .lineLimit(1).truncationMode(.tail)
        Spacer(minLength:0)
      }.padding(.horizontal,10).frame(height:row*s).contentShape(Rectangle())
    }.buttonStyle(SidebarRow())
      .accessibilityLabel(name).accessibilityHint("Opens ride setup on this favourite route.")
      .help("Set up a ride on " + name)
  }

  private func sideSensor(_ role:SensorRole,scale s:CGFloat,roomy:Bool) -> some View {
    let link = paired[role]
    let integrated = role == .power && paired.powerViaTrainer
    let connected = link != nil || integrated
    let searching = host.pairing == role
    let name = link?.name ?? (integrated ? "Via trainer" : "Not paired")
    let row:CGFloat = roomy ? 44 : 28
    // A tap pairs. Disconnecting asks for the context menu, so a stray click mid-warm-up
    // never drops the trainer.
    return Button { if !connected { host.pair(role) } } label: {
      HStack(spacing:9*s) {
        Circle().fill(connected ? mint : soft.opacity(0.5)).frame(width:7*s,height:7*s)
          .shadow(color:mint.opacity(connected ? 0.7 : 0),radius:4)
          .modifier(Pop(trigger:connected,scale:1.9))
        if roomy {
          // Two lines where the sidebar has the height: the sensor's whole name fits.
          VStack(alignment:.leading,spacing:1) {
            Text(role.label).font(.system(size:13*s,weight:.medium)).foregroundStyle(.white)
            Text(name).font(.system(size:11.5*s,weight:.medium)).foregroundStyle(soft)
              .truncationMode(.middle)
          }.lineLimit(1)
          Spacer(minLength:4)
          Group {
            if searching {
              SearchingSymbol().accessibilityLabel("Pairing " + role.label)
            } else if !connected {
              Text("Pair").font(.system(size:12*s,weight:.semibold)).foregroundStyle(mint)
            }
          }.transition(.lift(reduceMotion,y:4,blur:3))
        } else {
          Text(role.label).font(.system(size:13*s,weight:.medium)).foregroundStyle(.white)
            .lineLimit(1).fixedSize().layoutPriority(1)
          Spacer(minLength:4)
          Group {
            if searching {
              SearchingSymbol().accessibilityLabel("Pairing " + role.label)
            } else {
              Text(link?.name ?? (integrated ? "Via trainer" : "Pair"))
                .font(.system(size:12*s,weight:.medium)).foregroundStyle(connected ? soft : mint)
                .lineLimit(1).truncationMode(.middle).frame(maxWidth:88*s,alignment:.trailing)
            }
          }.transition(.lift(reduceMotion,y:4,blur:3))
        }
      }.padding(.horizontal,8).frame(height:row*s).contentShape(Rectangle())
    }.buttonStyle(SidebarRow()).disabled(!host.ready).modifier(PairGate(pairs:!connected))
      .animation(Motion.fade(reduceMotion,Motion.snappy),value:searching)
      .animation(Motion.fade(reduceMotion,Motion.snappy),value:link?.name)
      .contextMenu {
        if link != nil { Button("Disconnect " + role.label) { host.pair(role) } }
        if integrated {
          Button("Pair a separate " + role.label.lowercased()) { host.pair(role) }.modifier(PairGate(pairs:true))
        }
      }
      .accessibilityLabel(role.label + (link.map { ", " + $0.name } ?? (integrated ? ", via trainer" : ", not paired")))
      // VoiceOver reaches the same choices as the context menu without opening it.
      .accessibilityActions {
        if link != nil { Button("Disconnect " + role.label) { host.pair(role) } }
        if integrated && BluetoothStatus.shared.canPair {
          Button("Pair a separate " + role.label.lowercased()) { host.pair(role) }
        }
      }
      .accessibilityHint(connected ? "Use the actions to disconnect or change." : "Pairs over Bluetooth.")
      .help(link.map { $0.name + ". Control-click to disconnect." } ??
        (integrated ? "Your smart trainer reports power. Control-click to pair a separate meter." : "Pair " + role.label))
  }

  private func sideSwitch(_ title:String,symbol:String,isOn:Binding<Bool>,help:String,scale s:CGFloat) -> some View {
    HStack {
      // The label flips the switch too, as in System Settings.
      HStack {
        Label(title,systemImage:symbol).font(.system(size:13*s,weight:.medium))
          .foregroundStyle(soft)
        Spacer(minLength:0)
      }.contentShape(Rectangle()).onTapGesture { isOn.wrappedValue.toggle() }
        .accessibilityHidden(true)
      Toggle(title,isOn:isOn).labelsHidden().toggleStyle(.switch)
        .controlSize(.mini).tint(mint)
    }.padding(.horizontal,10).frame(height:30*s)
      .help(help)
  }

  /// One version of the sidebar. `roomy` gives rows more height and sensors a
  /// second line; `pinned` is how many favourite routes it lists.
  private func sideColumn(online:Bool, standalone:Bool, scale s:CGFloat, roomy:Bool, pinned:Int, hint:Bool) -> some View {
    let favorites = passport?.favorites ?? []
    let shown = min(pinned,favorites.count)
    return VStack(alignment:.leading,spacing:1) {
      sideItem(.ride,online:online,scale:s,roomy:roomy)
      sideItem(.explore,online:online,scale:s,roomy:roomy)
      sideTitle("Compete",scale:s,roomy:roomy)
      sideItem(.race,online:online,scale:s,roomy:roomy)
      if !standalone { sideItem(.clubhouse,online:online,scale:s,roomy:roomy) }
      sideItem(.crossing,online:online,scale:s,roomy:roomy)
      sideTitle("You",scale:s,roomy:roomy)
      sideItem(.garage,online:online,scale:s,roomy:roomy)
      sideItem(.progress,online:online,scale:s,roomy:roomy)
      if shown > 0 {
        sideTitle("Favourites",scale:s,roomy:roomy)
        ForEach(0..<shown,id:\.self) { i in
          sideFavorite(favorites[i],index:i,scale:s,roomy:roomy)
        }
      } else if hint {
        sideTitle("Favourites",scale:s,roomy:roomy)
        Text("Choose Add to favourites on a route and it stays here.")
          .font(.system(size:12*s,weight:.medium)).foregroundStyle(soft.opacity(0.8))
          .fixedSize(horizontal:false,vertical:true)
          .padding(.horizontal,10).padding(.top,2)
      }
      Spacer(minLength:18)
      Divider().overlay(Color.white.opacity(0.08)).padding(.bottom,8)
      HStack(alignment:.firstTextBaseline,spacing:6) {
        Text("Devices").font(.system(size:11*s,weight:.semibold)).foregroundStyle(soft.opacity(0.8))
          .accessibilityAddTraits(.isHeader)
        Spacer(minLength:0)
        BluetoothHeader(compact:true)
      }.frame(height:18*s).padding(.horizontal,10).padding(.bottom,4)
      BluetoothNotice().padding(.horizontal,10).padding(.bottom,6)
      ForEach(SensorRole.allCases,id:\.rawValue) { role in
        sideSensor(role,scale:s,roomy:roomy).padding(.horizontal,2)
      }
      Button { host.launch(option:"checks") } label: {
        Label("Pre-ride check",systemImage:"checkmark.circle").font(.system(size:13*s,weight:.medium))
          .foregroundStyle(soft).frame(maxWidth:.infinity,alignment:.leading)
          .padding(.horizontal,8).frame(height:30*s).contentShape(Rectangle())
      }.buttonStyle(SidebarRow()).disabled(!host.ready).padding(.horizontal,2)
      if online {
        sideSwitch("Phone Companion",symbol:"iphone",isOn:$host.companion,
          help:"Share live directions and readings with your phone.",scale:s)
        if host.companion {
          // Switching it on says where to go next.
          Text(standalone ? "Open Companion at astra.inflite.ai with this Astra account." :
            "On your phone: Fitness → Settings → Astra → Open Companion.")
            .font(.system(size:11*s,weight:.medium)).foregroundStyle(pearl.opacity(0.9))
            .fixedSize(horizontal:false,vertical:true)
            .padding(.horizontal,10).padding(.bottom,4)
            .transition(.lift(reduceMotion,y:-4,blur:2))
        }
      } else {
        sideSwitch("Sync on sign-in",symbol:"arrow.triangle.2.circlepath",isOn:$host.autoSync,
          help:"Queue rides saved offline for Fitness when you sign back in.",scale:s)
      }
    }
  }

  /// The sidebar is as tall as the window and never scrolls with the page, so
  /// Devices is always in reach. Fullest version first; the last one scrolls
  /// within itself rather than run off the window.
  private func sidebar(online:Bool, standalone:Bool, m:HomeMetrics) -> some View {
    let s = m.scale
    let count = passport?.favorites.count ?? 0
    let inner = max(200,m.size.height - m.pad*2 - 24)
    return ViewThatFits(in:.vertical) {
      sideColumn(online:online,standalone:standalone,scale:s,roomy:true,pinned:min(count,5),hint:true)
      sideColumn(online:online,standalone:standalone,scale:s,roomy:true,pinned:min(count,3),hint:false)
      sideColumn(online:online,standalone:standalone,scale:s,roomy:false,pinned:min(count,2),hint:false)
      sideColumn(online:online,standalone:standalone,scale:s,roomy:false,pinned:0,hint:false)
      ScrollView {
        sideColumn(online:online,standalone:standalone,scale:s,roomy:false,pinned:0,hint:false)
      }
    }.frame(height:inner,alignment:.top)
      .padding(12).frame(width:m.sidebar)
      .astraSurface(20,fill:night.opacity(0.94))
      .animation(Motion.fade(reduceMotion,Motion.snappy),value:host.companion)
  }

  private func stat(_ value:String,_ unit:String,scale s:CGFloat) -> some View {
    HStack(alignment:.firstTextBaseline,spacing:4) {
      Text(value).font(.system(size:17*s,weight:.semibold,design:.rounded)).monospacedDigit()
        .contentTransition(.numericText())
      Text(unit).font(.system(size:15*s,weight:.medium)).foregroundStyle(soft)
    }
  }

  private func hero(online:Bool, scale s:CGFloat) -> some View {
    let p = passport
    let recent = p?.last
    let stage = p?.crossing.flatMap { $0.complete < $0.total ? $0 : nil }
    return VStack(alignment:.leading,spacing:14*s) {
      Spacer(minLength:0)
      Text(stage.map { "Next stage · Grand Crossing \($0.complete + 1)/\($0.total)" } ??
        (recent == nil ? "Your first ride" : "Ride again"))
        .font(.system(size:12*s,weight:.bold)).tracking(1.6).textCase(.uppercase).foregroundStyle(mint)
      Text(recent ?? "Ready to ride?")
        .font(.system(size:44*s,weight:.bold,design:.rounded)).tracking(-1.4)
        .lineLimit(2).minimumScaleFactor(0.7)
        .shadow(color:.black.opacity(0.5),radius:12,y:3)
        .accessibilityAddTraits(.isHeader)
      if let p, p.rides > 0 {
        HStack(spacing:22*s) {
          stat(p.distance.formatted(),p.imperial ? "mi ridden" : "km ridden",scale:s)
          stat(p.rides.formatted(),p.rides == 1 ? "ride" : "rides",scale:s)
          stat(p.peaks.formatted(),p.peaks == 1 ? "summit" : "summits",scale:s)
          Label(p.bike,systemImage:"bicycle").font(.system(size:15*s,weight:.medium)).foregroundStyle(soft)
        }.lineLimit(1).minimumScaleFactor(0.8).accessibilityElement(children:.combine)
          .animation(Motion.or(reduceMotion,Motion.smooth),value:p.distance)
          .transition(.lift(reduceMotion,y:8,blur:3))
      }
      // One row when it fits; otherwise Ride options drops below, then the
      // secondary actions stack. The mint button never wraps.
      ViewThatFits(in:.horizontal) {
        HStack(spacing:12*s) { rideNow(recent:recent,scale:s); setUp(scale:s); rideOptions(online:online,scale:s) }
        VStack(alignment:.leading,spacing:12*s) {
          HStack(spacing:12*s) { rideNow(recent:recent,scale:s); setUp(scale:s) }
          rideOptions(online:online,scale:s)
        }
        VStack(alignment:.leading,spacing:12*s) {
          rideNow(recent:recent,scale:s); setUp(scale:s); rideOptions(online:online,scale:s)
        }
      }
    }.padding(30*s).frame(maxWidth:.infinity,minHeight:430,alignment:.bottomLeading)
      .animation(Motion.fade(reduceMotion,Motion.smooth),value:recent)
      .background {
        ZStack(alignment:.bottom) {
          // The landscape keeps its proportions and is cropped to the hero,
          // whatever shape the window gives it.
          Color.clear.overlay { Skyline().aspectRatio(1.6,contentMode:.fill) }.clipped()
            .overlay { SkyLight(region:p?.region) }
          LinearGradient(colors:[.clear,night.opacity(0.35),night.opacity(0.92)],
            startPoint:.top,endPoint:.bottom)
        }.clipShape(RoundedRectangle(cornerRadius:22,style:.continuous))
      }
  }

  private func setUp(scale s:CGFloat) -> some View {
    Button("Set up ride…") { host.launch(.ride) }.buttonStyle(QuietButton(scale:s))
  }

  private func rideNow(recent:String?,scale s:CGFloat) -> some View {
    Button { host.launch(option:recent == nil ? "onboarding" : "quick") } label: {
      HStack(spacing:12*s) {
        Text(recent == nil ? "Start guided setup" : "Ride now")
        Text("⌘R").font(.system(size:11*s,weight:.bold,design:.rounded))
          .padding(.horizontal,6).padding(.vertical,3)
          .background(mintInk.opacity(0.12),in:RoundedRectangle(cornerRadius:5))
          .accessibilityHidden(true)
      }
    }.buttonStyle(MintButton(scale:s)).keyboardShortcut("r",modifiers:.command)
      .help(recent == nil ? "Set up your rider, bike and devices." :
        "Reuse your last setup. A recent solo ride can start once you pedal with a paired power source.")
  }

  private func rideOptions(online:Bool,scale s:CGFloat) -> some View {
    let p = passport
    return Menu {
      if let p, !p.favorites.isEmpty {
        Section("Favourite routes") {
          ForEach(p.favorites.indices,id:\.self) { i in
            Button(p.favorites[i]) { host.launch(option:"favorite",favorite:i) }
          }
        }
      }
      Button("Pre-ride check") { host.launch(option:"checks") }
      if online { Button("Route from phone") { host.launch(option:"handoff") } }
      if p?.last != nil { Button("Guided setup") { host.launch(option:"onboarding") } }
    } label: {
      HStack(spacing:8*s) {
        Image(systemName:"star").accessibilityHidden(true)
        Text("Ride options")
        Image(systemName:"chevron.down").font(.system(size:11*s,weight:.bold)).accessibilityHidden(true)
      }.font(.system(size:16*s,weight:.semibold,design:.rounded))
        .padding(.horizontal,18*s).frame(minHeight:52*s)
        .background(raised,in:Capsule(style:.circular))
    }.menuStyle(.borderlessButton).menuIndicator(.hidden).fixedSize()
      .accessibilityLabel("Ride options")
  }

  // MARK: The column: what's next, and this rider's riding at a glance.
  //
  // Every figure comes from the passport the ride page already keeps on this
  // Mac (RidePassport); nothing here asks the network for anything. A rider
  // with no saved rides sees the same cards with their starting state.

  private func cardTitle(_ title:String,symbol:String,tint:Color,trailing:String?,scale s:CGFloat) -> some View {
    HStack(spacing:8*s) {
      Image(systemName:symbol).font(.system(size:13*s,weight:.semibold)).foregroundStyle(tint)
        .frame(width:18*s).accessibilityHidden(true)
      Text(title).font(.system(size:15*s,weight:.semibold)).foregroundStyle(.white)
      Spacer(minLength:8)
      if let trailing {
        Text(trailing).font(.system(size:13*s,weight:.medium)).foregroundStyle(soft).monospacedDigit()
          .contentTransition(.numericText())
      }
    }.lineLimit(1)
  }

  private func crossingCard(scale s:CGFloat) -> some View {
    let item = RideDestination.crossing
    let crossing = passport?.crossing
    return Button { host.launch(item) } label: {
      VStack(alignment:.leading,spacing:10*s) {
        cardTitle(item.label,symbol:"flag",tint:item.light,trailing:crossing.map { "\($0.percent)%" },scale:s)
        ProgressView(value:Double(crossing?.percent ?? 0),total:100)
          .progressViewStyle(.linear).tint(dawn).accessibilityHidden(true)
        Text(crossing?.detail ?? item.detail).font(.system(size:13*s)).foregroundStyle(soft)
          .lineLimit(1).minimumScaleFactor(0.85)
      }.padding(16*s).frame(maxWidth:.infinity,alignment:.leading)
        .astraSurface(18).contentShape(Rectangle())
    }.buttonStyle(SoftPress()).accessibilityLabel(item.label)
      .accessibilityValue(crossing?.detail ?? item.detail)
      .help("Open your next Grand Crossing stage")
  }

  /// The next race: the Grand Tour stage this rider has reached.
  private func raceCard(scale s:CGFloat) -> some View {
    let item = RideDestination.race
    let tour = passport?.tour
    let finished = tour.map { $0.done >= $0.total } ?? false
    let headline = finished ? "Tour complete" : tour?.stage ?? "Race the Grand Tour"
    let detail = finished ? "All \(tour?.total ?? 5) stages saved"
      : tour?.kind ?? "Five stages against six virtual teams"
    return Button { host.launch(item) } label: {
      VStack(alignment:.leading,spacing:7*s) {
        cardTitle(item.detail,symbol:item.symbol,tint:item.light,
          trailing:tour.map { "Stage \(min($0.done + 1,$0.total)) of \($0.total)" },scale:s)
        Text(headline).font(.system(size:17*s,weight:.semibold,design:.rounded)).foregroundStyle(.white)
          .lineLimit(1).minimumScaleFactor(0.8)
        Text(detail).font(.system(size:13*s)).foregroundStyle(soft).lineLimit(1).minimumScaleFactor(0.85)
      }.padding(16*s).frame(maxWidth:.infinity,alignment:.leading)
        .astraSurface(18).contentShape(Rectangle())
    }.buttonStyle(SoftPress()).accessibilityLabel(item.detail)
      .accessibilityValue(headline + ", " + detail)
      .help("Open the Grand Tour")
  }

  /// The last seven days, and this week's community challenge.
  private func weekCard(scale s:CGFloat) -> some View {
    let p = passport
    let week = WeekStrip.days(p?.active ?? [])
    let ridden = week.filter { $0.ridden }.count
    let summary:String = ridden == 0 ? "No rides yet" : ridden == 1 ? "1 day ridden" : "\(ridden) days ridden"
    let far:String = p?.imperial == true ? "mi" : "km"
    return VStack(alignment:.leading,spacing:12*s) {
      // Read once: the strip of dots below says the same to the eye.
      cardTitle("Last 7 days",symbol:"calendar",tint:mint,trailing:summary,scale:s)
        .accessibilityElement(children:.combine)
      HStack(spacing:0) {
        ForEach(week) { day in
          VStack(spacing:6*s) {
            Text(day.letter).font(.system(size:11*s,weight:.semibold))
              .foregroundStyle(day.today ? Color.white : soft)
            Circle().fill(day.ridden ? mint : Color.white.opacity(0.08))
              .frame(width:20*s,height:20*s)
              .overlay {
                if day.today { Circle().strokeBorder(Color.white.opacity(0.75),lineWidth:1.5) }
              }
          }.frame(maxWidth:.infinity)
        }
      }.accessibilityHidden(true)
      if let weekly = p?.weekly {
        let medal:String = weekly.won ? "Medal earned" : "Ride it for this week’s medal"
        let line:String = "\(weekly.distance.formatted()) \(far) · " + medal
        HStack(spacing:8*s) {
          Image(systemName:"rosette").font(.system(size:14*s,weight:.semibold))
            .foregroundStyle(weekly.won ? dawn : soft).frame(width:18*s)
            .modifier(Pop(trigger:weekly.won,scale:1.5)).accessibilityHidden(true)
          VStack(alignment:.leading,spacing:1) {
            Text("This week’s challenge · " + weekly.title).font(.system(size:13*s,weight:.medium))
              .foregroundStyle(.white)
            Text(line)
              .font(.system(size:12*s)).foregroundStyle(weekly.won ? dawn : soft)
          }.lineLimit(1).minimumScaleFactor(0.85)
          Spacer(minLength:0)
        }.accessibilityElement(children:.combine)
      }
    }.padding(16*s).frame(maxWidth:.infinity,alignment:.leading).astraSurface(18)
  }

  private func yearTile(_ value:String,_ unit:String,_ caption:String,scale s:CGFloat) -> some View {
    VStack(spacing:2*s) {
      HStack(alignment:.firstTextBaseline,spacing:3) {
        Text(value).font(.system(size:18*s,weight:.semibold,design:.rounded)).monospacedDigit()
          .foregroundStyle(.white).contentTransition(.numericText())
        if !unit.isEmpty {
          Text(unit).font(.system(size:12*s,weight:.medium)).foregroundStyle(soft)
        }
      }.lineLimit(1).minimumScaleFactor(0.7)
      Text(caption).font(.system(size:11.5*s,weight:.medium)).foregroundStyle(soft).lineLimit(1)
    }.padding(.vertical,8*s).padding(.horizontal,4*s).frame(maxWidth:.infinity)
      .background(raised.opacity(0.6),in:RoundedRectangle(cornerRadius:12,style:.continuous))
      .accessibilityElement(children:.ignore).accessibilityLabel(caption)
      .accessibilityValue(unit.isEmpty ? value : value + " " + unit)
  }

  /// Days ridden in each month. The bars take whatever height the column has
  /// left over, so the card closes the column on any window.
  private func monthBars(_ months:[Int],scale s:CGFloat) -> some View {
    let calendar = WeekStrip.gregorian
    let symbols = calendar.veryShortMonthSymbols
    let current = calendar.component(.month,from:Date()) - 1
    let peak = CGFloat(max(1,months.max() ?? 1))
    let sum = months.reduce(0,+)
    let spoken:String = sum == 1 ? "1 day this year" : "\(sum) days this year"
    return HStack(alignment:.bottom,spacing:4*s) {
      ForEach(0..<12,id:\.self) { i in
        let days = months.indices.contains(i) ? months[i] : 0
        VStack(spacing:4*s) {
          ZStack(alignment:.bottom) {
            RoundedRectangle(cornerRadius:3,style:.continuous).fill(Color.white.opacity(0.06))
            RoundedRectangle(cornerRadius:3,style:.continuous).fill(i == current ? mint : mint.opacity(0.55))
              .scaleEffect(x:1,y:max(0.001,CGFloat(days)/peak),anchor:.bottom)
          }.frame(minHeight:36*s,maxHeight:.infinity)
          Text(symbols.indices.contains(i) ? symbols[i] : "").font(.system(size:10*s,weight:.semibold))
            .foregroundStyle(i == current ? Color.white : soft.opacity(0.8))
        }.frame(maxWidth:.infinity)
      }
    }.animation(Motion.or(reduceMotion,Motion.smooth),value:months)
      .accessibilityElement(children:.ignore).accessibilityLabel("Days ridden each month")
      .accessibilityValue(spoken)
  }

  /// This year on this Mac, as Progress shows it, and the all-time totals.
  private func yearCard(scale s:CGFloat) -> some View {
    let p = passport
    let year = p?.year
    let far = p?.imperial == true ? "mi" : "km"
    let high = p?.imperial == true ? "ft" : "m"
    let title:String = year.map { "Your \(String($0.year))" } ?? "Your riding year"
    let rides = p?.rides ?? 0
    let distance = p?.distance ?? 0
    let climbed:String = p?.gain.map { " · \($0.formatted()) \(high) up" } ?? ""
    let noun:String = rides == 1 ? "ride" : "rides"
    let allTime:String = "All time · \(rides.formatted()) \(noun) · \(distance.formatted()) \(far)" + climbed
    let total:String = rides == 0 ? "Totals start with your first saved ride." : allTime
    let spoken:String = year.map {
      "\($0.distance.formatted()) \(far), \($0.ascent.formatted()) \(high) climbed, \($0.days) active days, \($0.rides) rides"
    } ?? total
    return Button { host.launch(.progress) } label: {
      VStack(alignment:.leading,spacing:10*s) {
        cardTitle(title,symbol:RideDestination.progress.symbol,tint:RideDestination.progress.light,trailing:nil,scale:s)
        HStack(spacing:8*s) {
          yearTile((year?.distance ?? 0).formatted(),far,"Distance",scale:s)
          yearTile((year?.ascent ?? 0).formatted(),high,"Climbing",scale:s)
          yearTile((year?.days ?? 0).formatted(),"","Active days",scale:s)
        }
        HStack(spacing:8*s) {
          yearTile((year?.rides ?? 0).formatted(),"","Rides",scale:s)
          yearTile(year?.hours ?? "0.0","h","Hours",scale:s)
          yearTile((year?.longest ?? 0).formatted(),far,"Longest",scale:s)
        }
        monthBars(year?.months ?? [],scale:s)
        Text(total).font(.system(size:12*s)).foregroundStyle(soft).lineLimit(1).minimumScaleFactor(0.8)
      }.padding(16*s).frame(maxWidth:.infinity,maxHeight:.infinity,alignment:.topLeading)
        .astraSurface(18).contentShape(Rectangle())
    }.buttonStyle(SoftPress()).accessibilityLabel(title).accessibilityValue(spoken)
      .accessibilityHint("Opens Progress.")
      .help("Open Progress")
  }

  /// One version of the column. Grand Crossing is always in it; the year's
  /// card, where it is shown, stretches to the foot of the column.
  private func homeCards(scale s:CGFloat,race:Bool,week:Bool,year:Bool) -> some View {
    VStack(spacing:14*s) {
      if !host.status.isEmpty || !host.pending.isEmpty { notices.transition(.lift(reduceMotion)) }
      crossingCard(scale:s)
      if race { raceCard(scale:s) }
      if week { weekCard(scale:s) }
      if year { yearCard(scale:s) }
    }
  }

  private func homeColumn(m:HomeMetrics) -> some View {
    Group {
      if m.compact {
        // Under the hero on a narrow window, and scrolling with it.
        homeCards(scale:1,race:true,week:true,year:true)
      } else {
        // Beside the hero and exactly its height: as many cards as fit, and
        // the year's bars stretch to the foot of the column. A short window
        // keeps the year before the week, so the column still ends level
        // with the hero; the last two are for a column crowded by notices.
        ViewThatFits(in:.vertical) {
          homeCards(scale:m.scale,race:true,week:true,year:true)
          homeCards(scale:m.scale,race:false,week:true,year:true)
          homeCards(scale:m.scale,race:false,week:false,year:true)
          homeCards(scale:m.scale,race:false,week:true,year:false)
          ScrollView { homeCards(scale:m.scale,race:false,week:true,year:false) }
        }.frame(width:m.column,height:m.stage,alignment:.top)
      }
    }.animation(Motion.fade(reduceMotion,Motion.smooth),value:host.status)
      .animation(Motion.fade(reduceMotion,Motion.smooth),value:host.pending)
  }

  private func home(rider:String, online:Bool, standalone:Bool, m:HomeMetrics) -> some View {
    HStack(alignment:.top,spacing:m.gap) {
      sidebar(online:online,standalone:standalone,m:m)
      VStack(alignment:.leading,spacing:m.gap) {
        toolbar(rider,online:online,standalone:standalone,scale:m.scale).frame(height:m.bar)
        if m.compact {
          // Only this side scrolls: the sidebar and the toolbar stay put.
          ScrollView {
            VStack(alignment:.leading,spacing:m.gap) {
              hero(online:online,scale:1)
              homeColumn(m:m)
            }
          }
        } else {
          HStack(alignment:.top,spacing:m.gap) {
            hero(online:online,scale:m.scale).frame(height:m.stage)
            homeColumn(m:m)
          }
        }
      }.frame(maxWidth:.infinity,alignment:.topLeading)
    }.disabled(!host.ready)
      // The passport arrives a moment after sign-in and after every ride:
      // its figures and cards settle in rather than jump.
      .animation(Motion.fade(reduceMotion,Motion.smooth),value:passport?.rides)
  }

  func welcome(rider: String?, online: Bool, standalone: Bool = false,
               page:Binding<AstraAccess> = .constant(.entry)) -> some View {
    let signedIn = host.issuedRecoveryCode == nil && rider != nil && !(standalone && page.wrappedValue == .renew)
    return GeometryReader { box in
      let m = HomeMetrics(box.size)
      let compact = m.compact
      if signedIn, let rider {
        home(rider:rider,online:online,standalone:standalone,m:m)
          .padding(m.pad)
          .frame(width:box.size.width,height:box.size.height,alignment:.top)
          .background(night)
          .transition(reduceMotion ? .opacity : .opacity.combined(with:.scale(scale:0.985)))
      } else {
        ScrollView {
          VStack(alignment:.leading,spacing:18) {
            header(page.wrappedValue == .renew || host.issuedRecoveryCode != nil ? nil : rider,
              online:online,standalone:standalone).disabled(host.issuedRecoveryCode != nil)
            Spacer(minLength:compact ? 4 : 22)
            if let code = host.issuedRecoveryCode {
              AstraRecoveryReceipt(code:code) {
                page.wrappedValue = .entry
                host.dismissRecoveryCode()
              }.frame(maxWidth:.infinity)
                .transition(.lift(reduceMotion,y:24,blur:0))
            } else {
              accountAccess(page,compact:compact,scale:m.scale)
            }
          }
          .padding(.horizontal,compact ? 26 : 52)
          .padding(.top,24).padding(.bottom,compact ? 34 : 56)
          // The sign-in pages keep a measure, which widens with the window.
          .frame(maxWidth:1340*m.scale,minHeight:box.size.height)
          .frame(maxWidth:.infinity)
        }.transition(.opacity)
      }
    }
    .foregroundStyle(.white)
    .background {
      // Home is opaque: the landscape and its moving clouds are drawn only
      // where they can be seen, on the sign-in pages.
      if signedIn {
        night
      } else {
        Skyline().overlay { SkyLight(region:passport?.region) }.overlay {
          LinearGradient(colors:[.clear,.clear,ink.opacity(opaque ? 0.89 : 0.36),
            ink.opacity(opaque ? 1 : 0.31)],startPoint:.top,endPoint:.bottom)
        }
      }
    }.preferredColorScheme(.dark)
      .animation(Motion.fade(reduceMotion,Motion.smooth),value:page.wrappedValue)
      .animation(Motion.fade(reduceMotion,Motion.smooth),value:rider)
      .animation(Motion.fade(reduceMotion,Motion.smooth),value:host.issuedRecoveryCode)
      .onDisappear { sound.stop() }
  }

  var body: some View {
    ZStack {
      RideWindow(host:host).opacity(host.riding ? 1 : 0)
        .allowsHitTesting(host.riding).accessibilityHidden(!host.riding)
      if !host.riding {
        welcome(rider:host.rider, online:host.online, standalone:host.astraAccount,page:$access)
          .transition(.opacity)
      }
    }.animation(Motion.fade(reduceMotion,Motion.smooth),value:host.riding)
    .onChange(of:host.rider) { _,_ in
      sound.stop()
      access = .entry
    }.sheet(isPresented:$host.showingLogin) {
      VStack(spacing:0) {
        SignInHeader { host.cancelSignIn() }
        AccountSheet(browser:host.login)
      }.frame(minWidth:440,idealWidth:500,minHeight:460,idealHeight:615)
        .interactiveDismissDisabled()
    }
  }
}

/// The InFlite sign-in sheet's bar: where you are signing in, and the way out.
struct SignInHeader: View {
  let cancel: () -> Void
  var body: some View {
    HStack(spacing:10) {
      Image(nsImage:NSApplication.shared.applicationIconImage).resizable().frame(width:36,height:36)
        .accessibilityHidden(true)
      VStack(alignment:.leading,spacing:1) {
        Text("Sign in with InFlite").font(.title3.bold()).accessibilityAddTraits(.isHeader)
        Label("inflite.ai · secure connection",systemImage:"lock.fill")
          .font(.caption).foregroundStyle(pearl)
      }
      Spacer()
      Button("Cancel",action:cancel).buttonStyle(GlassPill(compact:true))
        .keyboardShortcut(.cancelAction).help("Close sign-in (Esc)")
    }.padding(14).foregroundStyle(.white).background(ink)
      .environment(\.colorScheme,.dark)
  }
}

// Devices: say plainly when Bluetooth cannot pair, and offer Pair again as
// soon as it can. Each view observes the status itself.
struct BluetoothHeader: View {
  @ObservedObject var status = BluetoothStatus.shared
  let compact: Bool
  var body: some View {
    let symbol = status.canPair ? "antenna.radiowaves.left.and.right" : "antenna.radiowaves.left.and.right.slash"
    // Neutral while Bluetooth can pair (or hasn't answered yet); orange only
    // when it can't. Sits on the Devices title's line; the notice below explains.
    Group {
      if compact {
        Image(systemName:symbol).font(.system(size:10,weight:.semibold))
          .foregroundStyle(status.canPair ? soft.opacity(0.8) : Color.orange)
          .help(status.detail ?? "Mac Bluetooth")
      } else {
        Label(status.summary,systemImage:symbol).font(.system(size:12,weight:.semibold))
          .foregroundStyle(status.canPair ? pearl : Color.orange)
      }
    }
    .fixedSize()
    .contentTransition(.symbolEffect(.replace))
    .accessibilityLabel(status.summary)
    .onAppear { if status === BluetoothStatus.shared { status.refresh() } }
    // Permission and power change in System Settings or Control Center.
    .onReceive(NotificationCenter.default.publisher(for:NSApplication.didBecomeActiveNotification)) { _ in
      if status === BluetoothStatus.shared { status.refresh() }
    }
  }
}

struct BluetoothNotice: View {
  @ObservedObject var status = BluetoothStatus.shared
  @Environment(\.accessibilityReduceMotion) private var reduce
  var body: some View {
    VStack(alignment:.leading,spacing:0) {
      if let detail = status.detail {
        VStack(alignment:.leading,spacing:6) {
          Label {
            Text(detail).font(.system(size:12,weight:.medium)).foregroundStyle(.white.opacity(0.9))
              .fixedSize(horizontal:false,vertical:true)
          } icon: {
            Image(systemName:status.availability == .resetting ? "arrow.triangle.2.circlepath" : "exclamationmark.triangle.fill")
              .font(.system(size:11,weight:.semibold)).foregroundStyle(Color.orange)
              .symbolEffect(.pulse,isActive:!reduce && status.availability == .resetting)
          }
          if status.availability == .denied {
            Button("Open Bluetooth Settings") { status.openPrivacySettings() }
              .buttonStyle(GlassPill(compact:true))
              .help("System Settings › Privacy & Security › Bluetooth")
          }
        }.padding(10).frame(maxWidth:.infinity,alignment:.leading)
          .background(Color.orange.opacity(0.1),in:RoundedRectangle(cornerRadius:12,style:.continuous))
          .transition(.lift(reduce,y:-6,blur:4))
      }
    }
    .animation(Motion.fade(reduce,Motion.smooth),value:status.availability)
  }
}

/// Searching for a sensor: the antenna fills in waves. A plain spinner when
/// Reduce Motion is on.
struct SearchingSymbol: View {
  @Environment(\.accessibilityReduceMotion) private var reduce
  var body: some View {
    if reduce {
      ProgressView().controlSize(.mini)
    } else {
      Image(systemName:"antenna.radiowaves.left.and.right")
        .font(.system(size:12,weight:.semibold)).foregroundStyle(mint)
        .symbolEffect(.variableColor.iterative.reversing,isActive:true)
    }
  }
}

// Pairing waits for Bluetooth. Disconnecting never does.
private struct PairGate: ViewModifier {
  @ObservedObject var status = BluetoothStatus.shared
  let pairs: Bool
  func body(content: Content) -> some View {
    content.disabled(pairs && !status.canPair)
  }
}
