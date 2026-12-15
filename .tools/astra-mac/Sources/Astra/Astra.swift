#if canImport(Sparkle)
import Sparkle
#endif
import SwiftUI

struct RideWindow: NSViewRepresentable {
  let host: Host
  func makeNSView(context: Context) -> NSView { host.view }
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
      RideWindow(host: app.host).frame(minWidth: 900, minHeight: 610).ignoresSafeArea()
    }
    .defaultSize(width: 1420, height: 890)
    .commands {
      #if canImport(Sparkle)
      CommandGroup(after: .appInfo) {
        Button("Check for Updates…") { app.updater?.checkForUpdates(nil) }
          .disabled(Bundle.main.object(forInfoDictionaryKey: "SUFeedURL") == nil)
      }
      #endif
      CommandMenu("Ride") {
        Button("Pause and release trainer") { app.host.sleep() }.keyboardShortcut(
          ".", modifiers: .command)
        Button("Close sign-in") { app.host.cancelSignIn() }.keyboardShortcut(
          "w", modifiers: [.command, .shift])
        Divider()
        Button("Move to next display") {
          guard let window = NSApp.keyWindow, let screen = window.screen,
            let i = NSScreen.screens.firstIndex(of: screen)
          else { return }
          let next = NSScreen.screens[(i + 1) % NSScreen.screens.count]
          window.setFrame(next.visibleFrame, display: true, animate: true)
        }.disabled(NSScreen.screens.count < 2)
      }
    }
  }
}
