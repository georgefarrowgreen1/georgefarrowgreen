import AppKit
import CoreFoundation
import Metal
import SceneKit
import simd
import SwiftUI

// One bounded local road span. The bridge sends only the paint phase,
// never a GPS point, road name or distance along a private course.
struct LaneSpan: Equatable {
  enum Style:Int { case bare, broken, doubleYellow, solid, warning, local, doubleWhite }
  let style:Style
  let reverse:Bool
  let phase:Float
  init?(_ word:Float) {
    guard word.isFinite,word >= 0,word < 14400,word.rounded() == word else { return nil }
    let code = Int(word)
    guard let kind = Style(rawValue:code & 7) else { return nil }
    let offset = code >> 4
    switch kind {
    case .bare: guard code == 0 else { return nil }
    case .local: guard offset < 400 else { return nil }
    case .broken,.warning: break
    default: guard offset == 0 else { return nil }
    }
    style = kind
    reverse = code & 8 != 0
    phase = Float(offset)/100
  }

  // Clip a continuous pattern to this mesh span. Reverse the phase with
  // travel so paint stays fixed to the tarmac after a U-turn.
  func dashes(_ emit:(Float,Float) -> Void) {
    let period:Float = style == .local ? 4 : 9
    let duty:Float = style == .local ? 0.57 : style == .warning ? 0.66 : 0.33
    let radius = period*duty*0.5
    for i in -1...1 {
      let offset = period*(Float(i)+0.5)-phase
      let mid = reverse ? -offset : offset
      let start = max(0,mid-radius)
      let end = min(4,mid+radius)
      if end > start { emit(start/4,end/4) }
    }
  }
}

// This feed is a bounded, read-only local-space snapshot of the ride. It
// cannot issue a trainer command, reveal a GPS track or advance the simulation.
struct ChasePacket {
  // Custom paint is an exact 24-bit sRGB value. Decode outside the
  // actor rows so older ride engines still render their original kits.
  struct Bike: Equatable {
    let rgb, frame, rim: Int
    static let standard = Bike(rgb:-1,frame:0,rim:0)
    var aero: Bool { frame == 1 || frame == 3 }
    // Match the shared rider shader, including the high-contrast Lagoon paint.
    static func lettering(on paint: Int) -> Int {
      let r = paint >> 16, g = (paint >> 8) & 255, b = paint & 255
      if g >= 179 && b >= 159 && r <= 130 { return 0xff1385 }
      return 25*r+65*g+10*b > 68*255 ? 0x091019 : 0xf7fcff
    }
  }
  let bike: Bike
  let paint: [LaneSpan]
  let road: [Float], actors: [[Float]], light: [Float]
  let gaze, hands, flex: [SIMD2<Float>]
  // Sky colour, local sun vector, mist, forest, fields and sand. The
  // optional skyline is a 64-byte angular silhouette, never GPS data.
  let air: [Float]
  let turn: Float
  let ridge: [UInt8]?
  let metres: Float, wet: Float, snow: Bool, gravel: Bool
  let view: [Float]
  static func headOrientation(_ gaze: SIMD2<Float>, torso: Float, lean: Float) -> simd_quatf {
    let upright = simd_quatf(angle:torso,axis:across)
    let turn = simd_quatf(angle:-gaze.x,axis:up)
    let nod = simd_quatf(angle:-0.094-gaze.y,axis:across)
    let level = simd_quatf(angle:min(0.15,max(-0.15,0.38*lean)),axis:along)
    return upright * turn * nod * level
  }
  static func handPosition(_ signal: SIMD2<Float>, shoulder: SIMD3<Float>, side: Float) -> SIMD3<Float> {
    let grip = SIMD3<Float>(side*0.21,0.871,-0.486)
    let reach = max(0,side*signal.x)
    let aim = SIMD3<Float>(side*(0.57-0.26*signal.y),-0.131-0.36*signal.y,-0.035)
    return grip+(shoulder+aim-grip)*reach
  }
  init?(_ packet: [String: Any]) {
    func values(_ raw: Any?, _ count: Int, _ limit: Float) -> [Float]? {
      guard let words = raw as? [NSNumber], words.count == count else { return nil }
      let row = words.map { $0.floatValue }
      return row.allSatisfy { $0.isFinite && abs($0) <= limit } ? row : nil
    }
    typealias C = Contract.Chase
    guard let track = values(packet["road"], C.roadPoints * C.roadStride, C.roadLimit),
      let illumination = values(packet["light"], C.lightCount, C.lightLimit),
      let distance = (packet["metres"] as? NSNumber)?.floatValue, C.metres.contains(distance),
      let rain = (packet["wet"] as? NSNumber)?.floatValue, (0...1).contains(rain),
      let rows = packet["actors"] as? [Any], C.actors.contains(rows.count)
    else { return nil }
    if let raw = packet["air"] {
      guard let words = raw as? [NSNumber], words.count == C.airCount,
            words.allSatisfy({ CFGetTypeID($0) != CFBooleanGetTypeID() }),
            let sky = values(words,C.airCount,C.airLimit),
            C.airUnit.allSatisfy({ (0...1).contains(sky[$0]) })
      else { return nil }
      air = sky
    } else { air = [0.16,0.44,0.74,-0.6,1,0.5,0,0.55,0,0] }
    if let raw = packet["turn"] {
      guard let word = raw as? NSNumber, CFGetTypeID(word) != CFBooleanGetTypeID(),
            abs(word.doubleValue) <= Double.pi else { return nil }
      turn = word.floatValue
    } else { turn = 0 }
    if let raw = packet["ridge"] {
      guard let words = raw as? [NSNumber], words.count == C.ridge,
            words.allSatisfy({ CFGetTypeID($0) != CFBooleanGetTypeID() }) else { return nil }
      let heights = words.compactMap { UInt8(exactly:$0.doubleValue) }
      guard heights.count == C.ridge else { return nil }
      ridge = heights
    } else { ridge = nil }
    if let raw = packet["flex"] {
      guard let words = raw as? [NSNumber], words.count == 2 * rows.count,
            words.allSatisfy({ CFGetTypeID($0) != CFBooleanGetTypeID() }) else { return nil }
      var pairs: [SIMD2<Float>] = []
      for i in rows.indices {
        let length = words[i*2].doubleValue, flick = words[i*2+1].doubleValue
        guard C.flexLength.contains(length), abs(flick) <= C.flexFlick else { return nil }
        pairs.append(SIMD2<Float>(Float(length/1000),Float(flick)))
      }
      flex = pairs
    } else { flex = Array(repeating:SIMD2<Float>(0.17,0),count:rows.count) }
    if let raw = packet["bike"] {
      guard let words = raw as? [NSNumber], words.count == 3 else { return nil }
      let bounds = C.bike
      for (i,word) in words.enumerated() {
        guard CFGetTypeID(word) != CFBooleanGetTypeID(),
              let value = Int(exactly:word.doubleValue), bounds[i].contains(value) else { return nil }
      }
      bike = Bike(rgb:words[0].intValue,frame:words[1].intValue,rim:words[2].intValue)
    } else { bike = .standard }
    if let raw = packet["view"] {
      guard let controls = values(raw,3,2), C.viewDistance.contains(controls[0]),
            C.viewHeight.contains(controls[1]), C.viewComfort.contains(controls[2]) else { return nil }
      view = controls
    } else { view = [0,0,0] }
    var people: [[Float]] = []
    for row in rows {
      guard let point = values(row, C.actorFields, C.actorLimit) else { return nil }
      people.append(point)
    }
    if let raw = packet["gaze"] {
      guard let words = raw as? [NSNumber], words.count == rows.count * 2,
            words.allSatisfy({ CFGetTypeID($0) != CFBooleanGetTypeID() }) else { return nil }
      var angles: [SIMD2<Float>] = []
      angles.reserveCapacity(rows.count)
      for i in rows.indices {
        let yaw = words[2*i].doubleValue, pitch = words[2*i+1].doubleValue
        guard abs(yaw) <= C.gazeYaw, abs(pitch) <= C.gazePitch else { return nil }
        angles.append(SIMD2<Float>(Float(yaw),Float(pitch)))
      }
      gaze = angles
    } else {
      // Older World bundles supplied only the body and crank pose.
      gaze = Array(repeating:.zero,count:rows.count)
    }
    if let raw = packet["hands"] {
      guard let words = raw as? [NSNumber], words.count == rows.count * 2,
            words.allSatisfy({ CFGetTypeID($0) != CFBooleanGetTypeID() }) else { return nil }
      var moves: [SIMD2<Float>] = []
      moves.reserveCapacity(rows.count)
      for i in rows.indices {
        let reach = words[2*i].doubleValue, lower = words[2*i+1].doubleValue
        guard abs(reach) <= 1, (0...1).contains(lower) else { return nil }
        moves.append(SIMD2<Float>(Float(reach),Float(lower)))
      }
      hands = moves
    } else { hands = Array(repeating:.zero,count:rows.count) }
    if let raw = packet["paint"] {
      guard let words = values(raw,C.paintCount,C.paintLimit) else { return nil }
      let parsed = words.compactMap { LaneSpan($0) }
      guard parsed.count == C.paintCount else { return nil }
      paint = parsed
    } else {
      // Earlier World bundles only described the current surface.
      let fallback:Float = packet["gravel"] as? Bool == true ? 0 : 3
      guard let span = LaneSpan(fallback) else { return nil }
      paint = Array(repeating:span,count:C.paintCount)
    }
    road = track
    actors = people
    light = illumination
    wet = rain
    metres = distance
    snow = packet["snow"] as? Bool ?? false
    gravel = packet["gravel"] as? Bool ?? false
  }
}

