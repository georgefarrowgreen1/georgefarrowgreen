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
  @MainActor private func move(to screen: NSScreen) {
    guard let window = app.host.view.window else { return }
    let frame = screen.visibleFrame
    let wasFull = window.styleMask.contains(.fullScreen)
    if wasFull { window.toggleFullScreen(nil) }
    DispatchQueue.main.asyncAfter(deadline: .now() + (wasFull ? 0.75 : 0)) {
      guard !window.styleMask.contains(.fullScreen) else { return }
      window.setFrame(frame, display: true, animate: false)
      window.saveFrame(usingName: "AstraRideWindow")
      if wasFull { window.toggleFullScreen(nil) }
    }
  }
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
        Button("Toggle full screen") { app.host.view.window?.toggleFullScreen(nil) }
          .keyboardShortcut("f", modifiers: [.command, .shift])
        ForEach(NSScreen.screens, id: \.self) { screen in
          Button("Ride on " + screen.localizedName) { move(to: screen) }
        }
      }
    }
  }
}
