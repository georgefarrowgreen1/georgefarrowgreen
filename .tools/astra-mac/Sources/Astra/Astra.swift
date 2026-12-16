#if canImport(Sparkle)
import Sparkle
#endif
import SwiftUI

struct RideWindow: NSViewRepresentable {
  let host: Host
  func makeNSView(context: Context) -> NSView {
    DispatchQueue.main.async { host.view.window?.setFrameAutosaveName("AstraRideWindow") }
    return host.view
  }
  func updateNSView(_ view: NSView, context: Context) {}
}

@MainActor final class Life: NSObject, NSApplicationDelegate {
  let host = Host()
  #if canImport(Sparkle)
  var updater: SPUStandardUpdaterController?
  func applicationDidFinishLaunching(_ notification: Notification) {
    if Bundle.main.object(forInfoDictionaryKey: "SUFeedURL") != nil {
      updater = SPUStandardUpdaterController(
        startingUpdater: true, updaterDelegate: nil, userDriverDelegate: nil)
    }
  }
  #endif
  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
  func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
    host.sleep()
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.85) {
      sender.reply(toApplicationShouldTerminate: true)
    }
    return .terminateLater
  }
}

@main struct AstraApp: App {
  @NSApplicationDelegateAdaptor(Life.self) private var app
  var body: some Scene {
    Window("Astra", id: "astra") {
      AstraWindow(host: app.host).frame(minWidth: 900, minHeight: 610).ignoresSafeArea()
    }
    .defaultSize(width: 1420, height: 890)
    .commands {
      CommandGroup(after: .appInfo) {
        Button("Check for Ride Updates…") { app.host.updates() }
        Button("Restore Bundled Ride Engine…") { app.host.updates(restore: true) }
      }
      #if canImport(Sparkle)
      CommandGroup(after: .appInfo) {
        Button("Check for Updates…") { app.updater?.checkForUpdates(nil) }
          .disabled(Bundle.main.object(forInfoDictionaryKey: "SUFeedURL") == nil)
      }
      #endif
      CommandMenu("Ride") {
        Button("Pause and release trainer") { app.host.sleep() }.keyboardShortcut(
          ".", modifiers: .command)
        Button("Close sign-in") { if app.host.showingLogin { app.host.cancelSignIn() } }.keyboardShortcut(
          "w", modifiers: [.command, .shift])
        Divider()
        Button("Toggle full screen") { app.host.view.window?.toggleFullScreen(nil) }
          .keyboardShortcut("f", modifiers: [.command, .shift])
        DisplayMenu(displays: app.host.displays)
      }
    }
  }
}