private typealias V3 = SIMD3<Float>
private let up = V3(0, 1, 0), across = V3(1, 0, 0), along = V3(0, 0, 1)
private func tint(_ rgb: Int) -> NSColor {
  NSColor(srgbRed: CGFloat(rgb >> 16) / 255, green: CGFloat((rgb >> 8) & 255) / 255,
    blue: CGFloat(rgb & 255) / 255, alpha: 1)
}

private func material(_ rgb: Int) -> SCNMaterial {
  let paint = SCNMaterial()
  paint.diffuse.contents = tint(rgb)
  paint.lightingModel = .lambert
  return paint
}

@discardableResult
private func part(_ parent: SCNNode, _ shape: SCNGeometry, _ paint: SCNMaterial,
                  _ centre: V3 = .zero) -> SCNNode {
  shape.materials = [paint]
  let node = SCNNode(geometry:shape)
  node.simdPosition = centre
  parent.addChildNode(node)
  return node
}

private func roundPart(_ parent: SCNNode, _ paint: SCNMaterial, _ centre: V3, _ size: V3) -> SCNNode {
  let sphere = SCNSphere(radius:1)
  sphere.segmentCount = 14
  let node = part(parent,sphere,paint,centre)
  node.simdScale = size
  return node
}

private func segment(_ node: SCNNode, _ a: V3, _ b: V3) {
  let direction = b - a
  let length = max(0.001,simd_length(direction))
  node.simdScale = V3(1,length,1)
  node.simdPosition = (a+b)*0.5
  node.simdOrientation = simd_quatf(from:up,to:direction / length)
}

@discardableResult
private func tube(_ parent: SCNNode, _ paint: SCNMaterial, _ width: CGFloat, _ a: V3, _ b: V3) -> SCNNode {
  let shape = SCNCylinder(radius:width,height:1)
  shape.radialSegmentCount = 9
  let rod = part(parent,shape,paint)
  segment(rod,a,b)
  return rod
}

// A ring describes the section height, half-width, depth and offset from
// the spine in metres. Normals follow both the contour and its changing
// section. The geometry stays resident as the joint transforms animate.
private typealias RiderSection = (Float, Float, Float, Float)
@discardableResult
private func contour(_ parent: SCNNode, _ paint: SCNMaterial, _ sections: [RiderSection],
                     _ sides: Int) -> SCNNode {
  var positions: [SCNVector3] = [], normals: [SCNVector3] = []
  var triangles: [UInt16] = []
  func vector(_ p: V3) -> SCNVector3 {
    SCNVector3(CGFloat(p.x),CGFloat(p.y),CGFloat(p.z))
  }
  for j in sections.indices {
    for i in 0..<sides {
      let angle = Float(i)*2*Float.pi/Float(sides)
      let c = cos(angle), s = sin(angle)
      func point(_ row: RiderSection) -> V3 { V3(c*row.1,row.0,s*row.2+row.3) }
      let axial = point(sections[min(j+1,sections.count-1)]) - point(sections[max(0,j-1)])
      let tangent = V3(-s*sections[j].1,0,c*sections[j].2)
      positions.append(vector(point(sections[j])))
      normals.append(vector(simd_normalize(simd_cross(axial,tangent))))
      if j > 0 {
        let a = UInt16((j-1)*sides+i), b = UInt16((j-1)*sides+(i+1)%sides)
        let c0 = a+UInt16(sides), d = b+UInt16(sides)
        triangles.append(contentsOf:[a,c0,b,b,c0,d])
      }
    }
  }
  let end = UInt16((sections.count-1)*sides)
  for i in 1..<(sides-1) {
    let a = UInt16(i), b = a+1
    triangles.append(contentsOf:[0,a,b,end,end+b,end+a])
  }
  let surface = SCNGeometryElement(indices:triangles,primitiveType:.triangles)
  let geometry = SCNGeometry(sources:[SCNGeometrySource(vertices:positions),
    SCNGeometrySource(normals:normals)],elements:[surface])
  return part(parent,geometry,paint)
}

// Project an elbow or knee toward its preferred bend plane. The ends of
// the two links stay on the bars and the cleats even when standing.
private func hinge(_ a: V3, _ b: V3, _ pole: V3, _ upper: Float, _ lower: Float) -> V3 {
  let length = max(0.001,simd_length(b-a))
  let axis = (b-a)/length
  let alongAxis = (upper*upper-lower*lower+length*length)/(2*length)
  let bend = pole-axis*simd_dot(pole,axis)
  let offset = sqrt(max(0,upper*upper-alongAxis*alongAxis))/max(0.001,simd_length(bend))
  return a+axis*alongAxis+bend*offset
}

private final class CyclistRig {
  private static let colours = [0xff410f,0x10b7b2,0x8552eb,0xf4bd22,0x1f80ff,0xf42e5d,
                                 0x202534,0xd6f523,0xe3ecfd,0x0891da]
  private static let skin = [0xcd8352,0x6e3a22,0xdb9e78,0xa25836,0x4d281c,0xba7943]
  let root = SCNNode()
  private let body = SCNNode()
  private let head = SCNNode()
  private let ring = SCNNode()
  private let carbon = material(0x101421), alloy = material(0x697684), white = material(0xf5fafa)
  private let jersey = material(0xff410f), frame = material(0xff410f), complexion = material(0xcd8352)
  private var palette: [Int] = []
  private var wheels: [SCNNode] = []
  private let aeroFrame = SCNNode(), roadFrame = SCNNode()
  private let branding = material(0xf7fcff)
  private var deepRims: [SCNNode] = []
  private var rearDisc: SCNNode?
  private var appearance: ChasePacket.Bike?
  private struct Side {
    let direction: Float
    let thigh, knee, calf, sock, shoe, crank, sleeve, upper, lower: SCNNode
    let glove: SCNNode?
  }
  private var sides: [Side] = []

