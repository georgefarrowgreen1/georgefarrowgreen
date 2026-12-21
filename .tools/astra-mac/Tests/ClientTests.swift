import SceneKit
import Foundation
import CoreBluetooth
import WebKit
import MetalKit
import SwiftUI
import simd

@main struct ClientTests {
  static func testTrainerPower() {
    precondition(Devices.reportsPower([0, 0x40, 0, 0, 0, 0, 0, 0]))
    precondition(!Devices.reportsPower([0, 0x40]))
    precondition(!Devices.reportsPower([0, 0, 0, 0, 8, 0, 0, 0]))
    let power = CBMutableService(type: CBUUID(string: "1818"), primary: true)
    let watts = CBUUID(string: "2A63")
    power.characteristics = [CBMutableCharacteristic(type: watts, properties: .read,
      value: nil, permissions: .readable)]
    precondition(!Devices.offersCyclingPower(power))
    power.characteristics = [CBMutableCharacteristic(type: watts, properties: .notify,
      value: nil, permissions: [])]
    precondition(Devices.offersCyclingPower(power))

    let combo = SensorLink(id: "combo", name: "Trainer")
    let external = SensorLink(id: "meter", name: "Pedals")
    var paired: [SensorRole: SensorLink] = [:]
    paired.selectSensor(combo, as: .trainer)
    precondition(!paired.powerViaTrainer)
    paired[.trainer]?.offersPower = true
    precondition(paired.powerViaTrainer && paired.count == 1)
    paired.selectSensor(external, as: .power)
    precondition(!paired.powerViaTrainer && paired[.power]?.id == external.id)
    paired.removeValue(forKey: .power)
    precondition(paired.powerViaTrainer)
    paired.removeValue(forKey: .trainer)
    precondition(!paired.powerViaTrainer)
    for first in [SensorRole.trainer, .power] {
      paired = [:]
      paired.selectSensor(combo, as: first)
      paired.selectSensor(combo, as: first == .trainer ? .power : .trainer)
      precondition(paired.count == 1 && paired.powerViaTrainer)
    }
  }
  @MainActor static func testStandalone() throws {
    let session = UUID()
    var permit = AstraEntry(owner:"fixture", id:session)
    precondition(!permit.consume(owner:"other",id:session.uuidString))
    precondition(!permit.consume(owner:"fixture",id:nil))
    precondition(!permit.consume(owner:"fixture",id:UUID().uuidString))
    precondition(permit.consume(owner:"fixture",id:session.uuidString))
    precondition(!permit.consume(owner:"fixture",id:session.uuidString))

    let handle = "sample_123", password = "fixture only 123"
    let key = "ASTRA-0000-0000-0000-0000-0000-0000-0000-0000"
    let invitation = "Open https://astra.inflite.ai/#create\n" + key + "\n"
    precondition(AstraAccount.invitationKey(invitation) == key)
    precondition(AstraAccount.invitationKey(invitation+key).isEmpty)
    precondition(AstraAccount.invitationKey("https://example.com/#create\n"+key).isEmpty)
    let standalonePath = "/api/fitness/astra-licence"
    for method in ["GET","POST"] { precondition(!InFlite.permitted(standalonePath,method:method)) }
    for signingUp in [false,true] {
      let req = try AstraAccount.loginRequest(handle:handle,password:password,key:signingUp ? key : nil)
      precondition(req.url?.absoluteString == InFlite.origin + standalonePath && req.httpMethod == "POST")
      precondition(req.value(forHTTPHeaderField:"Cookie") == nil && !req.httpShouldHandleCookies)
      precondition(req.value(forHTTPHeaderField:"Origin") == InFlite.origin)
      precondition(req.value(forHTTPHeaderField:"X-Inflite-Route-Owner") == nil)
      precondition(req.value(forHTTPHeaderField:"Content-Type") == "application/json")
      let fields = try JSONDecoder().decode([String:String].self,from:req.httpBody!)
      precondition(fields["action"] == (signingUp ? "signup" : "signin"))
      precondition(fields["key"] == (signingUp ? key : nil))
      precondition(fields["handle"] == handle && fields["password"] == password)
    }
    for bad in ["x","a/b","not a handle",String(repeating:"a",count:25)] {
      let invalid = try? AstraAccount.loginRequest(handle:bad,password:password,key:nil)
      precondition(invalid == nil)
    }
    let short = try? AstraAccount.loginRequest(handle:handle,password:"short",key:nil)
    precondition(short == nil)
    let id = "astra-" + String(repeating:"a",count:32), token = String(repeating:"b",count:64)
    let login = try JSONEncoder().encode(["id":id,"handle":handle,"token":token])
    let account = try AstraAccount(login,expected:handle)
    precondition(Set(account.rider.keys) == ["id","name","astraAccount"])
    precondition(account.rider["astraAccount"] as? Bool == true)
    let recovery = "ASTRA-R" + String(repeating:"-ABCD",count:8)
    let pasted = recovery.lowercased().replacingOccurrences(of:"-",with:" ")
    precondition(AstraAccount.validCode(pasted,recovery:true))
    precondition(!AstraAccount.validCode(key,recovery:true))
    precondition(!AstraAccount.validCode(recovery,recovery:false))
    for bad in [String(recovery.dropLast()),recovery+"0",recovery+"\n","🚲"+recovery,
      recovery+String(repeating:" ",count:60)] {
      let invalid = try? AstraAccount.loginRequest(handle:handle,password:password,key:nil,recoveryCode:bad)
      precondition(invalid == nil)
    }
    let mixed = try? AstraAccount.loginRequest(handle:handle,password:password,key:key,recoveryCode:recovery)
    let wrongKind = try? AstraAccount.checkRequest(recovery)
    let weakRenewal = try? account.renewRequest(password:"short")
    precondition(mixed == nil && wrongKind == nil && weakRenewal == nil)
    let check = try AstraAccount.checkRequest(key)
    let reset = try AstraAccount.loginRequest(handle:handle,password:password,key:nil,recoveryCode:pasted)
    let renew = try account.renewRequest(password:password)
    for (req,expected) in [
      (check,["action":"check","key":key]),
      (reset,["action":"recover","handle":handle,"password":password,"recoveryCode":pasted]),
      (renew,["action":"renew","password":password,"token":token])
    ] {
      precondition(req.url?.absoluteString == InFlite.origin + standalonePath && req.httpMethod == "POST")
      precondition(!req.httpShouldHandleCookies && req.value(forHTTPHeaderField:"Cookie") == nil)
      precondition(req.value(forHTTPHeaderField:"Origin") == InFlite.origin)
      let fields = try JSONDecoder().decode([String:String].self,from:req.httpBody!)
      precondition(fields == expected)
    }
    let recovered = try JSONEncoder().encode(["id":id,"handle":handle,"token":token,"recoveryCode":recovery])
    let replacement = try JSONEncoder().encode(["recoveryCode":recovery])
    let restored = try AstraAccount(recovered,expected:handle)
    precondition(Set(restored.rider.keys) == ["id","name","astraAccount"])
    precondition(restored.rider["id"] as? String == id && restored.rider["name"] as? String == handle)
    for data in [recovered,replacement] {
      let code = try AstraAccount.issuedCode(data)
      precondition(code == recovery)
    }
    for bad in [key,token,"",recovery+"-ABCD",pasted] {
      let data = try JSONEncoder().encode(["recoveryCode":bad])
      let rejected = try? AstraAccount.issuedCode(data)
      precondition(rejected == nil)
    }
    precondition(AstraAccess.create.back == .licence && AstraAccess.recover.back == .signIn)
    precondition(AstraAccess.renew.back == .entry && AstraAccess.licence.back == .entry)
    let valid = try JSONEncoder().encode(["id":id,"handle":handle])
    let stale = try JSONEncoder().encode(["id":id,"handle":"other"])
    precondition(account.matches(valid) && !account.matches(stale))
    let missingToken = try? AstraAccount(valid,expected:handle)
    let differentRider = try? AstraAccount(login,expected:"other")
    precondition(missingToken == nil && differentRider == nil)
    let path = "/api/fitness/astra-setup"
    for method in ["GET","POST"] {
      let req = try account.setupRequest(["owner":id,"path":path,"method":method,"body":#"{"revision":1,"setup":null}"#])
      precondition(req.url?.absoluteString == InFlite.origin + standalonePath && req.httpMethod == "POST")
      precondition(!req.httpShouldHandleCookies && req.value(forHTTPHeaderField:"Cookie") == nil)
      let fields = try JSONSerialization.jsonObject(with:req.httpBody!) as! [String:Any]
      precondition(fields["token"] as? String == token && fields["owner"] as? String == id)
      precondition(fields["action"] as? String == "setup" && (fields["value"] != nil) == (method == "POST"))
    }
    for q in [["owner":"other","path":path,"method":"GET"],["owner":id,"path":path,"method":"DELETE"],
      ["owner":id,"path":"/api/fitness/acts","method":"POST"],["owner":id,"path":standalonePath,"method":"POST"],
      ["owner":id,"path":path,"method":"POST","body":#"{"action":"logout"}"#]] {
      let rejected = try? account.setupRequest(q)
      precondition(rejected == nil)
    }
  }
  @MainActor static func testDeviceAccess() throws {
    precondition(!AstraDeparture.rendererFailure.revokesSession(remembered:true))
    precondition(!AstraDeparture.switchRider.revokesSession(remembered:true))
    precondition(AstraDeparture.signOut.revokesSession(remembered:true))
    for event in [AstraDeparture.rendererFailure,.switchRider,.signOut] {
      precondition(event.revokesSession(remembered:false))
    }
    let handle = "sample_test", id = "astra-" + String(repeating:"a",count:32)
    let access = String(repeating:"c",count:64), credential = String(repeating:"b",count:64)
    let link = String(repeating:"a",count:32)
    let qr = try JSONSerialization.data(withJSONObject:["link":link,"proof":credential,"code":"000124","expiresIn":180])
    let challenge = try PhoneChallenge.parse(qr)
    precondition(challenge.url == "https://astra.inflite.ai/#astra-phone=" + link)
    precondition(!challenge.url.contains(credential) && !challenge.url.contains(challenge.code))
    let malformed = try JSONSerialization.data(withJSONObject:["link":link+"/","proof":credential,"code":"000124","expiresIn":180])
    let rejected = try? PhoneChallenge.parse(malformed)
    precondition(rejected == nil)
    let noConfirmation = try? AstraAccount.phoneRequest(challenge,action:"qr-finish")
    precondition(noConfirmation == nil)
    let finish = try AstraAccount.phoneRequest(challenge,action:"qr-finish",handle:handle)
    let info = try JSONDecoder().decode([String:String].self,from:finish.httpBody!)
    precondition(info == ["action":"qr-finish","link":link,"proof":credential,"handle":handle])
    let expiry = Date().addingTimeInterval(180).timeIntervalSince1970 * 1000
    let session = try JSONSerialization.data(withJSONObject:["id":id,"handle":handle,"token":access,
      "refreshToken":credential,"expiresAt":expiry,"trusted":true])
    let account = try AstraAccount(session,expected:handle)
    precondition(Set(account.rider.keys) == ["id","name","astraAccount"])
    let rotating = try AstraAccount.deviceToken(session,grant:true)
    precondition(rotating == credential)
    let expired = try JSONSerialization.data(withJSONObject:["refreshToken":credential,"expiresAt":10])
    let invalid = try? AstraAccount.deviceToken(expired,grant:false)
    precondition(invalid == nil)
    precondition(SavedRider(id:id,handle:handle) != nil && SavedRider(id:id,handle:"../other") == nil)
    let grant = try account.trustRequest()
    let trust = try JSONDecoder().decode([String:String].self,from:grant.httpBody!)
    precondition(trust == ["action":"trust","token":access,"client":"mac"])
    for forget in [false,true] {
      let req = try AstraAccount.deviceRequest(credential,forget:forget)
      precondition(!req.httpShouldHandleCookies && req.value(forHTTPHeaderField:"Cookie") == nil)
      precondition(req.url?.absoluteString == InFlite.origin+AstraAccount.path)
      let data = try JSONDecoder().decode([String:String].self,from:req.httpBody!)
      precondition(data == ["action":forget ? "forget" : "refresh","client":"mac","refreshToken":credential])
    }
    for (op,action) in [("companion","open"),("handoff","read")] {
      let body = try JSONEncoder().encode(["op":op,"action":action])
      let req = try account.rideRequest(["path":"/api/fitness/astra","method":"POST","owner":id,
        "body":String(decoding:body,as:UTF8.self)])
      let fields = try JSONSerialization.jsonObject(with:req.httpBody!) as! [String:Any]
      precondition(fields["action"] as? String == op && fields["owner"] as? String == id)
      precondition(fields["value"] as? [String:String] == ["action":action])
      precondition(req.url?.absoluteString == InFlite.origin+AstraAccount.path)
    }
    for body in [#"{"op":"friends","action":"read"}"#,
                 #"{"op":"companion","action":"command","kind":"shift"}"#,
                 #"{"op":"handoff","action":"read","token":"other"}"#] {
      let invalid = try? account.rideRequest(["owner":id,"method":"POST","path":"/api/fitness/astra","body":body])
      precondition(invalid == nil)
    }
    let road = #"{"revision":2,"road":null}"#
    for method in ["GET","POST"] {
      let request = try account.rideRequest(["owner":id,"method":method,"path":InFlite.roadPath,"body":road])
      precondition(request.url?.absoluteString == InFlite.origin+InFlite.roadPath &&
        request.httpMethod == "POST" && !request.httpShouldHandleCookies)
      let data = try JSONSerialization.jsonObject(with:request.httpBody!) as! [String:Any]
      precondition(data["token"] as? String == access && data["owner"] as? String == id)
      precondition((data["value"] != nil) == (method == "POST") && data["action"] == nil)
      let inflite = try InFlite.request(path:InFlite.roadPath,method:method,owner:id,body:road)
      precondition(inflite.value(forHTTPHeaderField:"X-Inflite-Route-Owner") == id)
    }
    let other = try? account.rideRequest(["owner":"other","method":"GET","path":InFlite.roadPath])
    let oversized = try? InFlite.request(path:InFlite.roadPath,method:"POST",owner:id,
      body:String(repeating:"x",count:InFlite.roadLimit+1))
    precondition(other == nil && oversized == nil)
  }

  @MainActor static func main() async throws {
    try testStandalone()
    try testDeviceAccess()
    precondition(RideDestination.allCases.map { $0.rawValue } == ["ride","explore","race","clubhouse","garage","progress","crossing"])
    precondition(RideDestination.allCases.filter { !$0.available(online:false) } == [.clubhouse])
    precondition(MetalRide.refreshRate(144,visible:true) == 120)
    precondition(MetalRide.refreshRate(50,visible:true) == 50)
    precondition(MetalRide.refreshRate(0,visible:true) == 60)
    precondition(MetalRide.refreshRate(120,visible:false) == 0)
    // MARK: Ride data readings (Displays audit)
    // A run of digits is not a reading: a Pulse milestone would trap in Int().
    precondition(RideReading.parse("12.50 km") == 12.5 && RideReading.parse("−3.5%") == -3.5)
    precondition(RideReading.parse(String(repeating:"9",count:40) + " km") == nil)
    precondition(RideReading.parse("— W") == nil && RideReading.parse(nil) == nil)
    // MARK: end Ride data readings
    // MARK: Ride window placement (Displays follow-up)
    let shown = [NSRect(x:0,y:0,width:1440,height:875),NSRect(x:1440,y:0,width:2560,height:1415)]
    precondition(RideDisplays.fit(NSRect(x:100,y:100,width:1200,height:700),in:shown) == nil)
    precondition(RideDisplays.fit(NSRect(x:0,y:0,width:900,height:610),in:[]) == nil)
    // A frame saved on a display that is gone lands wholly on the first one.
    precondition(RideDisplays.fit(NSRect(x:-3000,y:200,width:1420,height:890),in:shown)
      == NSRect(x:0,y:0,width:1420,height:875))
    // One that straddles two goes to the display holding most of it.
    precondition(RideDisplays.fit(NSRect(x:1300,y:100,width:800,height:600),in:shown)
      == NSRect(x:1440,y:100,width:800,height:600))
    // MARK: end Ride window placement
    // MARK: Sign-in store (host audit)
    // Only InFlite's own domains move out of the ride page's store.
    for domain in ["inflite.ai", ".inflite.ai", "fitness.inflite.ai", "INFLITE.AI"] { precondition(SignInStore.inflite(domain)) }
    for domain in ["evilinflite.ai", "inflite.ai.example", "", "file"] { precondition(!SignInStore.inflite(domain)) }
    precondition(SignInStore.shared.isPersistent && SignInStore.shared !== WKWebsiteDataStore.default())
    // MARK: end Sign-in store
    precondition(Host.fitsEarthLibrary(6*1024*1024))
    precondition(Host.fitsEarthLibrary(40*1024*1024))
    precondition(!Host.fitsEarthLibrary(40*1024*1024+1))
    // MARK: Ride view restart (connectivity audit)
    // The account selector says why it is back, and what happened to the ride.
    precondition(Host.restartNotice(riding:true,signedIn:true)?.hasSuffix("Sign in again to recover your ride.") == true)
    precondition(Host.restartNotice(riding:false,signedIn:true) == "The ride engine restarted. Sign in again to continue.")
    precondition(Host.restartNotice(riding:false,signedIn:false) == nil)
    // A ride view that ends on every load is reloaded twice, then left closed.
    precondition(Host.reloadsRideView(after:[]))
    precondition(Host.reloadsRideView(after:[100]))
    precondition(Host.reloadsRideView(after:[100,130]))
    precondition(!Host.reloadsRideView(after:[100,130,159.5]))
    // Only ends within a minute of the latest count: a healthy spell starts again.
    precondition(Host.reloadsRideView(after:[100,130,160]))
    precondition(Host.reloadsRideView(after:[10,500,1000]))
    precondition(!Host.reloadsRideView(after:[130,160,185]))
    precondition(Host.rideViewStoppedNotice.contains("Quit and reopen Astra") && Host.rideViewStoppedNotice.contains("kept on this Mac"))
    // MARK: end Ride view restart
    precondition(RidePassport(["rides":5,"peaks":2,"distance":10,"imperial":true])?.distance == 10)
    precondition(RidePassport(["rides":5,"peaks":2,"distance":-1,"imperial":true]) == nil)
    precondition(RidePassport.Crossing([1,8,15])?.detail == "Stage 2 of 8 · 15% complete")
    precondition(RidePassport.Crossing([8,8,100])?.complete == 8)
    precondition(RidePassport.Crossing([9,8,65]) == nil)
    precondition(RidePassport.Crossing([8,8,1]) == nil)
    // MARK: Home column
    // A passport from an earlier ride engine has none of the column's fields,
    // and every card then shows its starting state.
    let earlier = RidePassport(["rides":5,"peaks":2,"distance":10,"imperial":true])
    precondition(earlier != nil)
    precondition(earlier?.year == nil)
    precondition(earlier?.tour == nil)
    precondition(earlier?.weekly == nil)
    precondition(earlier?.gain == nil)
    precondition(earlier?.active.isEmpty == true)
    let monthly: [Int] = [3,5,4,6,2,4,5,3,4,6,4,2]
    let yearly: [Int] = [2026,52,1240,12480,48,3690,86] + monthly
    let recent: [Int] = [20261221,20261219,7,20261215]
    let glance: [String:Any] = ["rides":52,"peaks":7,"distance":1240,"imperial":false,"gain":12480,
      "year":yearly,"days":recent,
      "weekly":"Lago Alba","weeklyDistance":12,"weeklyWon":true,
      "tour":[2,5],"tourStage":"Solara","tourKind":"Individual time trial"]
    let full = RidePassport(glance)
    let season = full?.year
    precondition(season?.days == 48)
    precondition(season?.hours == "61.5")
    precondition(season?.months == monthly)
    let ridden: Set<Int> = [20261221,20261219,20261215]
    precondition(full?.active == ridden)
    precondition(full?.gain == 12480)
    let challenge = full?.weekly
    precondition(challenge?.title == "Lago Alba")
    precondition(challenge?.won == true)
    precondition(challenge?.distance == 12)
    let stages = full?.tour
    precondition(stages?.done == 2)
    precondition(stages?.total == 5)
    precondition(stages?.kind == "Individual time trial")
    precondition(RidePassport.Year([2026,52,1240,12480,48,3690,86]) == nil)
    let leap: [Int] = [2026,52,1240,12480,400,3690,86] + monthly
    precondition(RidePassport.Year(leap) == nil)
    precondition(RidePassport.Tour([6,5],stage:nil,kind:nil) == nil)
    precondition(RidePassport.Tour([5,5],stage:"",kind:nil)?.stage == nil)
    // The strip of the last seven days ends today and crosses the turn of a year.
    var utc = Calendar(identifier:.gregorian)
    utc.timeZone = TimeZone(identifier:"UTC")!
    utc.locale = Locale(identifier:"en_GB")
    let saturday = utc.date(from:DateComponents(year:2027,month:1,day:2,hour:9))!
    let strip = WeekStrip.days(Set([20261230,20270102,20261220]),now:saturday,calendar:utc)
    let stripDays: [Int] = [20261227,20261228,20261229,20261230,20261231,20270101,20270102]
    let stripRidden: [Bool] = [false,false,false,true,false,false,true]
    let stripLetters: [String] = ["S","M","T","W","T","F","S"]
    precondition(strip.map { $0.id } == stripDays)
    precondition(strip.map { $0.ridden } == stripRidden)
    precondition(strip.last?.today == true)
    precondition(strip.filter { $0.today }.count == 1)
    precondition(strip.map { $0.letter } == stripLetters)
    // Home's sizes: unchanged at the smallest windows, a fifth larger at most,
    // and the hero with its column always exactly as tall as the window allows.
    let least = HomeMetrics(CGSize(width:900,height:610))
    precondition(least.compact && least.scale == 1)
    precondition(least.pad == 14 && least.sidebar == 236)
    let laptop = HomeMetrics(CGSize(width:1180,height:720))
    precondition(!laptop.compact && laptop.scale == 1)
    precondition(laptop.column == 320 && laptop.stage == 622)
    let small = HomeMetrics(CGSize(width:1440,height:900))
    precondition(abs(small.scale - 1.05) < 0.001)
    precondition(small.pad == 19 && small.bar == 46)
    precondition(small.pad*2 + small.bar + small.gap + small.stage == 900)
    let large = HomeMetrics(CGSize(width:1728,height:1117))
    precondition(abs(large.scale - 1.2) < 0.001)
    precondition(large.sidebar == 276 && large.column == 400)
    precondition(HomeMetrics(CGSize(width:3440,height:1440)).scale == large.scale)
    // MARK: end Home column
    let rider: [Double] = [1.4,0,0,0,0,1.4,2.3,0,0,0,0,2,3]
    var samples: [Double] = []
    for i in -2...64 { samples.append(contentsOf:[0,0,Double(-4*i),0]) }
    var mock: [String:Any] = ["road":samples,"actors":[rider],"light":[0.7,0.9,1.0,1.0,0.91,0.76],"metres":6,"wet":0.32]
    guard let chase = ChasePacket(mock) else { fatalError("Valid ride rejected") }
    precondition(chase.road.count == 268)
    precondition(chase.ridge == nil && chase.turn == 0 && chase.air.count == 10)
    precondition(chase.flex == [SIMD2<Float>(0.17,0)])
    mock["air"] = [0.2,0.3,0.4,-0.2,0.5,1.22,0.1,0.7,0.2,0.1]
    mock["flex"] = [172.5,-0.72]
    mock["turn"] = Double.pi
    mock["ridge"] = Array(0..<64)
    guard let panorama = ChasePacket(mock) else { fatalError("New chase data rejected") }
    precondition(panorama.ridge?.last == 63 && panorama.flex[0] == SIMD2<Float>(0.1725,-0.72))
    let malformed: [(String, Any)] = [
      ("air", [0,0,0,0,0,0,1,1,1,1.1]), ("air", [0,1,0]), ("air", Array(repeating:true,count:10)),
      ("turn", 3.3), ("turn", true), ("turn", Double.nan),
      ("flex", [180,1.01]), ("flex", [201,0]), ("flex", [160,0,172,0]),
      ("ridge", Array(0..<65)), ("ridge", Array(repeating:0.5,count:64)),
      ("ridge", Array(repeating:256,count:64)), ("ridge", Array(repeating:false,count:64))
    ]
    for (field, value) in malformed {
      var bad = mock
      bad[field] = value
      precondition(ChasePacket(bad) == nil)
    }
    for field in ["air","flex","turn","ridge"] { mock[field] = nil }
    precondition(chase.gaze == [SIMD2<Float>.zero])
    mock["gaze"] = [0.33,0.075]
    guard let turning = ChasePacket(mock) else { fatalError("Head angles rejected") }
    // The forward vector turns right and downward independently of the
    // torso angle. A mirrored head transform would turn away from the bend.
    let torso = simd_quatf(angle:-0.93,axis:SIMD3<Float>(1,0,0))
    let head = ChasePacket.headOrientation(turning.gaze[0],torso:0.93,lean:0.21)
    let facing = (torso * head).act(SIMD3<Float>(0,0,-1))
    precondition(facing.x > 0.3 && facing.y < -0.16 && facing.z < -0.9)
    let badGaze: [[Any]] = [[],[0],[0,0,0,0],[Double.nan,0],[0,Double.infinity],
                            [-0.83,0],[0,0.081],[false,0],["private",0]]
    for invalid in badGaze {
      mock["gaze"] = invalid
      precondition(ChasePacket(mock) == nil)
    }
    mock["gaze"] = nil
    precondition(chase.hands == [SIMD2<Float>.zero])
    mock["hands"] = [-1.0,1.0]
    guard let warning = ChasePacket(mock) else { fatalError("Hand signal rejected") }
    let shoulder = SIMD3<Float>(-0.17,1.3,-0.24)
    let point = ChasePacket.handPosition(warning.hands[0],shoulder:shoulder,side:-1)
    let extended = ChasePacket.handPosition(SIMD2<Float>(-1,0),shoulder:shoulder,side:-1)
    precondition(point.x < -0.47 && extended.x < -0.7 && point.y < extended.y-0.34)
    let opposite = ChasePacket.handPosition(warning.hands[0],shoulder:shoulder,side:1)
    precondition(opposite == SIMD3<Float>(0.21,0.871,-0.486))
    let badSignals: [[Any]] = [[],[1],[0,1,0],[Double.nan,0],[0,Double.infinity],
                               [1.01,0],[0,-0.01],[0,1.01],[true,0],["private",0]]
    for invalid in badSignals {
      mock["hands"] = invalid
      precondition(ChasePacket(mock) == nil)
    }
    mock["hands"] = nil
    precondition(chase.bike == .standard)
    mock["bike"] = [0x52e5df,1,1]
    guard let lagoon = ChasePacket(mock) else { fatalError("Custom bike rejected") }
    precondition(lagoon.bike.rgb == 0x52e5df && lagoon.bike.aero && lagoon.bike.rim == 1)
    precondition(ChasePacket.Bike.lettering(on:lagoon.bike.rgb) == 0xff1385)
    precondition(ChasePacket.Bike.lettering(on:0xffffff) == 0x091019)
    precondition(ChasePacket.Bike.lettering(on:0x202534) == 0xf7fcff)
    let brokenBikes: [[Any]] = [[1,1],[-2,1,1],[0x1000000,1,1],[Double.nan,0,0],
                                [1,7,0],[0,1,4],[0,1.1,0],[0,true,1],[0,1,"deep"]]
    for invalid in brokenBikes {
      mock["bike"] = invalid
      precondition(ChasePacket(mock) == nil)
    }
    mock["bike"] = nil
    precondition(chase.paint.count == 66 && chase.paint[0].style == .solid)
    mock["paint"] = (0..<66).map { $0 % 7 }
    guard let marked = ChasePacket(mock) else { fatalError("Lane packet rejected") }
    precondition(marked.paint[6].style == .doubleWhite)
    for bad in [Array(repeating:7,count:66),Array(repeating:14401,count:66),Array(repeating:1,count:67)] {
      mock["paint"] = bad
      precondition(ChasePacket(mock) == nil)
    }
    mock["paint"] = nil
    mock["view"] = [-0.4,0.62,0.53]
    precondition(ChasePacket(mock)?.view.count == 3)
    for view in [[0.4,0.2],[0,-2,0],[0,0,1.1],[0,0,Double.nan]] {
      mock["view"] = view
      precondition(ChasePacket(mock) == nil)
    }
    mock["view"] = nil
    var outward:Float = 0,backward:Float = 0
    LaneSpan(1)?.dashes { a,b in outward += b-a }
    LaneSpan(6409)?.dashes { a,b in backward += b-a }
    precondition(outward>0 && abs(outward-backward)<0.001)
    mock["actors"] = Array(repeating:rider,count:13)
    precondition(ChasePacket(mock) == nil)
    mock["actors"] = [rider]
    mock["road"] = Array(samples.dropLast())
    precondition(ChasePacket(mock) == nil)
    mock["road"] = Array(repeating:Double.nan,count:268)
    precondition(ChasePacket(mock) == nil)
    precondition(RouteProfile.decode(String(repeating: "99", count: 33)) == Array(repeating: Float(1), count: 33))
    precondition(RouteProfile.decode(String(repeating: "0x", count: 33)) == nil)
    precondition(RouteProfile.decode("99") == nil)
    if MTLCreateSystemDefaultDevice() != nil { precondition(TerrainPass.shared != nil) }
    testTrainerPower()
    // A cache miss must never reopen the picker or pair a nearby trainer.
    let trainerID = UUID(), nearbyID = UUID()
    precondition(Devices.scanAction(for: nearbyID, remembered: trainerID) == .ignore)
    precondition(Devices.scanAction(for: trainerID, remembered: trainerID) == .connect)
    precondition(Devices.scanAction(for: nearbyID, remembered: nil) == .offer)
    for status: [UInt8] in [[1], [2, 1], [2, 2], [3], [255]] {
      precondition(Devices.endsTrainerControl(0x2ADA, status))
      precondition(!Devices.endsTrainerControl(0x2AD2, status))
    }
    for status: [UInt8] in [[], [4], [7, 5, 0], [20, 4]] {
      precondition(!Devices.endsTrainerControl(0x2ADA, status))
    }
    precondition(Devices.endsTrainerControl(0x2AD9, [128, 5, 5]))
    precondition(Devices.endsTrainerControl(0x2AD9, [128, 8, 1]))
    precondition(Devices.endsTrainerControl(0x2AD9, [128, 0, 4]))
    precondition(!Devices.endsTrainerControl(0x2AD9, [128, 5]))
    precondition(!Devices.endsTrainerControl(0x2AD9, [128, 5, 1]))
    precondition(Devices.validWrite([17, 0, 0, 224, 252, 45, 34], 0x2AD9, 0x1826))
    precondition(Devices.validWrite([17, 0, 0, 232, 3, 110, 34], 0x2AD9, 0x1826))
    for command in [[17], [17, 1, 0, 0, 0, 45, 34], [17, 0, 0, 0, 0, 111, 34],
                    [17, 0, 0, 233, 3, 45, 34], [17, 0, 0, 223, 252, 45, 34]] {
      precondition(!Devices.validWrite(command, 0x2AD9, 0x1826))
    }
    let fanRoot = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: fanRoot) }
    let output = FanOutput(root: fanRoot)
    let fanState = fanRoot.appendingPathComponent("Accessories/fan.json")
    try output.publish(65)
    let demand = try JSONDecoder().decode([String: Int].self, from: Data(contentsOf: fanState))
    precondition(demand == ["percent": 65])
    output.stop()
    precondition(!FileManager.default.fileExists(atPath: fanState.path))
    do { try output.publish(105); fatalError("Invalid fan output accepted") } catch {}
    let entry = SignInRoute.start()
    precondition(SignInRoute.classify(entry) == .form)
    precondition(entry.fragment?.contains("jar=shared") == true)
    precondition(entry.fragment?.contains("signin=fitness") == true)
    precondition(entry != SignInRoute.start())
    for link in ["https://inflite.ai/fitness/#signin=shared&f=A","https://fitness.inflite.ai/#signin=shared","https://inflite.ai/fitness/"] {
      precondition(SignInRoute.classify(URL(string:link)!) == .returned)
    }
    for link in ["https://inflite.ai/", "https://inflite.ai/markets/", "https://inflite.ai/account/",
      "https://inflite.ai/fitness/#apps", "https://inflite.ai/auth/anything", "https://inflite.ai/auth/?next=mail",
      "https://inflite.ai:443/auth/", "https://foo@inflite.ai/auth/", "http://inflite.ai/auth/",
      "https://other.inflite.ai/auth/", "https://inflite.ai.example/auth/", "file:///auth/"] {
      precondition(SignInRoute.classify(URL(string:link)!) == .blocked, link)
    }
    let cookies = HTTPCookie.cookies(withResponseHeaderFields: ["Set-Cookie":
      "__Secure-account=fixture; Domain=inflite.ai; Path=/; HttpOnly; Secure; SameSite=Lax"], for:entry)
    precondition(cookies.count == 1 && InFlite.allowed(cookies[0]))
    for invalid in ["__Secure-account=fixture; Path=/; Secure", "other=fixture; Path=/; HttpOnly; Secure",
      "__Secure-account=fixture; Path=/auth; HttpOnly; Secure"] {
      let rejected = HTTPCookie.cookies(withResponseHeaderFields:["Set-Cookie":invalid],for:entry)
      precondition(!rejected.contains(where:InFlite.allowed))
    }
    let owner = "fixture", json = "{\"op\":\"companion\",\"action\":\"read\"}"
    let presence = try InFlite.request(path:"/api/fitness/ride-world",method:"POST",owner:owner,body:json)
    precondition(presence.timeoutInterval == 6)
    let grant = String(repeating: "0123456789abcdef", count: 6)
    precondition(RideRelay.endpoint.absoluteString == "wss://fitness.inflite.ai/api/fitness/ride-stream")
    precondition(RideRelay.protocols(grant) == ["astra-v1", "a" + grant])
    for invalid in ["", String(grant.dropFirst()), grant + "0", grant.uppercased(), grant + "\n"] {
      precondition(RideRelay.protocols(invalid) == nil)
    }
    let relayConfig = RideRelay.configuration()
    precondition(relayConfig.httpCookieStorage == nil && !relayConfig.httpShouldSetCookies)
    precondition(relayConfig.urlCache == nil && relayConfig.urlCredentialStorage == nil)
    precondition(relayConfig.httpAdditionalHeaders?["Origin"] as? String == "https://fitness.inflite.ai")
    let relay = RideRelay()
    precondition(!relay.start("bad", token: grant) { _ in false })
    let disconnected = await relay.write(String(repeating: "a", count: 32), text:"{}")
    precondition(!disconnected)
    let r = try InFlite.request(path:"/api/fitness/astra",method:"POST",owner:owner,body:json)
    precondition(r.timeoutInterval == 30)
    precondition(r.url?.absoluteString == "https://fitness.inflite.ai/api/fitness/astra")
    precondition(r.value(forHTTPHeaderField:"X-Inflite-Route-Owner") == owner)
    precondition(r.value(forHTTPHeaderField:"Origin") == "https://fitness.inflite.ai")
    precondition(r.httpBody == Data(json.utf8))
    let setupPath = "/api/fitness/astra-setup"
    let setupBody = #"{"revision":0,"setup":{"kit":[1,0,0,0,0,0,0,0],"style":{},"psi":80,"slots":[null,null,null],"bike":9,"position":"hoods"}}"#
    for method in ["GET","POST"] {
      let body: String? = method == "POST" ? setupBody : nil
      let req = try InFlite.request(path:setupPath,method:method,owner:owner,body:body)
      precondition(req.url?.absoluteString == "https://fitness.inflite.ai/api/fitness/astra-setup")
      precondition(req.httpMethod == method)
      precondition(req.timeoutInterval == 10)
      precondition(req.value(forHTTPHeaderField:"X-Inflite-Route-Owner") == owner)
      precondition(req.value(forHTTPHeaderField:"Origin") == InFlite.origin)
      precondition(req.httpBody == body.map { Data($0.utf8) })
      if body != nil { precondition(req.value(forHTTPHeaderField:"Content-Type") == "application/json") }
      do {
        _ = try InFlite.request(path:setupPath,method:method,owner:nil,body:body)
        fatalError("Setup request without a rider")
      } catch InFlite.Failure.invalid {}
    }
    for method in ["PUT","PATCH","DELETE"] { precondition(!InFlite.permitted(setupPath,method:method)) }
    do {
      _ = try InFlite.request(path:setupPath,method:"POST",owner:owner,body:String(repeating:"é",count:4097))
      fatalError("Oversized setup allowed")
    } catch InFlite.Failure.invalid {}
    precondition(InFlite.permitted("/api/fitness/acts/ride-1_5",method:"GET"))
    for path in [setupPath+"?x",setupPath+"/other","/api/fitness/me","/api/account/me","/api/fitness/acts/../me","/api/fitness/ride-stream",
      "/api/fitness/astra?x","https://example.com/api/fitness/astra","/api/fitness/acts/a/extra"] {
      for method in ["GET","POST"] { precondition(!InFlite.permitted(path,method:method)) }
    }
    let fit = Data([0,1,255,199])
    let form = try InFlite.request(path:"/api/fitness/acts",method:"POST",owner:owner,
      body:["file":fit.base64EncodedString(),"meta":"{\"id\":\"a\"}"])
    precondition(form.httpBody?.range(of:fit) != nil)
    precondition(form.value(forHTTPHeaderField:"Content-Type")?.hasPrefix("multipart/form-data; boundary=") == true)
    do {
      _ = try InFlite.request(path:"/api/fitness/acts",method:"POST",owner:owner,
        body:["file":fit.base64EncodedString(),"meta":String(repeating:"x",count:16385)])
      fatalError("Oversized metadata allowed")
    } catch InFlite.Failure.invalid {}
    let summary: [String: Any] = ["avgPwr":185, "avgCad":87, "moving":6000, "avgHr":160,
      "curve":["5":820, "120":415, "secret":"private"], "route":["private"]]
    let sampleRides: [[String: Any]] = [
      ["id":"a","sport":"ride","description":"private","start":1000,"sum":summary],
      ["sport":"run","start":1500,"sum":summary],
      ["sport":"ride","indoor":true,"start":2000,"sum":summary,"name":"private"],
      ["sport":"ride","sample":true,"start":3000,"sum":summary]]
    let stripped = try InFlite.rider(["id":owner,"signedIn":true,"name":"Alex","email":"private",
      "data":["profile":["ftp":250],"hidden":"private"],
      "acts":sampleRides])
    let text = String(decoding:try JSONSerialization.data(withJSONObject:stripped),as:UTF8.self)
    precondition(!text.contains("private"))
    precondition((stripped["acts"] as? [[String:Any]])?.count == 1)
    let history = stripped["history"] as? [[String:Any]]
    precondition(history?.count == 2 && history?.first?["id"] == nil)
    let historyForm = history?.last?["sum"] as? [String: Any]
    precondition(historyForm?["avgHr"] == nil && historyForm?["avgPwr"] as? Int == 185)
    precondition((historyForm?["curve"] as? [String:Int])?["5"] == 820)
    do { _ = try InFlite.rider(["signedIn":false,"id":owner]); fatalError("Unverified login") }
    catch InFlite.Failure.signedOut {}
    // Render the SwiftUI home with a fixture name, without signing in, connecting
    // to a peripheral or retrieving any user data.
    if CommandLine.arguments.count == 2 {
      _ = NSApplication.shared
      // The geometry and projection are testable even on a virtual Mac
      // without a Metal device. No real ride or sensor is involved.
      let preview = ChaseScene()
      preview.draw(panorama)
      let root = preview.scene.rootNode
      let sky = root.childNode(withName:"Astra skyline",recursively:false)
      let road = root.childNode(withName:"Astra road",recursively:false)
      guard let mesh = road?.geometry else { fatalError("Missing road") }
      precondition(mesh.sources(for:.texcoord).first?.vectorCount == mesh.sources(for:.vertex).first?.vectorCount)
      precondition(sky?.morpher?.targets.first?.materials.count == 3)
      preview.draw(panorama)
      precondition(road?.geometry === mesh)
      // MARK: Road mesh buffer (Metal follow-up)
      // One interleaved position · normal · uv buffer read by all three sources.
      let points = mesh.sources(for:.vertex).first, normals = mesh.sources(for:.normal).first
      precondition(points?.dataStride == 32 && normals?.dataStride == 32 && normals?.dataOffset == 12)
      precondition(mesh.sources(for:.texcoord).first?.dataOffset == 24 && points?.bytesPerComponent == 4)
      // MARK: end Road mesh buffer
      preview.resetSkyline()
      precondition(sky?.morpher == nil)
      preview.draw(chase)
      preview.draw(lagoon)
      let deep = preview.scene.rootNode.childNode(withName:"Astra deep rim",recursively:true)
      precondition(deep?.isHidden == false)
      let shell = preview.scene.rootNode.childNode(withName:"Astra aero shell",recursively:true)
      precondition(shell?.geometry is SCNShape && shell?.parent?.isHidden == false)
      preview.draw(marked)
      precondition(deep?.isHidden == true)
      precondition(shell?.parent?.isHidden == true)
      precondition(preview.eye.simdPosition.z > 3)
      precondition(preview.scene.rootNode.childNodes.count > 30)
      let host = Host()
      for _ in 0..<120 {
        if host.engineReady { break }
        try await Task.sleep(nanoseconds: 100_000_000)
      }
      precondition(host.engineReady)
      // Test the launch footprint on the smallest supported window as well
      // as the connected dashboard. These previews only use synthetic values.
      let output = URL(fileURLWithPath:CommandLine.arguments[1])
      try await capture(AstraWindow(host:host).welcome(rider:"Alex Morgan",online:true),
        width:1180,height:720,at:output)
      let directory = output.deletingLastPathComponent()
      // Home with a season of riding behind it, at the two laptop sizes it is
      // seen at most: 1440 × 900 (13-inch) and 1728 × 1117 (16-inch), then the
      // sign-in page at both. Astra-home.png above is a rider with nothing saved.
      let sampled = AstraWindow(host:host,sample:homeSample())
      try await capture(sampled.welcome(rider:"Alex Morgan",online:true),
        width:1440,height:900,at:directory.appendingPathComponent("Astra-home-1440.png"))
      try await capture(sampled.welcome(rider:"Alex Morgan",online:true),
        width:1728,height:1117,at:directory.appendingPathComponent("Astra-home-1728.png"))
      try await capture(AstraWindow(host:host).welcome(rider:nil,online:false),
        width:1440,height:900,at:directory.appendingPathComponent("Astra-home-login-1440.png"))
      try await capture(AstraWindow(host:host).welcome(rider:nil,online:false),
        width:1728,height:1117,at:directory.appendingPathComponent("Astra-home-login-1728.png"))
      let phoneData = try JSONSerialization.data(withJSONObject:[
        "link":String(repeating:"0",count:32),"proof":String(repeating:"0",count:64),
        "code":"000000","expiresIn":180])
      let phone = try PhoneChallenge.parse(phoneData)
      precondition(phone.image != nil)
      try await capture(VStack(spacing:14) { PhoneScan(challenge:phone) }
        .padding(24).foregroundStyle(.white).astraGlass(32)
        .frame(maxWidth:.infinity,maxHeight:.infinity).background(Skyline()),
        width:900,height:610,at:directory.appendingPathComponent("Astra-home-phone.png"))
      try await capture(AstraWindow(host:host).welcome(rider:"test_rider",online:true,standalone:true),
        width:900,height:610,at:directory.appendingPathComponent("Astra-home-standalone.png"))
      try await capture(AstraWindow(host:host).welcome(rider:"Example offline rider with a long name",online:false),
        width:900,height:610,at:directory.appendingPathComponent("Astra-home-offline.png"))
      try await capture(AstraWindow(host:host).welcome(rider:nil,online:false),
        width:1180,height:720,at:directory.appendingPathComponent("Astra-home-login.png"))
      try await capture(AstraWindow(host:host).welcome(rider:nil,online:false,page:.constant(.signIn)),
        width:900,height:610,at:directory.appendingPathComponent("Astra-home-access.png"))
      try await capture(AstraWindow(host:host).welcome(rider:nil,online:false,page:.constant(.licence)),
        width:900,height:610,at:directory.appendingPathComponent("Astra-home-licence.png"))
      try await capture(AstraWindow(host:host).welcome(rider:nil,online:false,page:.constant(.create)),
        width:900,height:610,at:directory.appendingPathComponent("Astra-home-create.png"))
      try await capture(AstraWindow(host:host).welcome(rider:nil,online:false,page:.constant(.recover)),
        width:900,height:610,at:directory.appendingPathComponent("Astra-home-recover.png"))
      try await capture(AstraWindow(host:host).welcome(rider:"test_rider",online:true,
        standalone:true,page:.constant(.renew)),
        width:900,height:610,at:directory.appendingPathComponent("Astra-home-renew.png"))
      let synthetic = "ASTRA-R" + String(repeating:"-0000",count:8)
      try await capture(AstraRecoveryReceipt(code:synthetic,done:{}).foregroundStyle(.white)
        .frame(maxWidth:.infinity,maxHeight:.infinity).background(Skyline()),
        width:900,height:610,at:directory.appendingPathComponent("Astra-home-recovery-card.png"))
      try await capture(fitting:AstraWindow(host:host).settings(standalone:true).background(.regularMaterial),
        width:360,at:directory.appendingPathComponent("Astra-home-settings.png"))
      let secondary = RideDisplays()
      secondary.values = ["road":"Glacier Ridge","next":"Next summit in 1.8 km",
        "Power":"245 W","Speed":"18.1 km/h","Grade":"+7.5%","Heart rate":"144 bpm",
        "Time":"24:13","Distance":"12.5 km","Climb":"314 m","Cadence":"87 rpm"]
      try await capture(RideData(displays:secondary),width:840,height:530,
        at:directory.appendingPathComponent("Astra-home-data.png"))
      try await shots(host:host,values:secondary.values,in:directory)
    }
    print("PASS Astra-only and InFlite sign-in, network isolation, Companion, upload and rider data")
  }

  // MARK: Native screenshots
  //
  // Every capture also writes a JPEG (at most 1280 px wide) beside the PNG.
  // With ASTRA_SHOTS=log the JPEGs go to standard output as base64 between
  // =====SHOT name===== and =====END===== lines, for the CI log; decode them
  // with `node .tools/astra-mac/shots.mjs <log> <dir>`. The log keeps under
  // about 4.5 MB: a shot past the budget prints =====SKIP name===== instead.
  @MainActor private static var logged = 0
  private static let budget = 4_400_000
  private static var logging: Bool { ProcessInfo.processInfo.environment["ASTRA_SHOTS"] == "log" }

  // The home, its popovers and the ride windows are dark by design
  // (preferredColorScheme), so one appearance covers them. AppKit sheets
  // follow the system and are drawn in both (capture(alert:)).
  @MainActor private static func capture<V:View>(_ frame:V,width:CGFloat,height:CGFloat,at output:URL) async throws {
    // Native buttons and switches require AppKit to draw them.
    let window = NSWindow(contentRect:NSRect(x:0,y:0,width:width,height:height),
      styleMask:[.borderless],backing:.buffered,defer:false)
    window.appearance = NSAppearance(named:.darkAqua)
    let root = frame.frame(width:width,height:height).environment(\.colorScheme,.dark)
    let view = NSHostingView(rootView:root)
    window.contentView = view
    window.orderFrontRegardless()
    defer { window.orderOut(nil) }
    try await Task.sleep(nanoseconds:450_000_000)
    view.layoutSubtreeIfNeeded()
    view.displayIfNeeded()
    precondition(view.bounds.width == width && view.bounds.height == height)
    guard let bitmap = view.bitmapImageRepForCachingDisplay(in:view.bounds) else { fatalError("No bitmap") }
    view.cacheDisplay(in:view.bounds,to:bitmap)
    guard let png = bitmap.representation(using:.png,properties:[:]) else { fatalError("No SwiftUI preview") }
    precondition(png.count>8000,"Empty native screen")
    try png.write(to:output)
    try shot(bitmap,name:output.deletingPathExtension().lastPathComponent + "-dark",dark:true,
      in:output.deletingLastPathComponent())
  }

  /// A view as tall as its content at this width: popovers and small cards.
  @MainActor private static func capture<V:View>(fitting frame:V,width:CGFloat,at output:URL) async throws {
    let probe = NSHostingView(rootView:frame.frame(width:width).environment(\.colorScheme,.dark))
    let height = max(40,ceil(probe.fittingSize.height))
    try await capture(frame,width:width,height:height,at:output)
  }

  /// An AppKit sheet (NSAlert) drawn without a parent window, in light and dark.
  @MainActor private static func capture(alert:NSAlert,name:String,in directory:URL) async throws {
    for dark in [true,false] {
      alert.window.appearance = NSAppearance(named:dark ? .darkAqua : .aqua)
      alert.layout()
      alert.window.orderFrontRegardless()
      defer { alert.window.orderOut(nil) }
      try await Task.sleep(nanoseconds:300_000_000)
      guard let view = alert.window.contentView,
        let bitmap = view.bitmapImageRepForCachingDisplay(in:view.bounds) else { fatalError("No alert bitmap") }
      view.cacheDisplay(in:view.bounds,to:bitmap)
      try shot(bitmap,name:name + (dark ? "-dark" : "-light"),dark:dark,in:directory)
    }
  }

  @MainActor private static func shot(_ bitmap:NSBitmapImageRep,name:String,dark:Bool,in directory:URL) throws {
    let scale = min(1,1280/CGFloat(max(1,bitmap.pixelsWide)))
    let width = max(1,Int(CGFloat(bitmap.pixelsWide)*scale)), height = max(1,Int(CGFloat(bitmap.pixelsHigh)*scale))
    guard let small = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:width,pixelsHigh:height,
      bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,
      bytesPerRow:0,bitsPerPixel:0), let context = NSGraphicsContext(bitmapImageRep:small) else { fatalError("No JPEG canvas") }
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = context
    context.imageInterpolation = .high
    // JPEG has no alpha: lay transparent corners on the appearance's own ground.
    (dark ? NSColor(calibratedWhite:0.11,alpha:1) : NSColor(calibratedWhite:0.93,alpha:1)).setFill()
    NSRect(x:0,y:0,width:width,height:height).fill()
    bitmap.draw(in:NSRect(x:0,y:0,width:width,height:height),from:.zero,operation:.sourceOver,
      fraction:1,respectFlipped:false,hints:nil)
    NSGraphicsContext.restoreGraphicsState()
    guard let jpeg = small.representation(using:.jpeg,properties:[.compressionFactor:0.65]) else { fatalError("No JPEG") }
    precondition(jpeg.count > 1500,"Empty native screen: " + name)
    try jpeg.write(to:directory.appendingPathComponent(name + ".jpg"))
    guard logging else { return }
    let text = Array(jpeg.base64EncodedString().utf8)
    guard logged + text.count <= budget else {
      print("=====SKIP " + name + "=====")
      return
    }
    logged += text.count
    print("=====SHOT " + name + "=====")
    for start in stride(from:0,to:text.count,by:4000) {
      print(String(decoding:text[start..<min(start+4000,text.count)],as:UTF8.self))
    }
    print("=====END=====")
    fflush(stdout)
  }

