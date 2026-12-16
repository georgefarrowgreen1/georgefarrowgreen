import AppKit
import Metal
import SceneKit
import simd

// One bounded local road span. The bridge sends only the paint phase,
// never a GPS point, road name or distance along a private course.
struct LaneSpan {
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
  let paint: [LaneSpan]
  let road: [Float], actors: [[Float]], light: [Float]
  let metres: Float, wet: Float, snow: Bool, gravel: Bool
  let view: [Float]
  init?(_ packet: [String: Any]) {
    func values(_ raw: Any?, _ count: Int, _ limit: Float) -> [Float]? {
      guard let words = raw as? [NSNumber], words.count == count else { return nil }
      let row = words.map { $0.floatValue }
      return row.allSatisfy { $0.isFinite && abs($0) <= limit } ? row : nil
    }
    guard let track = values(packet["road"], 67 * 4, 350),
      let illumination = values(packet["light"], 6, 4),
      let distance = (packet["metres"] as? NSNumber)?.floatValue, (0...4096).contains(distance),
      let rain = (packet["wet"] as? NSNumber)?.floatValue, (0...1).contains(rain),
      let rows = packet["actors"] as? [Any], (1...12).contains(rows.count)
    else { return nil }
    if let raw = packet["view"] {
      guard let controls = values(raw,3,2), (-0.4...2).contains(controls[0]),
            (-0.21...0.8).contains(controls[1]), (0...1).contains(controls[2]) else { return nil }
      view = controls
    } else { view = [0,0,0] }
    var people: [[Float]] = []
    for row in rows {
      guard let point = values(row, 13, 150) else { return nil }
      people.append(point)
    }
    if let raw = packet["paint"] {
      guard let words = values(raw,66,14400) else { return nil }
      let parsed = words.compactMap { LaneSpan($0) }
      guard parsed.count == 66 else { return nil }
      paint = parsed
    } else {
      // Earlier World bundles only described the current surface.
      let fallback:Float = packet["gravel"] as? Bool == true ? 0 : 3
      guard let span = LaneSpan(fallback) else { return nil }
      paint = Array(repeating:span,count:66)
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

private final class CyclistRig {
  private static let colours = [0xff410f,0x10b7b2,0x8552eb,0xf4bd22,0x1f80ff,0xf42e5d,
                                 0x202534,0xd6f523,0xe3ecfd,0x0891da]
  private static let skin = [0xcd8352,0x6e3a22,0xdb9e78,0xa25836,0x4d281c,0xba7943]
  let root = SCNNode()
  private let body = SCNNode()
  private let ring = SCNNode()
  private let carbon = material(0x101421), alloy = material(0x697684), white = material(0xf5fafa)
  private let jersey = material(0xff410f), frame = material(0xff410f), complexion = material(0xcd8352)
  private var palette: [Int] = []
  private var wheels: [SCNNode] = []
  private struct Side {
    let direction: Float
    let thigh, calf, sock, shoe, crank, upper, lower: SCNNode
  }
  private var sides: [Side] = []

  init(detailed: Bool) {
    // A smooth clear coat on lacquer and a narrower highlight on metal.
    for paint in [alloy,frame,carbon] {
      paint.lightingModel = .blinn
      paint.specular.contents = NSColor(white:paint === alloy ? 0.62 : 0.24,alpha:1)
      paint.shininess = paint === alloy ? 0.81 : 0.48
    }
    let front = V3(0,0.342,-0.52), back = V3(0,0.342,0.49)
    let seat = V3(0,0.91,0.115), bracket = V3(0,0.285,0), stem = V3(0,0.785,-0.385)
    for hub in [front,back] {
      let rim = SCNTorus(ringRadius:0.324,pipeRadius:0.018)
      rim.ringSegmentCount = 48
      rim.pipeSegmentCount = 8
      let wheel = SCNNode()
      wheel.simdPosition = hub
      root.addChildNode(wheel)
      part(wheel,rim,carbon).simdOrientation = simd_quatf(angle:.pi/2,axis:along)
      let pairs = detailed ? 11 : 6
      if detailed {
        let rotor = SCNTorus(ringRadius:0.071,pipeRadius:0.006)
        rotor.ringSegmentCount = 20
        part(wheel,rotor,alloy,V3(-0.042,0,0)).simdOrientation = simd_quatf(angle:.pi/2,axis:across)
        tube(wheel,carbon,0.015,V3(-0.054,0,0),V3(0.054,0,0))
        _ = roundPart(wheel,white,V3(0,0.306,0),V3(0.016,0.011,0.031))
      }
      for i in 0..<pairs {
        let ray = simd_quatf(angle:Float(i) * .pi / Float(pairs),axis:across).act(up)*0.315
        tube(wheel,alloy,0.002,-ray,ray)
      }
      wheels.append(wheel)
    }
    tube(root,frame,0.023,back,bracket)
    tube(root,frame,0.021,back,seat)
    tube(root,carbon,0.02,seat,bracket)
    tube(root,frame,0.03,stem,bracket)
    tube(root,frame,0.024,stem,V3(0,0.77,0.092))
    tube(root,frame,0.021,stem,front)
    tube(root,carbon,0.018,stem,V3(0,0.84,-0.48))
    tube(root,carbon,0.019,V3(-0.22,0.84,-0.48),V3(0.22,0.84,-0.48))
    _ = roundPart(root,carbon,seat,V3(0.091,0.03,0.135))
    _ = roundPart(root,material(0xf74330),V3(0,0.84,0.147),V3(0.021,0.031,0.012))
    // Keep the extra hardware on the nearest three bikes. Chainring
    // rotation follows crank phase independently of the coasting cassette.
    if detailed {
      let plate = SCNTorus(ringRadius:0.096,pipeRadius:0.009)
      plate.ringSegmentCount = 30
      ring.simdPosition = bracket+V3(0.076,0,0)
      root.addChildNode(ring)
      part(ring,plate,alloy).simdOrientation = simd_quatf(angle:.pi/2,axis:across)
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
      tube(root,white,0.035,V3(0,0.376,-0.069),V3(0,0.516,-0.185))
      tube(root,carbon,0.031,V3(0,0.516,-0.185),V3(0,0.533,-0.199))
      part(root,SCNBox(width:0.068,height:0.017,length:0.092,chamferRadius:0.007),carbon,V3(0,0.86,-0.518))
      for d:Float in [-1,1] {
        _ = roundPart(root,carbon,V3(d*0.21,0.84,-0.48),V3(0.038,0.041,0.052))
        tube(root,carbon,0.008,V3(d*0.21,0.84,-0.527),V3(d*0.21,0.749,-0.558))
        _ = roundPart(body,jersey,V3(d*0.067,0.201,-0.008),V3(0.061,0.085,0.037))
      }
      _ = roundPart(body,carbon,V3(0,0.455,-0.555),V3(0.101,0.036,0.068))
    }
    root.addChildNode(body)
    _ = roundPart(body,carbon,.zero,V3(0.172,0.124,0.14))
    let chest = roundPart(body,jersey,V3(0,0.177,-0.19),V3(0.195,0.158,0.339))
    chest.simdOrientation = simd_quatf(angle:0.71,axis:across)
    _ = roundPart(body,complexion,V3(0,0.43,-0.487),V3(0.091,0.125,0.112))
    _ = roundPart(body,white,V3(0,0.504,-0.487),V3(0.111,0.093,0.154))
    for x: Float in [-0.046,0,0.046] {
      _ = roundPart(body,carbon,V3(x,0.538,-0.429),V3(0.01,0.052,0.073))
    }
    for side: Float in [-1,1] {
      let bar = V3(side*0.21,0.84,-0.48)
      tube(root,carbon,0.017,bar,bar+V3(0,-0.08,-0.035))
      tube(root,carbon,0.017,bar+V3(0,-0.08,-0.035),bar+V3(0,-0.14,0.072))
      sides.append(Side(direction:side,
        thigh:tube(root,carbon,0.083,.zero,up),calf:tube(root,complexion,0.051,.zero,up),
        sock:tube(root,white,0.043,.zero,up),
        shoe:roundPart(root,white,.zero,V3(0.049,0.045,0.111)),
        crank:tube(root,alloy,0.014,.zero,up),
        upper:tube(root,jersey,0.056,.zero,up),lower:tube(root,complexion,0.044,.zero,up)))
    }
  }

  func update(_ v: [Float]) {
    root.simdPosition = V3(v[0],v[1]+0.02,v[2])
    let heading = simd_quatf(angle:v[3],axis:up)
    root.simdOrientation = heading * simd_quatf(angle:atan(v[4]),axis:across) *
      simd_quatf(angle:-v[9],axis:along)
    let colours = [Int(v[10]),Int(v[11]),Int(v[12])]
    if colours != palette {
      palette = colours
      func colour(_ k: Int, _ list: [Int]) -> NSColor { tint(list[list.indices.contains(k) ? k : 0]) }
      jersey.diffuse.contents = colour(colours[0],Self.colours)
      complexion.diffuse.contents = colour(colours[1],Self.skin)
      frame.diffuse.contents = colour(colours[2],Self.colours)
    }
    for wheel in wheels { wheel.simdOrientation = simd_quatf(angle:-v[6],axis:across) }
    let angle = v[5], stand = v[7], tuck = v[8]
    ring.simdOrientation = simd_quatf(angle:angle,axis:across)
    let hips = V3(0.035*stand*cos(angle),0.993+0.084*stand,0.115-0.117*stand)
    body.simdPosition = hips
    body.simdOrientation = simd_quatf(angle:-0.29*tuck,axis:across)
    for side in sides {
      let d = side.direction
      let hip = hips + V3(d*0.101,0,0)
      let ankle = V3(d*0.108,0.33+d*0.17*sin(angle),-d*0.17*cos(angle))
      let span = ankle-hip
      let reach = max(0.01,simd_length(span))
      let bend = sqrt(max(0,0.448*0.448-reach*reach/4))
      let knee = (hip+ankle)*0.5 + V3(0,-span.z,span.y)*(bend/reach)
      let shoulder = hips + body.simdOrientation.act(V3(d*0.16,0.3,-0.336))
      let elbow = shoulder+V3(d*0.089,-0.21,0.053)
      let hand = V3(d*0.21,0.84,-0.48)
      segment(side.thigh,hip,knee)
      let lower = (ankle-knee)*0.65+knee
      segment(side.calf,knee,lower)
      segment(side.sock,lower,ankle)
      segment(side.upper,shoulder,elbow)
      segment(side.lower,elbow,hand)
      segment(side.crank,V3(d*0.08,0.285,0),ankle-V3(0,0.045,0))
      side.shoe.simdPosition = ankle
    }
  }
}

// A native SceneKit graph on a Metal device, independent of WKWebView's GL
// context. Reuse the cyclist rigs, elements, lights and materials. Only the
// 67 small cross-sections of the road and the active poses change per frame.
@MainActor final class ChaseScene {
  let scene = SCNScene()
  let eye = SCNNode()
  private let ground = SCNNode(), sun = SCNLight(), fill = SCNLight()
  private let meadow = material(0x82ae54), paint = material(0xf8f8d9), gravel = material(0xd5b58a)
  private let tarmac = material(0x474956), centre = material(0xffc13c)
  private var riders: [CyclistRig] = []
  private var trees: [SCNNode] = []
  private let offsets: [Float] = [-65,-8,-4.93,-3.98,0,3.98,4.93,8,65]
  private var indices: [SCNGeometryElement] = []
  private var lastLight: [Float] = []

  init() {
    let camera = SCNCamera()
    camera.fieldOfView = 40
    camera.zNear = 0.08
    camera.zFar = 480
    eye.camera = camera
    scene.rootNode.addChildNode(eye)
    let key = SCNNode()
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
    scene.rootNode.addChildNode(ground)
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
    let ridges: [CGFloat] = [32,51,28,68,52,61,49,37,54]
    for (i,height) in ridges.enumerated() {
      let crag = SCNCone(topRadius:9,bottomRadius:85,height:height+48)
      crag.radialSegmentCount = 7
      let x = Float(i-4)*54
      let position = V3(x,Float(height)*0.5-24,-154-Float(i%3)*10)
      let hill = part(scene.rootNode,crag,material(i%2==0 ? 0x577486 : 0x536e76),position)
      hill.castsShadow = false
      hill.simdOrientation = simd_quatf(angle:Float(i)*0.32,axis:up)
    }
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
  }
  private func lighting(_ p: ChasePacket) {
    if lastLight != p.light {
      lastLight = p.light
      func rgb(_ i: Int) -> NSColor {
        NSColor(srgbRed:CGFloat(p.light[i]),green:CGFloat(p.light[i+1]),blue:CGFloat(p.light[i+2]),alpha:1)
      }
      scene.background.contents = rgb(0)
      scene.fogColor = rgb(0)
      sun.color = rgb(3)
      fill.intensity = 240+CGFloat(p.light[0])*420
    }
    meadow.diffuse.contents = tint(p.snow ? 0xd0dedf : 0x82ae54)
    tarmac.diffuse.contents = tint(p.gravel ? 0x9a876f : p.wet > 0.18 ? 0x303840 : 0x474956)
    tarmac.lightingModel = p.wet > 0.18 ? .blinn : .lambert
    tarmac.specular.contents = NSColor(white:CGFloat(p.wet)*0.55,alpha:1)
  }
  private func roadMesh(_ p: ChasePacket) {
    var verts: [SCNVector3] = [], normals: [SCNVector3] = []
    verts.reserveCapacity((offsets.count+16)*67)
    normals.reserveCapacity((offsets.count+16)*67)
    for i in 0..<67 {
      let k = i*4
      let x = p.road[k], y = p.road[k+1], z = p.road[k+2], angle = p.road[k+3]
      let c = cos(angle), s = sin(angle)
      let grade = (p.road[min(66,i+1)*4+1]-p.road[max(0,i-1)*4+1]) / 8
      let normal = simd_normalize(V3(grade*s,1,grade*c))
      for d in offsets {
        let side = max(0,abs(d)-8)
        let bank = (side > 0 ? 3.5+3.4*sin((p.metres+Float(i)*4)/17) : 0)
        verts.append(SCNVector3(CGFloat(x+d*c),CGFloat(y+bank),CGFloat(z-d*s)))
        normals.append(SCNVector3(CGFloat(normal.x),CGFloat(normal.y),CGFloat(normal.z)))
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
        verts.append(SCNVector3(CGFloat(point.x),CGFloat(point.y)+0.011,CGFloat(point.z)))
        normals.append(SCNVector3(CGFloat(0),CGFloat(1),CGFloat(0)))
      }
      func stripe(_ offset:Float,_ radius:Float,_ start:Float = 0,_ end:Float = 1,_ yellow:Bool = false) {
        let index = UInt16(verts.count)
        corner(offset-radius,start)
        corner(offset+radius,start)
        corner(offset-radius,end)
        corner(offset+radius,end)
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
    var layers = indices
    var materials = [meadow,gravel,tarmac]
    if !ivory.isEmpty {
      layers.append(SCNGeometryElement(indices:ivory,primitiveType:.triangles))
      materials.append(paint)
    }
    if !gold.isEmpty {
      layers.append(SCNGeometryElement(indices:gold,primitiveType:.triangles))
      materials.append(centre)
    }
    let mesh = SCNGeometry(sources:[SCNGeometrySource(vertices:verts),SCNGeometrySource(normals:normals)],elements:layers)
    mesh.materials = materials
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
    lighting(packet)
    roadMesh(packet)
    while riders.count < packet.actors.count {
      let rider = CyclistRig(detailed:riders.count < 3)
      scene.rootNode.addChildNode(rider.root)
      riders.append(rider)
    }
    for (i,rider) in riders.enumerated() {
      rider.root.isHidden = i >= packet.actors.count
      if !rider.root.isHidden { rider.update(packet.actors[i]) }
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
  var toggle: ((Bool) -> Void)?
  private var window: NSWindow?
  private var surface: SCNView?
  private var renderer: ChaseScene?
  private var strip: NSTextField?
  private var message: NSTextField?
  private var live = false
  private(set) var screen: NSScreen?
  private var seen: TimeInterval = 0
  private var expiry: Timer?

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
      func label(_ text: String) -> NSTextField {
        let field = NSTextField(labelWithString:text)
        field.translatesAutoresizingMaskIntoConstraints = false
        field.maximumNumberOfLines = 1
        field.lineBreakMode = .byTruncatingTail
        field.font = NSFont.monospacedDigitSystemFont(ofSize:18,weight:.semibold)
        field.textColor = tint(0xc1fff0)
        field.backgroundColor = tint(0x061823).withAlphaComponent(0.93)
        field.drawsBackground = true
        screenView.addSubview(field)
        NSLayoutConstraint.activate([
          field.centerXAnchor.constraint(equalTo:screenView.centerXAnchor),
          field.widthAnchor.constraint(lessThanOrEqualTo:screenView.widthAnchor,constant:-36)
        ])
        return field
      }
      let data = label("")
      data.topAnchor.constraint(equalTo:screenView.topAnchor,constant:20).isActive = true
      strip = data
      let wait = label("  Start or resume a ride in Astra  ")
      wait.centerYAnchor.constraint(equalTo:screenView.centerYAnchor).isActive = true
      message = wait
      window = monitor
      stop()
    }
    screen = target
    let rect = target.visibleFrame
    let frame = target == main ? rect.insetBy(dx:rect.width*0.16,dy:rect.height*0.14) : rect
    if window?.styleMask.contains(.fullScreen) == false { window?.setFrame(frame,display:true) }
    window?.orderFront(nil)
    toggle?(true)
  }

  private func unsupported() {
    let alert = NSAlert()
    alert.messageText = "Metal is unavailable on this Mac."
    alert.informativeText = "Continue riding in the main Astra window."
    alert.runModal()
  }

  func updateData(_ data: [String:String]) {
    let values = ["Power","Speed","Grade","Distance","Time"].compactMap { data[$0] }
    strip?.stringValue = "  " + values.joined(separator:"    ·    ") + "  "
    strip?.isHidden = !live || values.isEmpty
  }
  func accept(_ data: [String:Any]) -> Bool {
    guard let monitor = window, let renderer, let surface else { return false }
    guard let packet = ChasePacket(data) else { stop(); return false }
    guard monitor.occlusionState.contains(.visible) else { return true }
    seen = ProcessInfo.processInfo.systemUptime
    if !live {
      live = true
      message?.isHidden = true
      strip?.isHidden = strip?.stringValue.isEmpty != false
      surface.scene = renderer.scene
      surface.pointOfView = renderer.eye
      expiry = Timer.scheduledTimer(withTimeInterval:1,repeats:true) { [weak self] _ in
        Task { @MainActor in
          if let self, ProcessInfo.processInfo.systemUptime - self.seen > 2 { self.stop() }
        }
      }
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
    strip?.stringValue = ""
    strip?.isHidden = true
    surface?.scene = nil
    surface?.needsDisplay = true
  }
  func close() { window?.close() }
  func windowWillClose(_ notification: Notification) {
    stop()
    toggle?(false)
    screen = nil
    window = nil
    message = nil
    strip = nil
    renderer = nil
    surface = nil
  }
}