  @MainActor init(detailed: Bool, local: Bool) {
    // A smooth clear coat on lacquer and a narrower highlight on metal.
    for paint in [alloy,frame,carbon] {
      paint.lightingModel = .blinn
      paint.specular.contents = NSColor(white:paint === alloy ? 0.62 : 0.24,alpha:1)
      paint.shininess = paint === alloy ? 0.81 : 0.48
    }
    let front = V3(0,0.342,-0.52), back = V3(0,0.342,0.49)
    let seat = V3(0,0.91,0.115), bracket = V3(0,0.285,0), stem = V3(0,0.785,-0.385)
    // Two fixed strings, tessellated once. The wheel instances share a
    // geometry and material and never depend on a rider-supplied name.
    func wordmark(_ paint: SCNMaterial, _ scale: Float) -> SCNNode {
      let lettering = SCNText(string:"ASTRA",extrusionDepth:0)
      lettering.font = NSFont.systemFont(ofSize:24,weight:.black)
      lettering.flatness = 0.4
      lettering.materials = [paint]
      let (lo,hi) = lettering.boundingBox
      let node = SCNNode(geometry:lettering)
      node.pivot = SCNMatrix4MakeTranslation((lo.x+hi.x)/2,(lo.y+hi.y)/2,0)
      node.simdScale = V3(repeating:scale)
      node.castsShadow = false
      return node
    }
    let rimMark = local ? wordmark(white,0.0015) : nil
    for hub in [front,back] {
      let rim = SCNTorus(ringRadius:0.324,pipeRadius:0.018)
      rim.ringSegmentCount = 48
      rim.pipeSegmentCount = 8
      let wheel = SCNNode()
      wheel.simdPosition = hub
      root.addChildNode(wheel)
      part(wheel,rim,carbon).simdOrientation = simd_quatf(angle:.pi/2,axis:along)
      let pairs = detailed ? 11 : 6
      // Build these once on the local bike only. Each sidewall and its
      // white flashes rotate in wheel space, independently of the pedals.
      if let rimMark {
        let deep = SCNNode()
        deep.name = "Astra deep rim"
        wheel.addChildNode(deep)
        deepRims.append(deep)
        let profile = SCNTube(innerRadius:0.262,outerRadius:0.32,height:0.024)
        profile.radialSegmentCount = 48
        part(deep,profile,carbon).simdOrientation = simd_quatf(angle:.pi/2,axis:along)
        for i in 0..<3 {
          let phase = Float(i)*2*Float.pi/3
          let turn = simd_quatf(angle:phase,axis:across)
          for side:Float in [-1,1] {
            let logo = rimMark.clone()
            logo.simdPosition = turn.act(up)*0.288+across*(side*0.0128)
            logo.simdOrientation = turn*simd_quatf(angle:side*Float.pi/2,axis:up)
            deep.addChildNode(logo)
          }
        }
        if hub.z > 0 {
          let disc = SCNCylinder(radius:0.267,height:0.012)
          disc.radialSegmentCount = 48
          let cover = part(deep,disc,carbon)
          cover.simdOrientation = simd_quatf(angle:.pi/2,axis:along)
          rearDisc = cover
        }
      }
      if detailed {
        let rotor = SCNTorus(ringRadius:0.071,pipeRadius:0.006)
        rotor.ringSegmentCount = 20
        part(wheel,rotor,alloy,V3(-0.042,0,0)).simdOrientation = simd_quatf(angle:.pi/2,axis:along)
        tube(wheel,carbon,0.015,V3(-0.054,0,0),V3(0.054,0,0))
        _ = roundPart(wheel,white,V3(0,0.306,0),V3(0.016,0.011,0.031))
      }
      for i in 0..<pairs {
        let ray = simd_quatf(angle:Float(i) * .pi / Float(pairs),axis:across).act(up)*0.315
        tube(wheel,alloy,0.002,-ray,ray)
      }
      wheels.append(wheel)
    }
    root.addChildNode(roadFrame)
    tube(roadFrame,frame,0.023,back,bracket)
    tube(roadFrame,frame,0.021,back,seat)
    tube(roadFrame,carbon,0.02,seat,bracket)
    tube(roadFrame,frame,0.03,stem,bracket)
    if local {
      root.addChildNode(aeroFrame)
      // One continuous moulded shell. Work in millimetres so that the
      // path tessellator resolves the small radii at each junction.
      let hull = NSBezierPath()
      hull.flatness = 0.28
      hull.windingRule = .evenOdd
      hull.move(to:NSPoint(x:-122,y:752))
      hull.curve(to:NSPoint(x:-86,y:792),controlPoint1:NSPoint(x:-130,y:788),controlPoint2:NSPoint(x:-121,y:792))
      hull.line(to:NSPoint(x:381,y:811))
      hull.curve(to:NSPoint(x:416,y:786),controlPoint1:NSPoint(x:410,y:813),controlPoint2:NSPoint(x:410,y:807))
      hull.line(to:NSPoint(x:444,y:693))
      hull.curve(to:NSPoint(x:396,y:687),controlPoint1:NSPoint(x:449,y:676),controlPoint2:NSPoint(x:417,y:693))
      hull.curve(to:NSPoint(x:336,y:642),controlPoint1:NSPoint(x:370,y:680),controlPoint2:NSPoint(x:357,y:670))
      hull.line(to:NSPoint(x:43,y:260))
      hull.curve(to:NSPoint(x:-42,y:295),controlPoint1:NSPoint(x:16,y:224),controlPoint2:NSPoint(x:-36,y:241))
      hull.close()
      // Reverse the winding for the rounded opening inside the triangle.
      hull.move(to:NSPoint(x:-49,y:699))
      hull.line(to:NSPoint(x:0,y:438))
      hull.curve(to:NSPoint(x:56,y:436),controlPoint1:NSPoint(x:7,y:396),controlPoint2:NSPoint(x:32,y:405))
      hull.line(to:NSPoint(x:265,y:699))
      hull.curve(to:NSPoint(x:234,y:758),controlPoint1:NSPoint(x:296,y:738),controlPoint2:NSPoint(x:278,y:760))
      hull.line(to:NSPoint(x:-11,y:748))
      hull.curve(to:NSPoint(x:-49,y:699),controlPoint1:NSPoint(x:-42,y:746),controlPoint2:NSPoint(x:-56,y:734))
      hull.close()
      let shell = SCNShape(path:hull,extrusionDepth:52)
      shell.chamferRadius = 9
      let (low,high) = shell.boundingBox
      let centre = Float(low.z+high.z)*0.0005
      let main = part(aeroFrame,shell,frame,V3(-centre,0,0))
      main.name = "Astra aero shell"
      main.simdScale = V3(repeating:0.001)
      main.simdOrientation = simd_quatf(angle:.pi/2,axis:up)
      let junction = V3(0,0.77,0.092)
      let drop = V3(0,0.665,0.071)
      for side: Float in [-1,1] {
        let axle = back+across*(side*0.056)
        tube(aeroFrame,frame,0.014,axle,bracket+across*(side*0.035))
        tube(aeroFrame,frame,0.012,axle,drop+across*(side*0.018))
        _ = roundPart(aeroFrame,frame,axle,V3(0.016,0.021,0.024))
        let crown = V3(side*0.026,0.691,-0.412)
        let blade = tube(aeroFrame,frame,0.014,crown,front+across*(side*0.046))
        blade.simdScale.z = 1.51
        _ = roundPart(aeroFrame,frame,crown,V3(0.017,0.024,0.031))
      }
      tube(aeroFrame,carbon,0.016,junction,seat).simdScale.z = 1.64
      tube(aeroFrame,carbon,0.024,stem,V3(0,0.84,-0.48)).simdScale.x = 1.25
      part(aeroFrame,SCNBox(width:0.43,height:0.028,length:0.055,chamferRadius:0.012),carbon,V3(0,0.84,-0.48))
      // Sweep the bar around the hoods into a single rounded drop.
      // Both hoods stay at the same contact points as the hands.
      let bend = NSBezierPath()
      bend.flatness = 0.18
      bend.move(to:NSPoint(x:456,y:854))
      bend.curve(to:NSPoint(x:542,y:788),controlPoint1:NSPoint(x:519,y:854),controlPoint2:NSPoint(x:542,y:836))
      bend.curve(to:NSPoint(x:408,y:681),controlPoint1:NSPoint(x:542,y:700),controlPoint2:NSPoint(x:462,y:692))
      bend.line(to:NSPoint(x:402,y:712))
      bend.curve(to:NSPoint(x:509,y:788),controlPoint1:NSPoint(x:460,y:722),controlPoint2:NSPoint(x:509,y:726))
      bend.curve(to:NSPoint(x:456,y:823),controlPoint1:NSPoint(x:509,y:819),controlPoint2:NSPoint(x:496,y:823))
      bend.close()
      let handle = SCNShape(path:bend,extrusionDepth:34)
      handle.chamferRadius = 12
      for side:Float in [-1,1] {
        let dropBar = part(root,handle,carbon,V3(side*0.21,0,0))
        dropBar.simdScale = V3(repeating:0.001)
        dropBar.simdOrientation = simd_quatf(angle:.pi/2,axis:up)
      }
      let decal = wordmark(branding,0.0033)
      let run = atan2(stem.y-bracket.y,bracket.z-stem.z)
      for side: Float in [-1,1] {
        let label = decal.clone()
        label.simdPosition = (stem+bracket)*0.5+across*(side*0.0266)
        label.simdOrientation = simd_quatf(angle:side*Float.pi/2,axis:up)*simd_quatf(angle:side*run,axis:along)
        aeroFrame.addChildNode(label)
      }
    }
    tube(roadFrame,frame,0.024,stem,V3(0,0.77,0.092))
    tube(roadFrame,frame,0.021,stem,front)
    tube(roadFrame,carbon,0.018,stem,V3(0,0.84,-0.48))
    tube(roadFrame,carbon,0.019,V3(-0.22,0.84,-0.48),V3(0.22,0.84,-0.48))
    _ = roundPart(root,carbon,seat,V3(0.091,0.03,0.135))
    _ = roundPart(root,material(0xf74330),V3(0,0.84,0.147),V3(0.021,0.031,0.012))
    // Keep the extra hardware on the nearest three bikes. Chainring
    // rotation follows crank phase independently of the coasting cassette.
    if detailed {
      let plate = SCNTorus(ringRadius:0.096,pipeRadius:0.009)
      plate.ringSegmentCount = 30
      ring.simdPosition = bracket+V3(0.076,0,0)
      root.addChildNode(ring)
      part(ring,plate,alloy).simdOrientation = simd_quatf(angle:.pi/2,axis:along)
      for i in 0..<5 {
        let ray = simd_quatf(angle:Float(i) * 2 * .pi/5,axis:across).act(up)
        tube(ring,carbon,0.008,.zero,ray*0.096)
      }
      let cassette = back+V3(0.065,0,0)
      let pulley = cassette+V3(0,-0.129,0.017)
      tube(root,alloy,0.048,cassette-V3(0.018,0,0),cassette+V3(0.009,0,0))
      tube(root,carbon,0.011,cassette,pulley)
      tube(root,alloy,0.004,cassette+up*0.047,ring.simdPosition+up*0.096)
      tube(root,alloy,0.004,pulley,ring.simdPosition-up*0.096)
      tube(roadFrame,white,0.035,V3(0,0.376,-0.069),V3(0,0.516,-0.185))
      tube(roadFrame,carbon,0.031,V3(0,0.516,-0.185),V3(0,0.533,-0.199))
      if local {
        for axis in [V3(0,0.79,-0.613), V3(0,0.985,0.172)] {
          let base = axis.z < 0 ? V3(0,0.564,-0.099) : V3(0,0.45,-0.04)
          let neck = base+axis*0.159
          tube(aeroFrame,carbon,0.035,base,neck)
          tube(aeroFrame,carbon,0.027,neck,neck+axis*0.033)
          tube(aeroFrame,alloy,0.031,neck,neck+axis*0.006)
        }
      }
      part(root,SCNBox(width:0.068,height:0.017,length:0.092,chamferRadius:0.007),carbon,V3(0,0.86,-0.518))
      for d:Float in [-1,1] {
        // The hoods stay fixed when the rider lifts a hand.
        let hood = part(root,SCNBox(width:0.039,height:0.072,length:0.08,chamferRadius:0.018),
          carbon,V3(d*0.21,0.859,-0.507))
        hood.simdOrientation = simd_quatf(angle:-0.47,axis:across)
        tube(root,carbon,0.008,V3(d*0.21,0.84,-0.527),V3(d*0.21,0.749,-0.558))
      }
    }
    root.addChildNode(body)
    buildTorso(detailed)
    for side: Float in [-1,1] {
      let bar = V3(side*0.21,0.84,-0.48)
      if !local {
        tube(roadFrame,carbon,0.017,bar,bar+V3(0,-0.08,-0.035))
        tube(roadFrame,carbon,0.017,bar+V3(0,-0.08,-0.035),bar+V3(0,-0.14,0.072))
      }
      sides.append(buildSide(side,detailed))
    }
  }