  /// A season of riding for the Home screenshots: synthetic, like every value here.
  @MainActor private static func homeSample() -> HomeSample {
    let calendar = WeekStrip.gregorian
    let today = Date()
    let rode: [Int] = [0,1,3,4,6,9,12].compactMap { back -> Int? in
      guard let date = calendar.date(byAdding:.day,value:-back,to:today) else { return nil }
      let parts = calendar.dateComponents([.year,.month,.day],from:date)
      guard let year = parts.year, let month = parts.month, let day = parts.day else { return nil }
      return year*10000 + month*100 + day
    }
    let season: [Int] = [calendar.component(.year,from:today),52,1240,12480,48,3690,86,3,5,4,6,2,4,5,3,4,6,4,2]
    let fields: [String:Any] = ["rides":52,"peaks":7,"distance":1240,"imperial":false,
      "crossing":[5,16,31],"frame":1,"jersey":1,"last":"Volcano Circuit","region":"coast",
      "favorites":["Volcano Circuit","Monte Fiamma","Seven regions"],"gain":12480,
      "year":season,"days":rode,"weekly":"Lago Alba","weeklyDistance":12,"weeklyWon":true,
      "tour":[2,5],"tourStage":"Solara","tourKind":"Individual time trial"]
    return HomeSample(passport:RidePassport(fields),
      paired:[.trainer:SensorLink(id:"sample-trainer",name:"KICKR CORE 4F2A",offersPower:true),
        .heart:SensorLink(id:"sample-heart",name:"HRM-Dual")])
  }

