import AppKit
import CoreBluetooth

typealias Reply = (Any?, String?) -> Void

// The app exposes only the standard cycling services used by the recorder.
// Control-point indications go back to the same FTMS queue as on the web.
final class Devices: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
  private lazy var radio = CBCentralManager(delegate: self, queue: .main)
  private var selected: [String: CBPeripheral] = [:]
  private var offered: [UUID: CBPeripheral] = [:]
  private var request: (service: CBUUID, reply: Reply)?
  private var pending: [String: Reply] = [:]
  private var generation: [String: UUID] = [:]
  private var remembered: UUID?
  private var connecting: CBPeripheral?
  private var timer: Timer?
  var emit: (([String: Any]) -> Void)?
  // Standard SIG services only. A ride patch can add decoders for any
  // characteristic exposed here without gaining access to arbitrary devices.
  private let supported = [0x180D, 0x1818, 0x1816, 0x1826, 0x1814, 0x181A]
  private let auxiliary = [0x180F, 0x180A]
  private let metadata = [0x2A19: "battery", 0x2A29: "manufacturer", 0x2A24: "model", 0x2A26: "firmware"]
  private var signal: [UUID: Int] = [:]
  private var details: [UUID: [String: Any]] = [:]
  private var lastRead: [UUID: Date] = [:]
  private var lastBattery: [UUID: Date] = [:]
  private func validWrite(_ bytes: [Int], _ uuid: Int, _ service: Int) -> Bool {
    guard let opcode = bytes.first, bytes.allSatisfy({ (0...255).contains($0) }) else { return false }
    if uuid == 0x2A66 && service == 0x1818 { return bytes == [12] }
    guard uuid == 0x2AD9 && service == 0x1826 else { return false }
    let sizes = [0: 1, 1: 1, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 1, 8: 2,
                 17: 7, 18: 3, 19: 2, 20: 3]
    guard sizes[opcode] == bytes.count else { return false }
    return ![8,19].contains(opcode) || [1,2].contains(bytes[1])
  }
  private func number(_ n: Int) -> CBUUID { CBUUID(string: String(format: "%04X", n)) }
  private func key(_ p: CBPeripheral, _ c: CBCharacteristic, _ op: String) -> String {
    p.identifier.uuidString + "/" + c.uuid.uuidString + "/" + op
  }
  func perform(_ q: [String: Any], _ reply: @escaping Reply) {
    guard let op = q["action"] as? String, let code = q["service"] as? Int, (supported + auxiliary).contains(code)
    else {
      return reply(nil, "Invalid cycling service.")
    }
    let service = number(code)
    if op == "pair" || op == "reconnect" {
      guard supported.contains(code) else { return reply(nil, "Select a fitness sensor.") }
      guard request == nil else { return reply(nil, "Finish the current pairing first.") }
      if op == "reconnect" {
        guard let id = q["id"] as? String, let key = UUID(uuidString: id), selected[id] == nil
        else { return reply(nil, "No remembered sensor.") }
        remembered = key
      }
      request = (service, reply)
      offered.removeAll()
      signal.removeAll(keepingCapacity: true)
      if radio.state != .unknown { centralManagerDidUpdateState(radio) }
      return
    }
    guard let id = q["id"] as? String, let p = selected[id] else {
      return reply(nil, "Sensor disconnected.")
    }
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
      let c = p.services?.first(where: { $0.uuid == service })?.characteristics?.first(where: {
        $0.uuid == number(u)
      })
    else {
      return reply(nil, "Characteristic unavailable.")
    }
    if auxiliary.contains(code) && (metadata[u] == nil || op != "read") {
      return reply(nil, "Unsupported sensor data.")
    }
    let k = key(p, c, op == "unsubscribe" ? "notify" : op)
    guard pending[k] == nil else { return reply(nil, "Device busy.") }
    let token = UUID()
    generation[k] = token
    pending[k] = { [weak self] data, error in
      self?.generation.removeValue(forKey: k)
      reply(data, error)
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 8) { [weak self] in
      guard let self, self.generation[k] == token else { return }
      self.pending.removeValue(forKey: k)?(nil, "The device took too long to reply.")
      self.radio.cancelPeripheralConnection(p)
    }
    switch op {
    case "read": p.readValue(for: c)
    case "notify", "unsubscribe": p.setNotifyValue(op == "notify", for: c)
    case "write":
      guard let bytes = q["bytes"] as? [Int], validWrite(bytes, u, code)
      else {
        pending.removeValue(forKey: k)?(nil, "Invalid trainer command.")
        return
      }
      p.writeValue(Data(bytes.map { UInt8($0) }), for: c, type: .withResponse)
    default: pending.removeValue(forKey: k)?(nil, "Unsupported sensor request.")
    }
  }
  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    guard central.state != .unknown else { return }
    guard central.state == .poweredOn else {
      for p in Array(selected.values) { disconnected(p) }
      if request != nil { finish(nil, "Enable Bluetooth in System Settings.") }
      return
    }
    guard let current = request else { return }
    if let id = remembered {
      guard let p = radio.retrievePeripherals(withIdentifiers: [id]).first else {
        return finish(nil, "Pair the sensor again.")
      }
      if connecting == nil { connect(p) }
      return
    }
    radio.scanForPeripherals(withServices: [current.service])
    timer?.invalidate()
    timer = Timer.scheduledTimer(withTimeInterval: 5, repeats: false) { [weak self] _ in
      self?.choose()
    }
  }
  func centralManager(
    _ central: CBCentralManager, didDiscover p: CBPeripheral, advertisementData: [String: Any],
    rssi: NSNumber
  ) {
    if selected[p.identifier.uuidString] == nil {
      offered[p.identifier] = p
      if rssi.intValue < 0 { signal[p.identifier] = rssi.intValue }
    }
  }
  private func choose() {
    radio.stopScan()
    guard request != nil else { return }
    let list = offered.values.sorted { (signal[$0.identifier] ?? -127) > (signal[$1.identifier] ?? -127) }
    guard !list.isEmpty else {
      return finish(nil, "No nearby sensors. Wake the device and try again.")
    }
    let panel = NSAlert()
    panel.messageText = "Pair a device"
    let items = NSPopUpButton(frame: NSRect(x: 0, y: 0, width: 310, height: 30))
    for p in list {
      let strength = signal[p.identifier].map { " · " + String($0) + " dBm" } ?? ""
      let suffix = String(p.identifier.uuidString.suffix(4))
      items.addItem(withTitle: (p.name ?? "Sensor") + " · " + suffix + strength)
    }
    panel.accessoryView = items
    panel.addButton(withTitle: "Connect")
    panel.addButton(withTitle: "Cancel")
    guard panel.runModal() == .alertFirstButtonReturn else {
      return finish(nil, "Pairing cancelled.")
    }
    connect(list[items.indexOfSelectedItem])
  }
  private func connect(_ p: CBPeripheral) {
    timer?.invalidate()
    p.delegate = self
    connecting = p
    radio.connect(p)
    timer = Timer.scheduledTimer(withTimeInterval: remembered == nil ? 15 : 5, repeats: false) { [weak self] _ in
      self?.radio.cancelPeripheralConnection(p)
      self?.finish(nil, "Pairing timed out.")
    }
  }
  private func finish(_ p: CBPeripheral?, _ error: String?) {
    timer?.invalidate()
    timer = nil
    connecting = nil
    remembered = nil
    let cb = request?.reply
    request = nil
    offered.removeAll()
    guard let p = p else {
      cb?(nil, error)
      return
    }
    selected[p.identifier.uuidString] = p
    cb?(["id": p.identifier.uuidString, "name": p.name ?? "Sensor"], nil)
  }
  func centralManager(_ central: CBCentralManager, didConnect p: CBPeripheral) {
    guard connecting === p, request != nil else { return radio.cancelPeripheralConnection(p) }
    p.discoverServices((supported + auxiliary).map { number($0) })
  }
  func centralManager(_ central: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?)
  { if connecting === p { finish(nil, "Could not connect.") } }
  func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
    guard connecting === p else { return }
    guard let r = request, let s = p.services?.first(where: { $0.uuid == r.service }) else {
      radio.cancelPeripheralConnection(p)
      return finish(nil, "Unsupported sensor.")
    }
    p.discoverCharacteristics(nil, for: s)
    for service in p.services ?? [] where service.uuid != s.uuid {
      let aux = auxiliary.contains(Int(service.uuid.uuidString, radix: 16) ?? -1)
      p.discoverCharacteristics(aux ? metadata.keys.map { number($0) } : nil, for: service)
    }
  }
  func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor s: CBService, error: Error?) {
    guard connecting === p || selected[p.identifier.uuidString] === p else { return }
    guard connecting === p && request?.service == s.uuid else {
      for c in s.characteristics ?? [] where c.properties.contains(.read) {
        if let code = Int(c.uuid.uuidString, radix: 16), metadata[code] != nil { p.readValue(for: c) }
      }
      return
    }
    if error != nil {
      radio.cancelPeripheralConnection(p)
      return finish(nil, "Sensor data unavailable.")
    }
    finish(p, nil)
  }
  func peripheral(
    _ p: CBPeripheral, didUpdateNotificationStateFor c: CBCharacteristic, error: Error?
  ) {
    pending.removeValue(forKey: key(p, c, "notify"))?(true, error?.localizedDescription)
  }
  func peripheral(_ p: CBPeripheral, didWriteValueFor c: CBCharacteristic, error: Error?) {
    pending.removeValue(forKey: key(p, c, "write"))?(true, error?.localizedDescription)
  }
  func peripheral(_ p: CBPeripheral, didUpdateValueFor c: CBCharacteristic, error: Error?) {
    let bytes = Array(c.value ?? Data())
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
    if let code = Int(c.uuid.uuidString, radix: 16), error == nil {
      emit?(["id": p.identifier.uuidString, "uuid": code, "bytes": bytes])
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
    details.removeValue(forKey: p.identifier)
    lastRead.removeValue(forKey: p.identifier)
    lastBattery.removeValue(forKey: p.identifier)
    signal.removeValue(forKey: p.identifier)
    if connecting === p { return finish(nil, "Sensor disconnected.") }
    let id = p.identifier.uuidString
    guard selected.removeValue(forKey: id) != nil else { return }
    for k in pending.keys.filter({ $0.hasPrefix(id + "/") }) {
      pending.removeValue(forKey: k)?(nil, "Sensor disconnected.")
    }
    emit?(["id": id])
  }
  private func release(_ p: CBPeripheral) {
    if let ftms = p.services?.first(where: { $0.uuid == number(0x1826) }),
      let control = ftms.characteristics?.first(where: {
        $0.uuid == number(0x2AD9) && $0.isNotifying
      })
    {
      p.writeValue(Data([8, 1]), for: control, type: .withResponse)
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in
        self?.radio.cancelPeripheralConnection(p)
      }
    } else {
      radio.cancelPeripheralConnection(p)
    }
  }
  func stop() {
    if let p = connecting { radio.cancelPeripheralConnection(p) }
    if request != nil {
      radio.stopScan()
      finish(nil, "Pairing cancelled.")
    }
    for p in selected.values { release(p) }
  }
}