  private func buildTorso(_ detailed: Bool) {
    let n = detailed ? 20 : 10
    // Keep the technical fabric's response wider and softer than the
    // helmet and sunglasses as the rider passes through side light.
    jersey.lightingModel = .blinn
    jersey.specular.contents = NSColor(white:0.09,alpha:1)
    jersey.shininess = 0.13
    let shell = material(0xf5f7fb)
    shell.lightingModel = .blinn
    shell.specular.contents = NSColor(white:0.45,alpha:1)
    shell.shininess = 0.7
    // Sit bones, waist and lumbar curve. The shoulder line tapers into
    // the collar, with the sleeve caps embedded just under the surface.
    contour(body,carbon,[
      (-0.105,0.071,0.047,0.003),(-0.076,0.116,0.072,0.002),
      (-0.031,0.14,0.088,0.003),(0.023,0.148,0.097,0),
      (0.078,0.144,0.104,-0.001),(0.126,0.141,0.106,-0.004)],n)
    contour(body,jersey,[
      (0.101,0.145,0.112,-0.005),(0.145,0.142,0.111,-0.004),
      (0.218,0.138,0.105,0.002),(0.325,0.156,0.114,0.012),
      (0.405,0.177,0.116,0.015),(0.466,0.19,0.106,0.016),
      (0.492,0.181,0.098,0.013),(0.529,0.115,0.079,0.013),
      (0.551,0.073,0.069,0.01)],n)
    contour(body,complexion,[
      (0.537,0.068,0.062,0.013),(0.578,0.063,0.06,0.027),
      (0.632,0.067,0.067,0.052)],n)
    if detailed {
      tube(body,white,0.004,V3(-0.051,0.263,0.119),V3(0.051,0.263,0.119))
      tube(body,white,0.003,V3(-0.034,0.28,0.123),V3(0.034,0.28,0.123))
    }
    body.addChildNode(head)
    head.simdPosition = V3(0,0.676,0.065)
    contour(head,complexion,[
      (-0.119,0.027,0.033,-0.046),(-0.093,0.056,0.067,-0.032),
      (-0.051,0.072,0.092,-0.008),(-0.013,0.082,0.101,0.002),
      (0.038,0.085,0.109,0.006),(0.075,0.069,0.087,0.008)],n)
    contour(head,carbon,[(0.017,0.09,0.116,0.014),(0.051,0.105,0.127,0.012)],n)
    contour(head,shell,[
      (0.036,0.105,0.145,0.021),(0.057,0.111,0.154,0.025),
      (0.091,0.105,0.14,0.022),(0.122,0.086,0.104,0.014),
      (0.14,0.057,0.074,0.009),(0.15,0.018,0.037,0.005)],n)
    if detailed {
      let lenses = material(0x193450)
      lenses.lightingModel = .blinn
      lenses.specular.contents = tint(0x96cee4)
      lenses.shininess = 0.72
      _ = roundPart(head,lenses,V3(0,-0.003,-0.079),V3(0.094,0.033,0.042))
      _ = roundPart(head,complexion,V3(0,-0.037,-0.101),V3(0.014,0.021,0.014))
      for d: Float in [-1,1] {
        _ = roundPart(head,complexion,V3(d*0.079,-0.026,0.012),V3(0.012,0.025,0.018))
        tube(head,carbon,0.005,V3(d*0.098,0.04,0.046),V3(d*0.065,-0.084,-0.019))
        tube(head,carbon,0.006,V3(d*0.086,-0.007,-0.083),V3(d*0.084,-0.003,0.021))
      }
      for j: Float in [-2,-1,0,1,2] {
        let vent = roundPart(head,carbon,V3(j*0.037,0.125-j*j*0.007,0.083),
          V3(0.009,0.009,0.061))
        vent.simdOrientation = simd_quatf(angle:0.57,axis:across)
      }
    }
  }