  /// The rest of the native screens: account and settings popovers, Bluetooth
  /// notices, the sign-in bar, ride data and Metal windows, and AppKit sheets.
  /// Synthetic values only; nothing signs in or connects.
  @MainActor private static func shots(host:Host,values:[String:String],in directory:URL) async throws {
    func url(_ name:String) -> URL { directory.appendingPathComponent("Astra-" + name + ".png") }
    let window = AstraWindow(host:host)
    let ground = Color(red:0.024,green:0.055,blue:0.102)
    // The smallest window, with the same season of riding as the large shots.
    try await capture(AstraWindow(host:host,sample:homeSample()).welcome(rider:"Alex Morgan",online:true),
      width:900,height:610,at:url("home-compact"))
    // Popovers are drawn at the size of their content, as AppKit sizes them.
    try await capture(fitting:window.accountCard("Alex Morgan",online:true,standalone:false).background(ground),
      width:320,at:url("account-inflite"))
    try await capture(fitting:window.accountCard("test_rider",online:true,standalone:true).background(ground),
      width:320,at:url("account-astra"))
    try await capture(fitting:window.accountCard("Example offline rider",online:false,standalone:false).background(ground),
      width:320,at:url("account-offline"))
    try await capture(fitting:window.settings(standalone:false).background(ground),width:340,at:url("settings-inflite"))
    // The sidebar's Devices heading in each state Bluetooth can be in, ready first.
    try await capture(fitting:VStack(alignment:.leading,spacing:14) {
      ForEach([BluetoothStatus.Availability.ready,.off,.denied,.resetting,.unsupported],id:\.self) { state in
        let status = BluetoothStatus(availability:state)
        VStack(alignment:.leading,spacing:6) {
          HStack(alignment:.firstTextBaseline,spacing:6) {
            Text("Devices").font(.system(size:11,weight:.semibold)).opacity(0.8)
            Spacer(minLength:0)
            BluetoothHeader(status:status,compact:true)
          }.frame(height:18)
          BluetoothNotice(status:status)
        }
      }
    }.padding(16).frame(width:236).background(ground).foregroundStyle(.white),width:236,at:url("bluetooth"))
    try await capture(VStack(spacing:0) { SignInHeader {}; Color.white },width:500,height:150,at:url("signin-sheet"))
    try await capture(RideData(displays:RideDisplays()),width:840,height:530,at:url("data-waiting"))
    let wide = RideDisplays()
    wide.values = values.merging(["profile":"001122334455667788990099887766554433221100112233445566778899"
      + "000102"]) { _, new in new }
    try await capture(RideData(displays:wide),width:1600,height:900,at:url("data-wide"))
    let feed = HUDFeed()
    feed.values = values
    let road = LinearGradient(colors:[Color(red:0.36,green:0.55,blue:0.74),Color(red:0.09,green:0.17,blue:0.12)],
      startPoint:.top,endPoint:.bottom)
    try await capture(MetalRideHUD(feed:feed).background(road),width:1000,height:620,at:url("metal-hud"))
    try await capture(RideWaiting(size:22).foregroundStyle(.white).frame(maxWidth:.infinity,maxHeight:.infinity)
      .background(Color(red:0.035,green:0.13,blue:0.18)),width:1000,height:620,at:url("metal-waiting"))
    try await capture(alert:RideDisplays.endRideAlert(),name:"Astra-end-ride",in:directory)
    let choices = [Devices.pickerItem(name:"KICKR CORE",id:UUID(),rssi:-52,connected:false),
      Devices.pickerItem(name:"Tacx Neo",id:UUID(),rssi:-81,connected:false)]
    try await capture(alert:Devices.pickerAlert(Devices.pickerKind(0x1826),choices:choices).0,
      name:"Astra-pair-trainer",in:directory)
  }
}
