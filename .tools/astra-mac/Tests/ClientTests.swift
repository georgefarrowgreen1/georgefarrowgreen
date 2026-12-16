import Foundation
import WebKit
import MetalKit
import SwiftUI

@main struct ClientTests {
  @MainActor static func main() async throws {
    precondition(RouteProfile.decode(String(repeating: "99", count: 33)) == Array(repeating: Float(1), count: 33))
    precondition(RouteProfile.decode(String(repeating: "0x", count: 33)) == nil)
    precondition(RouteProfile.decode("99") == nil)
    if MTLCreateSystemDefaultDevice() != nil { precondition(TerrainPass.shared != nil) }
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
    let r = try InFlite.request(path:"/api/fitness/astra",method:"POST",owner:owner,body:json)
    precondition(r.url?.absoluteString == "https://fitness.inflite.ai/api/fitness/astra")
    precondition(r.value(forHTTPHeaderField:"X-Inflite-Route-Owner") == owner)
    precondition(r.value(forHTTPHeaderField:"Origin") == "https://fitness.inflite.ai")
    precondition(r.httpBody == Data(json.utf8))
    precondition(InFlite.permitted("/api/fitness/acts/ride-1_5",method:"GET"))
    for path in ["/api/fitness/me","/api/account/me","/api/fitness/acts/../me",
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
    let stripped = try InFlite.rider(["id":owner,"signedIn":true,"name":"Alex","email":"private",
      "data":["profile":["ftp":250],"hidden":"private"],
      "acts":[["id":"a","sport":"ride","description":"private"],["sport":"run"],["sport":"ride","indoor":true]]])
    let text = String(decoding:try JSONSerialization.data(withJSONObject:stripped),as:UTF8.self)
    precondition(!text.contains("private"))
    precondition((stripped["acts"] as? [[String:Any]])?.count == 1)
    do { _ = try InFlite.rider(["signedIn":false,"id":owner]); fatalError("Unverified login") }
    catch InFlite.Failure.signedOut {}
    // Render the SwiftUI home with a fixture name, without signing in, connecting
    // to a peripheral or retrieving any user data.
    if CommandLine.arguments.count == 2 {
      _ = NSApplication.shared
      let host = Host()
      for _ in 0..<120 {
        if host.engineReady { break }
        try await Task.sleep(nanoseconds: 100_000_000)
      }
      precondition(host.engineReady)
      let frame = AstraWindow(host: host).welcome(rider:"Alex Morgan", online:true)
        .frame(width:1180,height:720).environment(\.colorScheme,.dark)
      // Native buttons and switches require AppKit to draw them.
      let window = NSWindow(contentRect:NSRect(x:0,y:0,width:1180,height:720),
        styleMask:[.borderless],backing:.buffered,defer:false)
      let view = NSHostingView(rootView:frame)
      window.contentView = view
      window.orderFrontRegardless()
      try await Task.sleep(nanoseconds: 400_000_000)
      view.layoutSubtreeIfNeeded()
      view.displayIfNeeded()
      guard let bitmap = view.bitmapImageRepForCachingDisplay(in:view.bounds) else { fatalError("No bitmap") }
      view.cacheDisplay(in:view.bounds,to:bitmap)
      window.orderOut(nil)
      guard let png = bitmap.representation(using:.png, properties:[:])
      else { fatalError("No SwiftUI preview") }
      try png.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
    }
    print("PASS Astra sign-in returns, network allowlist, Companion, upload and rider data")
  }
}