  private func buildSide(_ side: Float, _ detailed: Bool) -> Side {
    let n = detailed ? 14 : 8
    // Limb profiles are normalised along each link. Their overlapping
    // tapered ends keep skin continuous through flexion at knee and elbow.
    // Draw the long taper from hip to knee and keep the calf nearly
    // straight through its upper third before it narrows into the sock.
    let thigh = contour(root,carbon,[
      (-0.66,0.023,0.029,0),(-0.57,0.06,0.068,0),(-0.42,0.073,0.088,0),
      (-0.22,0.076,0.087,0),(0.09,0.07,0.078,0),(0.36,0.063,0.069,0),
      (0.5,0.059,0.063,0)],n)
    let knee = contour(root,complexion,[
      (-0.54,0.057,0.061,0),(-0.29,0.054,0.058,0),(0.2,0.047,0.05,0),
      (0.49,0.045,0.047,0),(0.7,0.037,0.039,0),(0.83,0.015,0.017,0)],n)
    let calf = contour(root,complexion,[
      (-0.64,0.024,0.026,0),(-0.53,0.042,0.044,0),(-0.32,0.043,0.046,0),
      (-0.09,0.046,0.05,0),(0.07,0.046,0.05,0),(0.36,0.04,0.044,0),
      (0.54,0.035,0.037,0)],n)
    let sock = contour(root,white,[
      (-0.52,0.038,0.041,0),(-0.36,0.035,0.038,0),(0.23,0.029,0.031,0),
      (0.51,0.033,0.035,0),(0.66,0.028,0.032,0)],n)
    let shoe = contour(root,white,[
      (0.009,0.039,0.118,0.028),(0.03,0.048,0.133,0.026),
      (0.047,0.046,0.123,0.031),(0.07,0.041,0.085,0.063),
      (0.084,0.032,0.05,0.081)],n)
    if detailed {
      contour(shoe,carbon,[(0.001,0.04,0.118,0.028),(0.014,0.045,0.125,0.026)],n)
      _ = roundPart(shoe,carbon,V3(0.037*side,0.058,0.041),V3(0.009,0.012,0.013))
    }
    let sleeve = contour(root,jersey,[
      (-0.79,0.026,0.029,0),(-0.67,0.051,0.054,0),(-0.49,0.061,0.064,0),
      (-0.26,0.059,0.062,0),(0.12,0.052,0.055,0),(0.5,0.046,0.049,0)],n)
    let upper = contour(root,complexion,[
      (-0.54,0.044,0.047,0),(0.21,0.035,0.038,0),(0.49,0.033,0.035,0),
      (0.7,0.026,0.029,0),(0.78,0.012,0.014,0)],n)
    let lower = contour(root,complexion,[
      (-0.59,0.017,0.02,0),(-0.5,0.032,0.034,0),(-0.31,0.036,0.038,0),
      (-0.11,0.035,0.037,0),(0.31,0.025,0.027,0),(0.54,0.025,0.025,0)],n)
    let crank = tube(root,alloy,0.014,.zero,up)
    var glove: SCNNode?
    if detailed {
      let palm = part(root,SCNBox(width:0.069,height:0.057,length:0.082,chamferRadius:0.024),carbon)
      tube(palm,complexion,0.011,V3(-side*0.023,-0.003,0.004),V3(-side*0.026,-0.012,-0.031))
      glove = palm
    }
    return Side(direction:side,thigh:thigh,knee:knee,calf:calf,sock:sock,shoe:shoe,
                crank:crank,sleeve:sleeve,upper:upper,lower:lower,glove:glove)
  }

  func update(_ v: [Float], gaze: SIMD2<Float>, signal: SIMD2<Float>, flex: SIMD2<Float>,
              bike: ChasePacket.Bike, motion: Float) {
    root.simdPosition = V3(v[0],v[1]+0.02,v[2])
    let heading = simd_quatf(angle:v[3],axis:up)
    root.simdOrientation = heading * simd_quatf(angle:atan(v[4]),axis:across) *
      simd_quatf(angle:-v[9],axis:along)
    let colours = [Int(v[10]),Int(v[11]),Int(v[12])]
    if colours != palette || appearance != bike {
      palette = colours
      appearance = bike
      func colour(_ k: Int, _ list: [Int]) -> NSColor { tint(list[list.indices.contains(k) ? k : 0]) }
      jersey.diffuse.contents = colour(colours[0],Self.colours)
      complexion.diffuse.contents = colour(colours[1],Self.skin)
      let swatch = Self.colours.indices.contains(colours[2]) ? colours[2] : 0
      let paint = bike.rgb >= 0 ? bike.rgb : Self.colours[swatch]
      frame.diffuse.contents = tint(paint)
      branding.diffuse.contents = tint(ChasePacket.Bike.lettering(on:paint))
      roadFrame.isHidden = bike.aero
      aeroFrame.isHidden = !bike.aero
      for rim in deepRims { rim.isHidden = bike.rim == 0 }
      rearDisc?.isHidden = bike.rim != 2
    }
    for wheel in wheels { wheel.simdOrientation = simd_quatf(angle:-v[6],axis:across) }
    let angle = v[5], stand = min(1,max(0,v[7])), tuck = min(1,max(0,v[8]))
    ring.simdOrientation = simd_quatf(angle:-angle,axis:across)
    let bob = (0.003+0.007*stand)*cos(2*angle)
    // The native frame follows the road directly. Keep only the net
    // weight shift, fading it out at rest and in Comfort mode.
    let sway = (0.004+0.013*stand)*sin(angle)*min(1,motion*6)
    let hips = V3(sway,1.016+0.084*stand+bob,0.115-0.119*stand)
    let pitch: Float = 0.91+0.17*tuck*(1-stand)+0.07*stand+0.008*sin(2*angle)
    body.simdPosition = hips
    body.simdOrientation = simd_quatf(angle:-pitch,axis:across)
    // Cancel the torso pitch before turning. The shared rig looks down
    // positive Z, but this scene faces negative Z.
    head.simdOrientation = ChasePacket.headOrientation(gaze,torso:pitch,lean:v[9])
    for side in sides {
      let d = side.direction
      let hip = hips + V3(d*0.085,0,0)
      let pedal = V3(d*0.104,0.285-d*flex.x*sin(angle),-d*flex.x*cos(angle))
      let toe: Float = -0.066-0.064*d*sin(angle)-0.23*stand
      let foot = simd_quatf(angle:toe,axis:across)
      let ankle = pedal+foot.act(V3(0,0.085,0.079))
      let knee = hinge(hip,ankle,V3(d*0.054,0,-1),0.445,0.442)
      let shoulder = hips + body.simdOrientation.act(V3(d*0.172,0.471,-0.013))
      let hand = ChasePacket.handPosition(signal,shoulder:shoulder,side:d)
      if let glove = side.glove {
        let reach = max(0,d*signal.x)
        glove.simdPosition = hand
        glove.simdOrientation = simd_quatf(angle:-d*1.46*reach,axis:up) * simd_quatf(angle:-0.32-0.6*signal.y*reach,axis:across)
      }
      let flick = max(0,d*flex.y)
      let pole = V3(d*(0.31+0.17*stand+0.64*flick),-0.57+0.14*flick,0.83)
      let elbow = hinge(shoulder,hand,pole,0.303,0.287)
      let hem = hip+(knee-hip)*0.73
      segment(side.thigh,hip,hem)
      segment(side.knee,hem,knee)
      let lower = (ankle-knee)*0.61+knee
      segment(side.calf,knee,lower)
      segment(side.sock,lower,ankle)
      let cuff = shoulder+(elbow-shoulder)*0.61
      segment(side.sleeve,shoulder,cuff)
      segment(side.upper,cuff,elbow)
      segment(side.lower,elbow,hand)
      segment(side.crank,V3(d*0.08,0.285,0),pedal)
      side.shoe.simdPosition = pedal
      side.shoe.simdOrientation = foot
    }
  }
}

// A native SceneKit graph on a Metal device, independent of WKWebView's GL
// context. Reuse the cyclist rigs, elements, lights and materials. Only the
// 67 small cross-sections of the road and the active poses change per frame.
@MainActor final class ChaseScene {
  let scene = SCNScene()
  let eye = SCNNode()
  private let ground = SCNNode(), key = SCNNode(), sun = SCNLight(), fill = SCNLight()
  private let rim = SCNLight()
  private let meadow = material(0x82ae54), paint = material(0xf8f8d9), gravel = material(0xd5b58a)
  private let tarmac = material(0x474956), centre = material(0xffc13c)
  private let skyline = SCNNode()
  private let treeline = material(0x345b58), granite = material(0x526477), ice = material(0xdee7ed)
  private var lastRidge: [UInt8] = []
  private var lastSnow = false
  private var lastRoad: [Float] = []
  private var lastPaint: [LaneSpan] = []
  private var lastMetres: Float = -1
  // Reused by every road rebuild (up to 120 a second): one interleaved
  // position · normal · uv buffer that keeps its capacity, and the paint
  // draws, whose indices change only with the lane markings themselves.
  private var roadFloats: [Float] = []
  private var paintLayers: [SCNGeometryElement] = []
  private var paintMaterials: [SCNMaterial] = []
  private var lastCover: [Int] = []
  private var lastFilm = -1
  private var riders: [CyclistRig] = []
  private var trees: [SCNNode] = []
  private let offsets: [Float] = [-65,-8,-4.93,-3.98,0,3.98,4.93,8,65]
  private var indices: [SCNGeometryElement] = []
  private var lastLight: [Int] = []

