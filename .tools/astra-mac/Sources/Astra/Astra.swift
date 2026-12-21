#if canImport(Sparkle)
import Sparkle
#endif
import SwiftUI

@MainActor final class Life: NSObject, NSApplicationDelegate {
  let host = Host()
  #if canImport(Sparkle)
  var updater: SPUStandardUpdaterController?
  #endif
  // Diagnostics start in every build. The ad hoc release has no Sparkle, and
  // starting them only alongside the updater left it without MetricKit crash
  // reports or the uncaught-exception note.
  func applicationDidFinishLaunching(_ notification: Notification) {
    AstraDiagnostics.shared.start()
    #if canImport(Sparkle)
    if Bundle.main.object(forInfoDictionaryKey: "SUFeedURL") != nil {
      updater = SPUStandardUpdaterController(
        startingUpdater: true, updaterDelegate: nil, userDriverDelegate: nil)
    }
    #endif
  }
  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
  // Quit once the page has saved the unfinished ride and the trainer release
  // has had at least 0.85 s to go out. A hung page cannot hold the quit for
  // more than five seconds.
  private var quitting = false, rideSaved = false, released = false, answered = false
  func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
    guard !quitting else { return .terminateCancel }
    quitting = true
    host.suspend { [weak self] in
      self?.rideSaved = true
      self?.finishQuit(sender, force: false)
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.85) { [weak self] in
      self?.released = true
      self?.finishQuit(sender, force: false)
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
      self?.finishQuit(sender, force: true)
    }
    return .terminateLater
  }
  private func finishQuit(_ sender: NSApplication, force: Bool) {
    guard !answered, force || (rideSaved && released) else { return }
    answered = true
    sender.reply(toApplicationShouldTerminate: true)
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
      CommandGroup(after: .help) {
        Button("Contact support…") { AstraDiagnostics.shared.contact() }
        Button("Save diagnostics…") { AstraDiagnostics.shared.export() }
      }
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
