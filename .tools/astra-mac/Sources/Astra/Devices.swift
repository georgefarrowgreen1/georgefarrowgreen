import AppKit
import Combine
import CoreBluetooth

typealias Reply = (Any?, String?) -> Void

// Local fan adapters watch this one private file and ignore samples older
// than five seconds. No sensor data, account IDs or network credentials.
final class FanOutput {
  private let root: URL
  private var folder: URL { root.appendingPathComponent("Accessories") }
  private var file: URL { folder.appendingPathComponent("fan.json") }
  private var active = false
  init(root: URL = URL.applicationSupportDirectory.appendingPathComponent("Astra")) {
    self.root = root
  }
  private func linked(_ url: URL) -> Bool {
    (try? url.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink) == true
  }
  func stop() {
    guard active else { return }
    active = false
    if !linked(root), !linked(folder), !linked(file) { try? FileManager.default.removeItem(at: file) }
  }
  func publish(_ demand: Int) throws {
    if demand == 0 { stop(); return }
    guard (20...100).contains(demand), demand % 5 == 0, !linked(root), !linked(folder), !linked(file)
    else { throw CocoaError(.fileWriteNoPermission) }
    try FileManager.default.createDirectory(
      at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    let bytes = try JSONSerialization.data(withJSONObject: ["percent": demand])
    try bytes.write(to: file, options: .atomic)
    active = true
  }
}

// What Home shows above the pairing controls. Core Bluetooth answers on the
// main queue, so this only ever changes there.
final class BluetoothStatus: ObservableObject {
  enum Availability: Equatable { case ready, off, denied, restricted, unsupported, resetting }
  static let shared = BluetoothStatus()
  static let privacyPane = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Bluetooth")!
  @Published private(set) var availability: Availability = .ready
  // Set by Devices. Reading it starts Core Bluetooth.
  fileprivate var probe: (() -> CBManagerState)?
  init(availability: Availability = .ready) { self.availability = availability }
  var canPair: Bool { availability == .ready }
  var summary: String {
    switch availability {
    case .ready: return "Mac Bluetooth"
    case .off: return "Bluetooth is off"
    case .denied: return "Bluetooth not allowed"
    case .restricted: return "Bluetooth restricted"
    case .unsupported: return "Bluetooth unavailable"
    case .resetting: return "Bluetooth restarting"
    }
  }
  var detail: String? {
    switch availability {
    case .ready: return nil
    case .off: return "Bluetooth is off. Turn it on in Control Center to pair sensors."
    case .denied: return "Astra isn’t allowed to use Bluetooth. Open System Settings › Privacy & Security › Bluetooth and turn on Astra."
    case .restricted: return "Bluetooth is restricted on this Mac by a profile or Screen Time."
    case .unsupported: return "Bluetooth unavailable. This Mac does not offer Bluetooth Low Energy."
    case .resetting: return "Bluetooth is restarting. Pairing returns in a moment."
    }
  }
  static func availability(_ state: CBManagerState, _ permission: CBManagerAuthorization) -> Availability? {
    switch permission {
    case .denied: return .denied
    case .restricted: return .restricted
    default: break
    }
    switch state {
    case .poweredOn: return .ready
    case .poweredOff: return .off
    case .unauthorized: return .denied
    case .unsupported: return .unsupported
    case .resetting: return .resetting
    case .unknown: return nil
    @unknown default: return nil
    }
  }
  fileprivate func update(_ state: CBManagerState) {
    let permission = CBManager.authorization
    if let next = Self.availability(state, permission) { return set(next) }
    // Still starting. Permission granted since the last answer is enough to offer Pair.
    if permission != .denied, permission != .restricted, availability == .denied || availability == .restricted {
      set(.ready)
    }
  }
  // Permission is read without a central manager, so Home never prompts.
  // Only an app already allowed starts Core Bluetooth to learn the power state.
  func refresh() {
    switch CBManager.authorization {
    case .denied: set(.denied)
    case .restricted: set(.restricted)
    case .allowedAlways: update(probe?() ?? .unknown)
    default: set(.ready)
    }
  }
  func openPrivacySettings() { NSWorkspace.shared.open(Self.privacyPane) }
  private func set(_ next: Availability) { if availability != next { availability = next } }
}

// The app exposes only the standard cycling services used by the recorder.
// Control-point indications go back to the same FTMS queue as on the web.
final class Devices: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
  // Home shows the radio's state itself, so the system alert stays off.
  private lazy var radio = CBCentralManager(
    delegate: self, queue: .main, options: [CBCentralManagerOptionShowPowerAlertKey: false])
  // Stable IDs identify the sensor. A fresh token identifies each connection
  // so a delayed WebKit message cannot affect a newly reconnected trainer.
  private struct Link {
    let peripheral: CBPeripheral
    let token = UUID().uuidString
    var identity: [String: String] {
      ["id": peripheral.identifier.uuidString, "name": peripheral.name ?? "Sensor", "link": token]
    }
  }
  private var selected: [String: Link] = [:]
  private var offered: [UUID: CBPeripheral] = [:]
  private var request: (service: CBUUID, reply: Reply)?
  private var pending: [String: Reply] = [:]
  private var generation: [String: UUID] = [:]
  private var remembered: UUID?
  private var deadlines: [UUID: DispatchWorkItem] = [:]
  private var releasing = Set<UUID>()
  private var connecting: CBPeripheral?
  private var timer: Timer?
  // Only a scan started for the current request may offer or connect.
  private var scanning = false
  // The device picker is a sheet, so rides, heartbeats and WebKit keep running.
  private var picker: (sheet: NSAlert, window: NSWindow)?
  var emit: (([String: Any]) -> Void)?
  var trainerPowerAvailable: ((String) -> Void)?
  // Standard SIG services only. A ride patch can add decoders for any
  // characteristic exposed here without gaining access to arbitrary devices.
  private let supported = [0x180D, 0x1818, 0x1816, 0x1826, 0x1814, 0x181A, 0xFC82]
  private let auxiliary = [0x180F, 0x180A]
  // Zwift Click v2 advertises FC82. Click v1, Play and Ride advertise the
  // longer service. Both speak on the same two characteristics. The web
  // bridge knows them as FC02 (buttons) and FC03 (the RideOn handshake).
  private let playService = CBUUID(string: "00000001-19CA-4651-86E5-FA29DCDD09D1")
  private let shifterNotify = CBUUID(string: "00000002-19CA-4651-86E5-FA29DCDD09D1")
  private let shifterWrite = CBUUID(string: "00000003-19CA-4651-86E5-FA29DCDD09D1")
  private let rideOn = Data([0x52, 0x69, 0x64, 0x65, 0x4F, 0x6E])
  private var shifterService: [UUID: CBService] = [:]
  private let metadata = [0x2A19: "battery", 0x2A29: "manufacturer", 0x2A24: "model", 0x2A26: "firmware"]
  private var signal: [UUID: Int] = [:]
  private var details: [UUID: [String: Any]] = [:]
  private var lastRead: [UUID: Date] = [:]
  private var lastBattery: [UUID: Date] = [:]
  override init() {
    super.init()
    BluetoothStatus.shared.probe = { [weak self] in self?.radio.state ?? .unknown }
    // Know the state before Home first draws, so the Devices list opens as it
    // is rather than animating a notice in. Until Core Bluetooth answers, the
    // state stays neutral (ready to pair, nothing orange).
    BluetoothStatus.shared.refresh()
  }
  // Common modes, so a timeout still fires while another panel is modal.
  private func schedule(_ seconds: TimeInterval, _ fire: @escaping () -> Void) {
    timer?.invalidate()
    let next = Timer(timeInterval: seconds, repeats: false) { _ in fire() }
    RunLoop.main.add(next, forMode: .common)
    timer = next
  }
  private func endScan() {
    guard scanning else { return }
    scanning = false
    if radio.state == .poweredOn { radio.stopScan() }
  }
  enum ScanAction { case offer, connect, ignore }
  static func scanAction(for discovered: UUID, remembered: UUID?) -> ScanAction {
    guard let remembered else { return .offer }
    return discovered == remembered ? .connect : .ignore
  }
  // The first FTMS feature word describes measurements. A power target
  // in the second word only indicates resistance control.
  static func reportsPower(_ features: [UInt8]) -> Bool {
    features.count >= 8 && features[1] & 0x40 != 0
  }
  static func offersCyclingPower(_ service: CBService) -> Bool {
    service.uuid == CBUUID(string: "1818") && service.characteristics?.contains(where: {
      $0.uuid == CBUUID(string: "2A63") && ($0.properties.contains(.notify) || $0.properties.contains(.indicate))
    }) == true
  }
  // Home only needs capability, so leave subscriptions and control to the
  // recorder. An optional feature read must never gate or release the link.
  func inspectTrainerPower(_ id: String) {
    guard let p = selected[id]?.peripheral, matches(p, number(0x1826)) else { return }
    if p.services?.contains(where: Self.offersCyclingPower) == true {
      trainerPowerAvailable?(id)
    } else if let ftms = p.services?.first(where: { $0.uuid == number(0x1826) }),
      let features = ftms.characteristics?.first(where: { $0.uuid == number(0x2ACC) && $0.properties.contains(.read) }) {
      p.readValue(for: features)
    }
  }
  static func validWrite(_ bytes: [Int], _ uuid: Int, _ service: Int) -> Bool {
    guard let opcode = bytes.first, bytes.allSatisfy({ (0...255).contains($0) }) else { return false }
    // Every bound comes from the shared contract (Contract.swift).
    typealias C = Contract.FTMS
    if uuid == C.powerControl && service == C.powerService { return bytes == C.powerBytes }
    guard uuid == C.control && service == C.service else { return false }
    guard C.sizes[opcode] == bytes.count else { return false }
    if opcode == 17 {
      let wind = Int(Int16(bitPattern: UInt16(bytes[1] | (bytes[2] << 8))))
      let grade = Int(Int16(bitPattern: UInt16(bytes[3] | (bytes[4] << 8))))
      return C.wind.contains(wind) && C.grade.contains(grade)
        && C.crr.contains(bytes[5]) && C.cw.contains(bytes[6])
    }
    guard let allowed = C.parameters[opcode] else { return true }
    return allowed.contains(bytes[1])
  }
  private func number(_ n: Int) -> CBUUID { CBUUID(string: String(format: "%04X", n)) }
  private func isShifter(_ uuid: CBUUID) -> Bool { uuid == number(0xFC82) || uuid == playService }
  private func shifterCharacteristic(_ p: CBPeripheral, _ uuid: Int) -> CBCharacteristic? {
    guard let service = shifterService[p.identifier] else { return nil }
    let wanted = uuid == 0xFC02 ? shifterNotify : uuid == 0xFC03 ? shifterWrite : nil
    guard let wanted else { return nil }
    return service.characteristics?.first { $0.uuid == wanted }
  }
  // The RideOn handshake. A controller that accepts only acknowledged
  // writes drops an unacknowledged one, and then never sends its buttons.
  private func greet(_ p: CBPeripheral) {
    guard let rx = shifterCharacteristic(p, 0xFC03) else { return }
    let type: CBCharacteristicWriteType =
      rx.properties.contains(.writeWithoutResponse) || !rx.properties.contains(.write) ? .withoutResponse : .withResponse
    p.writeValue(rideOn, for: rx, type: type)
  }
  private func key(_ p: CBPeripheral, _ c: CBCharacteristic, _ op: String) -> String {
    p.identifier.uuidString + "/" + c.uuid.uuidString + "/" + op
  }
  // Core Bluetooth invalidates services on disconnect. A callback from a
  // retired service must not settle a pending request with the same UUID.
  private func current(_ p: CBPeripheral, _ c: CBCharacteristic) -> Bool {
    selected[p.identifier.uuidString]?.peripheral === p &&
      p.services?.contains(where: { $0 === c.service }) == true
  }
  // Control has an independent native deadline. WebKit can hang while a
  // trainer keeps its last target. Only a live recorder tick renews it.
  private func disarm(_ p: CBPeripheral) {
    deadlines.removeValue(forKey: p.identifier)?.cancel()
  }
  // A hardware stop or revoked permission can leave the BLE link alive.
  // Retire the deadline before forwarding the notification to WebKit so
  // expiry cannot stop another app's workout or drop a shared power meter.
  static func endsTrainerControl(_ uuid: Int, _ bytes: [UInt8]) -> Bool {
    if uuid == 0x2ADA, let status = bytes.first {
      return [0x01, 0x02, 0x03, 0xFF].contains(status)
    }
    guard uuid == 0x2AD9, bytes.count >= 3, bytes[0] == 0x80 else { return false }
    return bytes[2] == 5 || (bytes[1] == 8 && bytes[2] == 1) || (bytes[1] == 0 && bytes[2] != 1)
  }
  private func arm(_ p: CBPeripheral) {
    disarm(p)
    let expiry = DispatchWorkItem { [weak self, weak p] in
      guard let self, let p, self.selected[p.identifier.uuidString]?.peripheral === p else { return }
      self.release(p)
    }
    deadlines[p.identifier] = expiry
    DispatchQueue.main.asyncAfter(deadline: .now() + 8, execute: expiry)
  }
  private func matches(_ p: CBPeripheral, _ service: CBUUID) -> Bool {
    !releasing.contains(p.identifier) && p.state == .connected &&
      p.services?.contains(where: { $0.uuid == service }) == true
  }
  private func profiles(_ p: CBPeripheral) -> [[String: Any]] {
    if shifterService[p.identifier] != nil {
      return [["uuid": 0xFC82, "characteristics": [
        ["uuid": 0xFC02, "read": false, "notify": true, "indicate": false, "write": false],
        ["uuid": 0xFC03, "read": false, "notify": false, "indicate": false, "write": true],
      ]]]
    }
    return (p.services ?? []).compactMap { s -> [String: Any]? in
      guard let service = Int(s.uuid.uuidString, radix: 16), supported.contains(service) else { return nil }
      let traits = (s.characteristics ?? []).compactMap { c -> [String: Any]? in
        guard let uuid = Int(c.uuid.uuidString, radix: 16) else { return nil }
        return ["uuid": uuid, "read": c.properties.contains(.read), "notify": c.properties.contains(.notify),
                "indicate": c.properties.contains(.indicate),
                "write": c.properties.contains(.write) && ((service == 0x1826 && uuid == 0x2AD9) ||
                  (service == 0x1818 && uuid == 0x2A66))]
      }
      return ["uuid": service, "characteristics": traits]
    }
  }
  func perform(_ q: [String: Any], _ reply: @escaping Reply) {
    // The engine asks once what this host accepts. Older hosts answer this
    // with an invalid-service error, and the engine keeps contract 1.
    if q["action"] as? String == "contract" { return reply(Contract.FTMS.statement, nil) }
    guard let op = q["action"] as? String, let code = q["service"] as? Int, (supported + auxiliary).contains(code)
    else {
      return reply(nil, "Invalid cycling service.")
    }
    let service = number(code)
    if op == "pair" || op == "reconnect" {
      guard supported.contains(code) else { return reply(nil, "Select a fitness sensor.") }
      guard request == nil else { return reply(nil, "Finish the current pairing first.") }
      if op == "reconnect" {
        guard let id = q["id"] as? String, let key = UUID(uuidString: id)
        else { return reply(nil, "No remembered sensor.") }
        if let link = selected[key.uuidString] {
          guard matches(link.peripheral, service) else { return reply(nil, "Sensor service unavailable.") }
          return reply(link.identity, nil)
        }
        remembered = key
      }
      request = (service, reply)
      offered.removeAll()
      signal = signal.filter { selected[$0.key.uuidString] != nil }
      // Core Bluetooth can remain unknown during permission changes. Do not
      // leave every control on the home screen disabled indefinitely.
      if radio.state == .unknown {
        schedule(remembered == nil ? 20 : 2) { [weak self] in
          self?.finish(nil, "Bluetooth is not ready yet. Allow Astra in System Settings, under Privacy & Security, then Bluetooth, and try again.")
        }
      } else { centralManagerDidUpdateState(radio) }
      return
    }
    // Older ride engines and native home controls omit the token.
    guard let id = q["id"] as? String, let link = selected[id],
      q["link"] == nil || q["link"] as? String == link.token,
      !releasing.contains(link.peripheral.identifier) else {
      return reply(nil, "Sensor disconnected.")
    }
    let p = link.peripheral
    if op == "heartbeat", code == 0x1826 {
      if deadlines[p.identifier] != nil { arm(p) }
      return reply(true, nil)
    }
    if op == "profiles" { return reply(profiles(p), nil) }
    if op == "diagnostics" {
      if Date().timeIntervalSince(lastRead[p.identifier] ?? .distantPast) > 5 {
        p.readRSSI()
        lastRead[p.identifier] = Date()
      }
      if Date().timeIntervalSince(lastBattery[p.identifier] ?? .distantPast) > 90,
        let power = p.services?.first(where: { $0.uuid == number(0x180F) }),
        let battery = power.characteristics?.first(where: { $0.uuid == number(0x2A19) && $0.properties.contains(.read) }) {
        p.readValue(for: battery)
        lastBattery[p.identifier] = Date()
      }
      var info = details[p.identifier] ?? [:]
      info["rssi"] = signal[p.identifier]
      info["services"] = (p.services ?? []).map { $0.uuid.uuidString }
      info["connected"] = p.state == .connected
      return reply(info, nil)
    }
    if op == "disconnect" {
      release(p)
      return reply(true, nil)
    }
    guard let u = q["uuid"] as? Int, (0...65535).contains(u),
      let c = (code == 0xFC82 ? shifterCharacteristic(p, u) : nil) ??
        p.services?.first(where: { $0.uuid == service })?.characteristics?.first(where: {
          $0.uuid == number(u)
        })
    else {
      return reply(nil, "Characteristic unavailable.")
    }
    if auxiliary.contains(code) && (metadata[u] == nil || op != "read") {
      return reply(nil, "Unsupported sensor data.")
    }
    switch op {
    case "read" where !c.properties.contains(.read):
      return reply(nil, "This sensor does not support reading that value.")
    case "write" where !c.properties.contains(.write):
      return reply(nil, "This sensor does not support this command.")
    case "notify", "unsubscribe":
      guard c.properties.contains(.notify) || c.properties.contains(.indicate)
      else { return reply(nil, "Live readings unavailable.") }
    case "read", "write": break
    default: return reply(nil, "Unsupported sensor request.")
    }
    let k = key(p, c, op == "unsubscribe" ? "notify" : op)
    guard pending[k] == nil else { return reply(nil, "Device busy.") }
    // A trainer's power profile can already be live for a second role on
    // the same link. Core Bluetooth need not report an unchanged state, and
    // a missed callback would expire and drop the whole peripheral.
    if (op == "notify" && c.isNotifying) || (op == "unsubscribe" && !c.isNotifying) {
      if op == "notify", code == 0xFC82 { greet(p) }
      return reply(true, nil)
    }
    let token = UUID()
    generation[k] = token
    pending[k] = { [weak self] data, error in
      self?.generation.removeValue(forKey: k)
      reply(data, error)
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 8) { [weak self] in
      guard let self, self.generation[k] == token else { return }
      self.pending.removeValue(forKey: k)?(nil, "The device took too long to reply.")
      self.release(p)
    }
    switch op {
    case "read": p.readValue(for: c)
    case "notify", "unsubscribe":
      if op == "notify", code == 0xFC82 { greet(p) }
      p.setNotifyValue(op == "notify", for: c)
    case "write":
      guard let bytes = q["bytes"] as? [Int], Self.validWrite(bytes, u, code)
      else {
        pending.removeValue(forKey: k)?(nil, "Invalid trainer command.")
        return
      }
      if u == 0x2AD9 && bytes[0] != 8 {
        // Only a fresh request for control may restart an interrupted session.
        guard bytes[0] == 0 || deadlines[p.identifier] != nil else {
          pending.removeValue(forKey: k)?(nil, "Request trainer control again before resuming.")
          return
        }
        arm(p)
      }
      p.writeValue(Data(bytes.map { UInt8($0) }), for: c, type: .withResponse)
    default: pending.removeValue(forKey: k)?(nil, "Unsupported sensor request.")
    }
  }
  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    BluetoothStatus.shared.update(central.state)
    guard central.state != .unknown else { return }
    guard central.state == .poweredOn else {
      // The radio has stopped any scan already.
      scanning = false
      for link in Array(selected.values) { disconnected(link.peripheral) }
      if request != nil {
        switch central.state {
        case .unauthorized: finish(nil, "Allow Astra in System Settings, under Privacy & Security, then Bluetooth.")
        case .unsupported: finish(nil, "This Mac does not offer Bluetooth Low Energy, so sensors cannot be paired.")
        case .poweredOff: finish(nil, "Turn Bluetooth on in System Settings, then pair again.")
        default: finish(nil, "Bluetooth is restarting. Try again in a moment.")
        }
      }
      return
    }
    guard let current = request, connecting == nil, picker == nil else { return }
    // No scan belongs to an earlier request. Returning here instead would
    // leave this one with no timer, and every later pairing "busy".
    if central.isScanning { central.stopScan() }
    scanning = false
    if let id = remembered {
      if let p = radio.retrievePeripherals(withIdentifiers: [id]).first ??
        radio.retrieveConnectedPeripherals(withServices: [current.service]).first(where: { $0.identifier == id }) {
        return connect(p)
      }
    }
    // A radio reset can empty the system cache. Accept only the remembered
    // UUID during a brief service scan, without prompting or selecting by name.
    let wanted = current.service == number(0xFC82) ? [number(0xFC82), playService] : [current.service]
    radio.scanForPeripherals(withServices: wanted)
    scanning = true
    // A sensor that another app on this Mac holds has stopped advertising, so
    // the scan never finds it, but the system can share its link. Offer it
    // beside the scanned ones (one entry per identifier). Chosen, it connects
    // through connect(_:) like any other, with the same timeout and a new link.
    if remembered == nil {
      for held in radio.retrieveConnectedPeripherals(withServices: wanted) where selected[held.identifier.uuidString] == nil {
        offered[held.identifier] = held
      }
    }
    schedule(remembered == nil ? 5 : 2) { [weak self] in
      guard let self else { return }
      self.endScan()
      if self.remembered != nil { self.finish(nil, "Remembered sensor not found.") }
      else { self.choose() }
    }
  }
  func centralManager(
    _ central: CBCentralManager, didDiscover p: CBPeripheral, advertisementData: [String: Any],
    rssi: NSNumber
  ) {
    // Core Bluetooth can deliver a discovery queued before stopScan, and
    // isScanning can read false while a scan is still starting.
    guard scanning, request != nil, connecting == nil, picker == nil else { return }
    switch Self.scanAction(for: p.identifier, remembered: remembered) {
    case .ignore: return
    case .connect:
      endScan()
      connect(p)
    case .offer:
      guard selected[p.identifier.uuidString] == nil else { return }
      offered[p.identifier] = p
      if rssi.intValue < 0 { signal[p.identifier] = rssi.intValue }
    }
  }
  private func choose() {
    guard let query = request, remembered == nil, picker == nil else { return }
    // A combination device may offer a power meter and FTMS on one link.
    for link in selected.values where matches(link.peripheral, query.service) {
      offered[link.peripheral.identifier] = link.peripheral
    }
    let list = offered.values.sorted { (signal[$0.identifier] ?? -127) > (signal[$1.identifier] ?? -127) }
    guard !list.isEmpty else {
      return finish(nil, "No nearby sensors. Wake the device and try again.")
    }
    let choices = list.map { p in
      Self.pickerItem(name: p.name, id: p.identifier, rssi: signal[p.identifier],
        connected: selected[p.identifier.uuidString] != nil)
    }
    let (panel, items) = Self.pickerAlert(Self.pickerKind(code(query.service)), choices: choices)
    // A window-modal sheet, never runModal: an app-modal loop would hold
    // WebKit messages and trainer heartbeats until the 8 s deadline drops
    // the trainer mid-ride.
    let app = NSApplication.shared
    guard let window = app.mainWindow ?? app.keyWindow ?? app.windows.first(where: { $0.isVisible && $0.canBecomeMain })
    else { return finish(nil, "Open the Astra window, then pair again.") }
    picker = (panel, window)
    // An unattended picker must not hold every later pairing.
    schedule(60) { [weak self] in self?.finish(nil, "Pairing timed out.") }
    if !app.isActive { _ = app.requestUserAttention(.informationalRequest) }
    panel.beginSheetModal(for: window) { [weak self, weak panel] response in
      // finish() clears picker first, so a sheet it ended is ignored here.
      guard let self, let panel, self.picker?.sheet === panel else { return }
      self.picker = nil
      guard response == .alertFirstButtonReturn else { return self.finish(nil, "Pairing cancelled.") }
      guard self.request != nil else { return }
      guard list.indices.contains(items.indexOfSelectedItem) else { return self.finish(nil, "Pairing cancelled.") }
      let p = list[items.indexOfSelectedItem]
      if self.matches(p, query.service), self.selected[p.identifier.uuidString]?.peripheral === p {
        return self.finish(p, nil)
      }
      self.connect(p)
    }
  }
  // MARK: The pairing sheet
  //
  // Which kind of device it asks for, in the words Home uses, and each nearby
  // device with a plain signal word instead of a dBm figure. Strongest first.
  private func code(_ service: CBUUID) -> Int {
    supported.first { number($0) == service } ?? 0
  }
  static func pickerKind(_ service: Int) -> String {
    switch service {
    case 0x1826: return "smart trainer"
    case 0x1818: return "power meter"
    case 0x180D: return "heart rate monitor"
    case 0x1816: return "speed or cadence sensor"
    case 0xFC82: return "controller"
    default: return "sensor"
    }
  }
  static func signalWord(_ rssi: Int?) -> String? {
    guard let rssi, rssi < 0 else { return nil }
    return rssi >= -60 ? "Strong signal" : rssi >= -78 ? "Good signal" : "Weak signal"
  }
  static func pickerItem(name: String?, id: UUID, rssi: Int?, connected: Bool) -> String {
    let trimmed = name?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    // The last four characters tell two devices with the same name apart.
    var parts = [(trimmed.isEmpty ? "Unnamed sensor" : trimmed) + " (" + String(id.uuidString.suffix(4)) + ")"]
    if connected { parts.append("Connected") } else if let word = signalWord(rssi) { parts.append(word) }
    return parts.joined(separator: " · ")
  }
  static func pickerAlert(_ kind: String, choices: [String]) -> (NSAlert, NSPopUpButton) {
    let panel = NSAlert()
    panel.messageText = "Pair a " + kind
    panel.informativeText = choices.count == 1
      ? "Astra found one nearby. Choose Connect to pair it."
      : "Astra found " + String(choices.count) + " nearby, strongest signal first. Wake the device if it isn’t listed."
    panel.icon = NSImage(systemSymbolName: "antenna.radiowaves.left.and.right", accessibilityDescription: "Bluetooth")?
      .withSymbolConfiguration(NSImage.SymbolConfiguration(pointSize: 44, weight: .medium))
      ?? NSApplication.shared.applicationIconImage
    let items = NSPopUpButton(frame: NSRect(x: 0, y: 0, width: 320, height: 28), pullsDown: false)
    items.addItems(withTitles: choices)
    // Duplicate titles collapse in a pop-up button; numbered, they never do.
    if items.numberOfItems < choices.count {
      items.removeAllItems()
      for (i, title) in choices.enumerated() { items.addItem(withTitle: String(i + 1) + ". " + title) }
    }
    items.setAccessibilityLabel("Nearby " + kind + "s")
    panel.accessoryView = items
    panel.addButton(withTitle: "Connect")
    panel.addButton(withTitle: "Cancel").keyEquivalent = "\u{1b}"
    return (panel, items)
  }
  private func connect(_ p: CBPeripheral) {
    timer?.invalidate()
    p.delegate = self
    connecting = p
    radio.connect(p)
    schedule(remembered == nil ? 15 : 5) { [weak self] in
      self?.radio.cancelPeripheralConnection(p)
      self?.finish(nil, "Pairing timed out.")
    }
  }
  private func finish(_ p: CBPeripheral?, _ error: String?) {
    if let shown = picker {
      picker = nil
      shown.window.endSheet(shown.sheet.window, returnCode: .cancel)
    }
    endScan()
    timer?.invalidate()
    timer = nil
    connecting = nil
    remembered = nil
    let cb = request?.reply
    request = nil
    offered.removeAll()
    guard let p = p else {
      if let error { AstraDiagnostics.shared.record("bluetooth", error) }
      cb?(nil, error)
      return
    }
    let id = p.identifier.uuidString
    if selected[id]?.peripheral !== p { selected[id] = Link(peripheral: p) }
    cb?(selected[id]?.identity, nil)
  }
  func centralManager(_ central: CBCentralManager, didConnect p: CBPeripheral) {
    guard connecting === p, request != nil else {
      if selected[p.identifier.uuidString]?.peripheral !== p { radio.cancelPeripheralConnection(p) }
      return
    }
    if request?.service == number(0xFC82) { p.discoverServices([number(0xFC82), playService]) }
    else { p.discoverServices((supported + auxiliary).map { number($0) }) }
  }
  func centralManager(_ central: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?)
  { if connecting === p { finish(nil, "Could not connect.") } }
  func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
    guard connecting === p else { return }
    guard let r = request, let s = p.services?.first(where: {
      $0.uuid == r.service || (r.service == number(0xFC82) && isShifter($0.uuid))
    }) else {
      radio.cancelPeripheralConnection(p)
      return finish(nil, "Unsupported sensor.")
    }
    p.discoverCharacteristics(nil, for: s)
    // Queue a trainer's separate power profile before optional metadata.
    var others = (p.services ?? []).filter { $0.uuid != s.uuid }
    if s.uuid == number(0x1826), let index = others.firstIndex(where: { $0.uuid == number(0x1818) }) {
      others.swapAt(0, index)
    }
    for service in others {
      let aux = auxiliary.contains(Int(service.uuid.uuidString, radix: 16) ?? -1)
      p.discoverCharacteristics(aux ? metadata.keys.map { number($0) } : nil, for: service)
    }
  }
  func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor s: CBService, error: Error?) {
    guard connecting === p || selected[p.identifier.uuidString]?.peripheral === p else { return }
    let pairingShifter = connecting === p && request?.service == number(0xFC82) && isShifter(s.uuid)
    if pairingShifter { shifterService[p.identifier] = s }
    guard connecting === p && (request?.service == s.uuid || pairingShifter) else {
      // Secondary discovery may finish after the trainer is already paired.
      if error == nil, selected[p.identifier.uuidString]?.peripheral === p,
        p.services?.contains(where: { $0 === s }) == true, Self.offersCyclingPower(s) {
        trainerPowerAvailable?(p.identifier.uuidString)
      }
      for c in s.characteristics ?? [] where c.properties.contains(.read) {
        if let code = Int(c.uuid.uuidString, radix: 16), metadata[code] != nil { p.readValue(for: c) }
      }
      return
    }
    if pairingShifter {
      let ready = s.characteristics?.contains { $0.uuid == shifterNotify } == true
        && s.characteristics?.contains { $0.uuid == shifterWrite } == true
      if error != nil || !ready {
        shifterService.removeValue(forKey: p.identifier)
        radio.cancelPeripheralConnection(p)
        return finish(nil, "Shifter buttons unavailable.")
      }
      return finish(p, nil)
    }
    let measurements = [0x180D:0x2A37, 0x1818:0x2A63, 0x1816:0x2A5B, 0x1826:0x2AD2]
    let required = measurements[Int(s.uuid.uuidString,radix:16) ?? -1]
    if error != nil || required.map({ code in
      s.characteristics?.contains(where: {
        $0.uuid == number(code) && ($0.properties.contains(.notify) || $0.properties.contains(.indicate))
      }) != true
    }) == true {
      radio.cancelPeripheralConnection(p)
      return finish(nil, "Sensor data unavailable.")
    }
    finish(p, nil)
  }
  func peripheral(
    _ p: CBPeripheral, didUpdateNotificationStateFor c: CBCharacteristic, error: Error?
  ) {
    guard current(p, c) else { return }
    pending.removeValue(forKey: key(p, c, "notify"))?(true, error?.localizedDescription)
  }
  func peripheral(_ p: CBPeripheral, didWriteValueFor c: CBCharacteristic, error: Error?) {
    guard current(p, c) else { return }
    pending.removeValue(forKey: key(p, c, "write"))?(true, error?.localizedDescription)
  }
  func peripheral(_ p: CBPeripheral, didUpdateValueFor c: CBCharacteristic, error: Error?) {
    // Timestamp receipt before the hop to WebKit. A busy render thread
    // may deliver several old measurements together once it recovers.
    let capturedAtMs = Int64(Date().timeIntervalSince1970 * 1000)
    guard current(p, c), let link = selected[p.identifier.uuidString] else { return }
    let bytes = Array(c.value ?? Data())
    if error == nil, let uuid = Int(c.uuid.uuidString, radix: 16) {
      if uuid == 0x2ACC, c.service?.uuid == number(0x1826), Self.reportsPower(bytes) {
        trainerPowerAvailable?(p.identifier.uuidString)
      }
      if Self.endsTrainerControl(uuid, bytes) { disarm(p) }
    }
    if error == nil, let code = Int(c.uuid.uuidString, radix: 16), let name = metadata[code] {
      if name == "battery" {
        if let n = bytes.first, n <= 100 { details[p.identifier, default: [:]][name] = Int(n) }
      } else if let value = String(bytes: bytes.prefix(64), encoding: .utf8) {
        details[p.identifier, default: [:]][name] = value.trimmingCharacters(in: .controlCharacters)
      }
    }
    if let reply = pending.removeValue(forKey: key(p, c, "read")) {
      reply(bytes, error?.localizedDescription)
      return
    }
    if error == nil, c.uuid == shifterNotify {
      emit?(["id": p.identifier.uuidString, "link": link.token, "uuid": 0xFC02, "bytes": bytes])
    } else if let code = Int(c.uuid.uuidString, radix: 16), error == nil {
      emit?(["id": p.identifier.uuidString, "link": link.token, "uuid": code, "bytes": bytes, "capturedAtMs": capturedAtMs])
    }
  }
  func peripheral(_ p: CBPeripheral, didReadRSSI rssi: NSNumber, error: Error?) {
    if error == nil && rssi.intValue < 0 { signal[p.identifier] = rssi.intValue }
  }
  func peripheral(_ p: CBPeripheral, didModifyServices invalidatedServices: [CBService]) {
    if !invalidatedServices.isEmpty { radio.cancelPeripheralConnection(p) }
  }
  func centralManager(
    _ central: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?
  ) { disconnected(p) }
  private func disconnected(_ p: CBPeripheral) {
    let id = p.identifier.uuidString
    guard connecting === p || selected[id]?.peripheral === p else { return }
    disarm(p)
    releasing.remove(p.identifier)
    shifterService.removeValue(forKey: p.identifier)
    details.removeValue(forKey: p.identifier)
    lastRead.removeValue(forKey: p.identifier)
    lastBattery.removeValue(forKey: p.identifier)
    signal.removeValue(forKey: p.identifier)
    if connecting === p { return finish(nil, "Sensor disconnected.") }
    guard let link = selected.removeValue(forKey: id) else { return }
    for k in pending.keys.filter({ $0.hasPrefix(id + "/") }) {
      pending.removeValue(forKey: k)?(nil, "Sensor disconnected.")
    }
    emit?(["id": id, "link": link.token])
  }
  private func release(_ p: CBPeripheral) {
    guard let link = selected[p.identifier.uuidString], link.peripheral === p,
      releasing.insert(p.identifier).inserted else { return }
    let controlling = deadlines[p.identifier] != nil
    disarm(p)
    if controlling, let ftms = p.services?.first(where: { $0.uuid == number(0x1826) }),
      let control = ftms.characteristics?.first(where: {
        $0.uuid == number(0x2AD9) && $0.isNotifying
      })
    {
      p.writeValue(Data([8, 1]), for: control, type: .withResponse)
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in
        guard let self, self.selected[p.identifier.uuidString]?.token == link.token,
          self.releasing.contains(p.identifier) else { return }
        self.radio.cancelPeripheralConnection(p)
      }
    } else {
      radio.cancelPeripheralConnection(p)
    }
  }
  func stop() {
    if let p = connecting { radio.cancelPeripheralConnection(p) }
    // finish() ends the scan and any picker sheet.
    if request != nil { finish(nil, "Pairing cancelled.") }
    for link in selected.values { release(link.peripheral) }
  }
}