  // Reuse the same mipmapped, seamless aggregate across all road spans.
  // Values stay close to white so the wet-film tint remains authoritative.
  private static let aggregate: NSImage? = {
    let side = 256
    var state: UInt32 = 0x813c68
    var bytes = [UInt8]()
    bytes.reserveCapacity(side*side)
    for _ in 0..<(side*side) {
      state = state &* 1664525 &+ 1013904223
      let fleck = UInt8(state >> 24)
      bytes.append(fleck < 4 ? 138 : 204 + fleck/5)
    }
    guard let source = CGDataProvider(data:Data(bytes) as CFData),
          let cg = CGImage(width:side,height:side,bitsPerComponent:8,bitsPerPixel:8,bytesPerRow:side,
            space:CGColorSpaceCreateDeviceGray(),bitmapInfo:CGBitmapInfo(rawValue:CGImageAlphaInfo.none.rawValue),
            provider:source,decode:nil,shouldInterpolate:true,intent:.defaultIntent) else { return nil }
    return NSImage(cgImage:cg,size:NSSize(width:256,height:256))
  }()

  init() {
    let camera = SCNCamera()
    camera.fieldOfView = 40
    camera.zNear = 0.08
    camera.zFar = 480
    eye.camera = camera
    scene.rootNode.addChildNode(eye)
    key.light = sun
    sun.type = .directional
    sun.castsShadow = true
    sun.shadowRadius = 2
    sun.shadowSampleCount = 4
    sun.shadowMapSize = CGSize(width:1024,height:1024)
    sun.orthographicScale = 15
    sun.shadowColor = NSColor(white:0,alpha:0.4)
    key.simdPosition = V3(-12,20,4)
    key.simdLook(at:V3(0,0,-6))
    scene.rootNode.addChildNode(key)
    let sky = SCNNode()
    fill.type = .ambient
    fill.color = tint(0xddeafa)
    fill.intensity = 490
    sky.light = fill
    scene.rootNode.addChildNode(sky)
    // A cool, non-shadow-casting sky bounce separates the shoulder, leg
    // and helmet edges from the road without another shadow pass.
    let edge = SCNNode()
    rim.type = .directional
    rim.castsShadow = false
    rim.color = tint(0xb9daf9)
    edge.light = rim
    edge.simdPosition = V3(8,4,-11)
    edge.simdLook(at:V3(0,1,0))
    scene.rootNode.addChildNode(edge)
    scene.rootNode.addChildNode(ground)
    ground.name = "Astra road"
    ground.castsShadow = false
    scene.fogStartDistance = 55
    scene.fogEndDistance = 218
    scene.background.contents = tint(0x86bdd9)
    let wood = material(0x684c36), leaves = material(0x225847)
    let pine = SCNNode()
    tube(pine,wood,0.17,.zero,V3(0,2,0))
    for i in 0...2 {
      let crown = SCNCone(topRadius:0,bottomRadius:1.54-CGFloat(i)*0.31,height:3.8)
      crown.radialSegmentCount = 9
      part(pine,crown,leaves,V3(0,2.72+Float(i)*1.1,0))
    }
    for _ in 0..<32 {
      let instance = pine.clone()
      scene.rootNode.addChildNode(instance)
      trees.append(instance)
    }
    // Draw the horizon before the road without cutting off a descending
    // road, bridge or group beyond the backdrop radius.
    skyline.name = "Astra skyline"
    skyline.castsShadow = false
    skyline.renderingOrder = -10
    scene.rootNode.addChildNode(skyline)
    for m in [treeline,granite,ice] {
      m.isDoubleSided = true
      m.writesToDepthBuffer = false
    }
    resetSkyline()
    // The lane paint is separate from this reusable base mesh.
    let bands = [0,0,1,2,2,1,0,0]
    let stride = offsets.count
    for materialID in 0..<3 {
      var triangles: [UInt16] = []
      for row in 0..<66 {
        for col in bands.indices where bands[col] == materialID {
          let a = UInt16(row*stride+col), b = a+UInt16(stride)
          triangles.append(contentsOf:[a,a+1,b,b,a+1,b+1])
        }
      }
      indices.append(SCNGeometryElement(indices:triangles,primitiveType:.triangles))
    }
    for m in [meadow,gravel,tarmac,paint,centre] { m.isDoubleSided = true }
    if let aggregate = Self.aggregate {
      for m in [tarmac,gravel] {
        m.multiply.contents = aggregate
        m.multiply.wrapS = .repeat
        m.multiply.wrapT = .repeat
        m.multiply.mipFilter = .linear
        m.multiply.maxAnisotropy = 4
      }
    }
  }

  // Keep a fixed topology. Each surveyed direction gets six finer samples
  // to break up the rock face and snowline. SceneKit can then interpolate
  // between panoramas without rebuilding any vertices on the frame path.
  private func mountains(_ samples: [UInt8], snow: Bool) -> SCNGeometry {
    let count = samples.count * 6
    var vertices: [SCNVector3] = [], normals: [SCNVector3] = []
    var layers = [[UInt16](),[UInt16](),[UInt16]()]
    func vector(_ p: V3) -> SCNVector3 {
      SCNVector3(CGFloat(p.x),CGFloat(p.y),CGFloat(p.z))
    }
    let heights: [Float] = (0..<count).map { i in
      let a = Float(samples[i/6]), b = Float(samples[(i/6+1)%samples.count])
      let x = Float(i) * 2 * Float.pi / Float(count)
      let detail: Float = 1 + 0.09*sin(39*x) + 0.052*cos(85*x) + 0.034*sin(131*x)
      return 2.5 + (a+(b-a)*Float(i%6)/6)*0.131*detail
    }
    for i in 0..<count {
      let theta = Float(i) * 2 * Float.pi / Float(count)
      let radial = V3(sin(theta),0,-cos(theta)), tangent = V3(cos(theta),0,sin(theta))
      let h = heights[i]
      let slope = (heights[(i+1)%count]-heights[(i+count-1)%count])*0.24
      let line = min(h,(snow ? 6 : 21)+1.4*sin(theta*19)+0.93*cos(theta*43))
      let forest = min(line, 0.29*h+0.72*sin(theta*13))
      let normal = simd_normalize(up*0.61-radial-tangent*slope)
      for (row,level) in [Float(-70),forest,line,h].enumerated() {
        let r:Float = row == 0 ? 98 : 121+level*0.82
        vertices.append(vector(radial*r+up*level))
        normals.append(vector(row < 2 ? simd_normalize(normal+up*0.54) : normal))
        if row < 3 {
          let a = UInt16(i*4+row), b = UInt16(((i+1)%count)*4+row)
          layers[row].append(contentsOf:[a,b,a+1,b,b+1,a+1])
        }
      }
    }
    let elements = layers.map { SCNGeometryElement(indices:$0,primitiveType:.triangles) }
    let mesh = SCNGeometry(sources:[SCNGeometrySource(vertices:vertices),SCNGeometrySource(normals:normals)],
                           elements:elements)
    mesh.materials = [treeline,granite,ice]
    return mesh
  }
  func resetSkyline() {
    guard skyline.geometry == nil || !lastRidge.isEmpty else { return }
    lastRidge = []
    skyline.morpher = nil
    // Older patches have no panorama. Start with a low, neutral silhouette.
    let foothills = (0..<64).map { UInt8(26+Int(14*cos(Float($0)*Float.pi/4))) }
    skyline.geometry = mountains(foothills,snow:false)
  }
  private func updateHorizon(_ p: ChasePacket) {
    skyline.simdOrientation = simd_quatf(angle:p.turn,axis:up)
    let heights = p.ridge ?? lastRidge
    guard !heights.isEmpty, heights != lastRidge || p.snow != lastSnow else { return }
    lastRidge = heights
    lastSnow = p.snow
    let previous = skyline.morpher?.targets.first
    skyline.morpher = nil
    if let previous { skyline.geometry = previous }
    let blend = SCNMorpher()
    blend.targets = [mountains(heights,snow:p.snow)]
    skyline.morpher = blend
    SCNTransaction.begin()
    SCNTransaction.disableActions = false
    SCNTransaction.animationDuration = 0.48
    blend.setWeight(1,forTargetAt:0)
    SCNTransaction.commit()
  }

  private func skyImage(_ upper: NSColor, _ horizon: NSColor) -> NSImage? {
    let space = CGColorSpaceCreateDeviceRGB()
    guard let c = CGContext(data:nil,width:4,height:128,bitsPerComponent:8,bytesPerRow:0,
      space:space,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue),
      let fade = CGGradient(colorsSpace:space,colors:[horizon.cgColor,upper.cgColor] as CFArray,
                            locations:nil) else { return nil }
    c.drawLinearGradient(fade,start:CGPoint(x:0,y:81),end:CGPoint(x:0,y:128),
                         options:.drawsBeforeStartLocation)
    guard let image = c.makeImage() else { return nil }
    return NSImage(cgImage:image,size:NSSize(width:4,height:128))
  }
  private func lighting(_ p: ChasePacket) {
    let mist = CGFloat(p.air[6])
    let signature = (p.light + Array(p.air.prefix(3)) + [p.air[6]]).map { Int($0*100) }
    if lastLight != signature {
      lastLight = signature
      func rgb(_ values: [Float], _ i: Int) -> NSColor {
        NSColor(srgbRed:CGFloat(values[i]),green:CGFloat(values[i+1]),blue:CGFloat(values[i+2]),alpha:1)
      }
      let horizon = rgb(p.light,0)
      let zenith = rgb(p.air,0).blended(withFraction:mist*0.8,of:horizon) ?? horizon
      if let sky = skyImage(zenith,horizon) { scene.background.contents = sky }
      scene.fogColor = horizon
      scene.fogStartDistance = 58-38*mist
      scene.fogEndDistance = 252-149*mist
      sun.color = rgb(p.light,3)
      sun.intensity = 1000-560*mist
      fill.intensity = 195+CGFloat(p.light[0])*355
      rim.intensity = 78+CGFloat(p.light[2])*148
    }
    let focus = V3(0,0,-6)
    key.simdPosition = focus+V3(p.air[3],max(0.17,p.air[4]),p.air[5])*20
    key.simdLook(at:focus)
    let cover = p.air.suffix(3).map { Int($0*32) } + [p.snow ? 1 : 0]
    if lastCover != cover {
      lastCover = cover
      var turf = tint(0x82ae54)
      for (i,colour) in [0x426f46,0xb8b54a,0xd4bb85].enumerated() {
        turf = turf.blended(withFraction:CGFloat(p.air[7+i]),of:tint(colour)) ?? turf
      }
      meadow.diffuse.contents = p.snow ? tint(0xd0dedf) : turf
    }
    let film = Int(p.wet*64) + (p.gravel ? 100 : 0)
    if lastFilm != film {
      lastFilm = film
      let base = tint(p.gravel ? 0x9a876f : 0x474956)
      tarmac.diffuse.contents = base.blended(withFraction:CGFloat(p.wet)*0.71,of:tint(0x1c2734)) ?? base
      tarmac.lightingModel = p.wet > 0.18 ? .blinn : .lambert
      tarmac.specular.contents = NSColor(white:CGFloat(p.wet)*0.55,alpha:1)
    }
  }
  private func roadMesh(_ p: ChasePacket) {
    guard lastMetres != p.metres || lastRoad != p.road || lastPaint != p.paint else { return }
    // The stripes' vertex order depends only on the markings, so their
    // index lists (and elements) are rebuilt only when the markings change.
    let repaint = lastPaint != p.paint || ground.geometry == nil
    lastMetres = p.metres
    lastRoad = p.road
    lastPaint = p.paint
    roadFloats.removeAll(keepingCapacity:true)
    roadFloats.reserveCapacity((offsets.count+16)*67*8)
    func vertex(_ x:Float,_ y:Float,_ z:Float,_ n:V3,_ u:Float,_ v:Float) {
      roadFloats.append(x); roadFloats.append(y); roadFloats.append(z)
      roadFloats.append(n.x); roadFloats.append(n.y); roadFloats.append(n.z)
      roadFloats.append(u); roadFloats.append(v)
    }
    let phase = p.metres.truncatingRemainder(dividingBy:4)/4
    for i in 0..<67 {
      let k = i*4
      let x = p.road[k], y = p.road[k+1], z = p.road[k+2], angle = p.road[k+3]
      let c = cos(angle), s = sin(angle)
      let grade = (p.road[min(66,i+1)*4+1]-p.road[max(0,i-1)*4+1]) / 8
      let normal = simd_normalize(V3(grade*s,1,grade*c))
      for d in offsets {
        let side = max(0,abs(d)-8)
        let bank = (side > 0 ? 3.5+3.4*sin((p.metres+Float(i)*4)/17) : 0)
        vertex(x+d*c,y+bank,z-d*s,normal,d/4,phase+Float(i))
      }
    }
    // Batch all markings into at most two additional draws. Interpolate
    // each endpoint across the same cross-sections as the road below it.
    var ivory:[UInt16] = [], gold:[UInt16] = []
    for (row,line) in p.paint.enumerated() where line.style != .bare {
      let k = row*4
      let a = V3(p.road[k],p.road[k+1],p.road[k+2])
      let b = V3(p.road[k+4],p.road[k+5],p.road[k+6])
      let left = V3(cos(p.road[k+3]),0,-sin(p.road[k+3]))
      let right = V3(cos(p.road[k+7]),0,-sin(p.road[k+7]))
      func corner(_ d:Float,_ t:Float) {
        let point:V3 = (a+left*d)*(1-t)+(b+right*d)*t
        vertex(point.x,point.y+0.011,point.z,up,0,0)
      }
      func stripe(_ offset:Float,_ radius:Float,_ start:Float = 0,_ end:Float = 1,_ yellow:Bool = false) {
        let index = UInt16(roadFloats.count/8)
        corner(offset-radius,start)
        corner(offset+radius,start)
        corner(offset-radius,end)
        corner(offset+radius,end)
        guard repaint else { return }
        let face:[UInt16] = [index,index+1,index+2,index+2,index+1,index+3]
        if yellow { gold.append(contentsOf:face) } else { ivory.append(contentsOf:face) }
      }
      if line.style == .local {
        line.dashes { start,end in
          stripe(-3.54,0.056,start,end)
          stripe(3.54,0.056,start,end)
        }
        continue
      }
      stripe(-3.54,0.079)
      stripe(3.54,0.079)
      switch line.style {
      case .broken,.warning:
        line.dashes { start,end in stripe(0,0.069,start,end) }
      case .doubleWhite,.doubleYellow:
        stripe(-0.125,0.057,0,1,line.style == .doubleYellow)
        stripe(0.125,0.057,0,1,line.style == .doubleYellow)
      case .solid: stripe(0,0.069)
      case .local,.bare: break
      }
    }
    if repaint {
      paintLayers = []
      paintMaterials = []
      if !ivory.isEmpty {
        paintLayers.append(SCNGeometryElement(indices:ivory,primitiveType:.triangles))
        paintMaterials.append(paint)
      }
      if !gold.isEmpty {
        paintLayers.append(SCNGeometryElement(indices:gold,primitiveType:.triangles))
        paintMaterials.append(centre)
      }
    }
    // One Data per rebuild, shared by the three sources (32-byte stride).
    let size = MemoryLayout<Float>.size
    let count = roadFloats.count/8
    let data = roadFloats.withUnsafeBufferPointer { Data(buffer:$0) }
    func source(_ semantic:SCNGeometrySource.Semantic,_ components:Int,_ offset:Int) -> SCNGeometrySource {
      SCNGeometrySource(data:data,semantic:semantic,vectorCount:count,usesFloatComponents:true,
        componentsPerVector:components,bytesPerComponent:size,dataOffset:offset*size,dataStride:8*size)
    }
    let mesh = SCNGeometry(sources:[source(.vertex,3,0),source(.normal,3,3),source(.texcoord,2,6)],
      elements:indices+paintLayers)
    mesh.materials = [meadow,gravel,tarmac]+paintMaterials
    ground.geometry = mesh
    let surface = p.metres.truncatingRemainder(dividingBy:16)
    for (i,tree) in trees.enumerated() {
      let side: Float = i%2 == 0 ? 1 : -1
      let d = Float(i/2)*16 + (side>0 ? 6 : 0) - surface
      tree.isHidden = d < -6 || d > 210
      if tree.isHidden { continue }
      let row = d/4+2
      let j = Int(row)*4, f = row-Float(Int(row))
      func interpolate(_ k: Int) -> Float { p.road[j+k]*(1-f)+p.road[j+4+k]*f }
      let c = cos(p.road[j+3])*(1-f)+cos(p.road[j+7])*f
      let s = sin(p.road[j+3])*(1-f)+sin(p.road[j+7])*f
      let seed = Float((Int(p.metres/16)+i/2)%256)*1.37+side
      let offset = side*(6.9+0.95*sin(seed*2.7))
      tree.simdScale = V3(repeating:1.08+0.32*cos(seed))
      tree.simdPosition = V3(interpolate(0)+offset*c,interpolate(1)-0.2,interpolate(2)-offset*s)
    }
  }

  func draw(_ packet: ChasePacket) {
    SCNTransaction.begin()
    SCNTransaction.disableActions = true
    defer { SCNTransaction.commit() }
    updateHorizon(packet)
    lighting(packet)
    roadMesh(packet)
    while riders.count < packet.actors.count {
      let rider = CyclistRig(detailed:riders.count < 3,local:riders.isEmpty)
      scene.rootNode.addChildNode(rider.root)
      riders.append(rider)
    }
    for (i,rider) in riders.enumerated() {
      rider.root.isHidden = i >= packet.actors.count
      if !rider.root.isHidden {
        rider.update(packet.actors[i],gaze:packet.gaze[i],signal:packet.hands[i],flex:packet.flex[i],
                     bike:i == 0 ? packet.bike : .standard,motion:packet.view[2])
      }
    }
    let me = packet.actors[0]
    let grade = max(-0.35,min(0.35,me[4]))
    let motion = packet.view[2]
    let distance: Float = 4.65 + packet.view[0] + 0.32*me[7]*motion
    let height: Float = 2.18 + packet.view[1]
    eye.camera?.fieldOfView = CGFloat(40 + 5*motion)
    eye.simdPosition = V3(me[0],height-distance*grade,distance)
    eye.simdOrientation = simd_quatf(angle:atan(grade)-atan((height-1.17)/distance),axis:across)
  }
}

@MainActor final class MetalRide: NSObject, NSWindowDelegate {
  var toggle: ((Int) -> Void)?
  private var window: NSWindow?
  private var surface: SCNView?
  private var renderer: ChaseScene?
  // The same native instrument bar and Pulses as the ride data window.
  private let hud = HUDFeed()
  private var latest: [String:String] = [:]
  private var strip: NSView?
  private var message: NSView?
  private var live = false
  private(set) var screen: NSScreen?
  private var seen: TimeInterval = 0
  private var expiry: Timer?
  private var requestedRate = 0

  // Only the third-person mirror follows the display. No second ride clock
  // or trainer loop. A covered or minimised window requests no packets.
  static func refreshRate(_ maximum: Int, visible: Bool) -> Int {
    visible ? (maximum > 0 ? min(maximum,120) : 60) : 0
  }
  func refreshDemand(force: Bool = false) {
    guard let window, let display = window.screen ?? screen else { return }
    screen = display
    let hz = Self.refreshRate(display.maximumFramesPerSecond,
                              visible:window.occlusionState.contains(.visible) && !window.isMiniaturized)
    guard force || hz != requestedRate else { return }
    requestedRate = hz
    if hz > 0 { surface?.preferredFramesPerSecond = hz } else { stop() }
    toggle?(hz)
  }
  func windowDidChangeScreen(_ notification: Notification) { refreshDemand() }
  func windowDidChangeOcclusionState(_ notification: Notification) { refreshDemand() }

  func show(on target: NSScreen, beside main: NSScreen?) {
    if window == nil {
      guard MTLCreateSystemDefaultDevice() != nil else { return unsupported() }
      let size = NSRect(x:0,y:0,width:1000,height:620)
      let screenView = SCNView(frame:size,options:nil)
      guard screenView.renderingAPI == .metal, screenView.device != nil else { return unsupported() }
      // Render only on fresh snapshots. Native drawing never creates a
      // second telemetry timer and never takes ownership of a sensor.
      screenView.rendersContinuously = false
      screenView.isPlaying = false
      screenView.allowsCameraControl = false
      screenView.backgroundColor = tint(0x09212e)
      let rig = ChaseScene()
      screenView.scene = rig.scene
      screenView.pointOfView = rig.eye
      renderer = rig
      surface = screenView
      let monitor = NSWindow(contentRect:size,styleMask:[.titled,.closable,.resizable,.miniaturizable],
        backing:.buffered,defer:false)
      monitor.title = "Astra · Metal 3D"
      monitor.contentMinSize = NSSize(width:600,height:370)
      monitor.contentView = screenView
      monitor.delegate = self
      monitor.isReleasedWhenClosed = false
      let overlay = NSHostingView(rootView:MetalRideHUD(feed:hud))
      overlay.sizingOptions = []
      overlay.translatesAutoresizingMaskIntoConstraints = false
      screenView.addSubview(overlay)
      NSLayoutConstraint.activate([
        overlay.leadingAnchor.constraint(equalTo:screenView.leadingAnchor),
        overlay.trailingAnchor.constraint(equalTo:screenView.trailingAnchor),
        overlay.topAnchor.constraint(equalTo:screenView.topAnchor),
        overlay.bottomAnchor.constraint(equalTo:screenView.bottomAnchor)
      ])
      overlay.isHidden = true
      strip = overlay
      // The same rounded waiting card as the ride data window.
      let wait = NSHostingView(rootView:RideWaiting(size:22).foregroundStyle(.white).environment(\.colorScheme,.dark))
      wait.sizingOptions = [.intrinsicContentSize]
      wait.translatesAutoresizingMaskIntoConstraints = false
      screenView.addSubview(wait)
      NSLayoutConstraint.activate([
        wait.centerXAnchor.constraint(equalTo:screenView.centerXAnchor),
        wait.centerYAnchor.constraint(equalTo:screenView.centerYAnchor),
        wait.widthAnchor.constraint(lessThanOrEqualTo:screenView.widthAnchor,constant:-36)
      ])
      message = wait
      window = monitor
      stop()
    }
    screen = target
    let rect = target.visibleFrame
    let frame = target == main ? rect.insetBy(dx:rect.width*0.16,dy:rect.height*0.14) : rect
    // A minimised mirror would otherwise stay in the Dock when chosen again.
    if window?.isMiniaturized == true { window?.deminiaturize(nil) }
    if window?.styleMask.contains(.fullScreen) == false { window?.setFrame(frame,display:true) }
    window?.orderFront(nil)
    refreshDemand(force:true)
  }

  // A sheet on the ride window, never runModal: an app-modal loop would hold
  // WebKit messages and trainer heartbeats mid-ride.
  private func unsupported() {
    let alert = NSAlert()
    alert.messageText = "Metal 3D isn’t available on this Mac"
    alert.informativeText = "Keep riding in the main Astra window. Ride data windows still work."
    let app = NSApplication.shared
    if let window = app.mainWindow ?? app.keyWindow { alert.beginSheetModal(for:window,completionHandler:nil) }
    else { alert.runModal() }
  }

  func updateData(_ data: [String:String]) {
    latest = data
    hud.values = live ? data : [:]
    strip?.isHidden = !live || data.isEmpty
  }
  func zoom(_ level: Double) { hud.zoom = level }
  func accept(_ data: [String:Any]) -> Bool {
    guard let monitor = window, let renderer, let surface else { return false }
    guard requestedRate > 0, monitor.occlusionState.contains(.visible) else { return true }
    guard let packet = ChasePacket(data) else { stop(); return false }
    seen = ProcessInfo.processInfo.systemUptime
    if !live {
      live = true
      message?.isHidden = true
      hud.values = latest
      strip?.isHidden = latest.isEmpty
      surface.scene = renderer.scene
      surface.pointOfView = renderer.eye
      // In the common modes, so a live resize or a window drag (event
      // tracking) never holds back the 2 s expiry of a stopped feed.
      let check = Timer(timeInterval:1,repeats:true) { [weak self] _ in
        Task { @MainActor in
          if let self, ProcessInfo.processInfo.systemUptime - self.seen > 2 { self.stop() }
        }
      }
      RunLoop.main.add(check,forMode:.common)
      expiry = check
    }
    renderer.draw(packet)
    surface.needsDisplay = true
    return true
  }
  func stop() {
    expiry?.invalidate()
    expiry = nil
    live = false
    message?.isHidden = false
    // Keep the last readings: the ride data window only forwards changes, so
    // a mirror uncovered while paused would otherwise show an empty bar. The
    // ride's end clears them through updateData.
    hud.values = [:]
    strip?.isHidden = true
    surface?.scene = nil
    renderer?.resetSkyline()
    surface?.needsDisplay = true
  }
  func close() { window?.close() }
  func windowWillClose(_ notification: Notification) {
    stop()
    requestedRate = 0
    toggle?(0)
    screen = nil
    window = nil
    message = nil
    strip = nil
    renderer = nil
    surface = nil
  }
}
