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
  private let supported = [0x180D, 0x1818, 0x1816, 0x1826]
  private func number(_ n: Int) -> CBUUID { CBUUID(string: String(format: "%04X", n)) }
  private func key(_ p: CBPeripheral, _ c: CBCharacteristic, _ op: String) -> String {
    p.identifier.uuidString + "/" + c.uuid.uuidString + "/" + op
  }
  func perform(_ q: [String: Any], _ reply: @escaping Reply) {
    guard let op = q["action"] as? String, let code = q["service"] as? Int, supported.contains(code)
    else {
      return reply(nil, "Invalid cycling service.")
    }
    let service = number(code)
    if op == "pair" || op == "reconnect" {
      guard request == nil else { return reply(nil, "Finish the current pairing first.") }
      if op == "reconnect" {
        guard let id = q["id"] as? String, let key = UUID(uuidString: id), selected[id] == nil
        else { return reply(nil, "No remembered sensor.") }
        remembered = key
      }
      request = (service, reply)
      offered.removeAll()
      if radio.state != .unknown { centralManagerDidUpdateState(radio) }
      return
    }
    guard let id = q["id"] as? String, let p = selected[id] else {
      return reply(nil, "Sensor disconnected.")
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
      guard u == 0x2AD9, let bytes = q["bytes"] as? [Int], let opcode = bytes.first,
        [0: 1, 4: 3, 5: 3, 7: 1, 8: 2, 17: 7, 19: 2][opcode] == bytes.count,
        opcode != 19 || [1, 2].contains(bytes[1]),
        bytes.allSatisfy({ (0...255).contains($0) })
      else {
        pending.removeValue(forKey: k)?(nil, "Invalid trainer command.")
        return
      }
      p.writeValue(Data(bytes.map { UInt8($0) }), for: c, type: .withResponse)
    default: pending.removeValue(forKey: k)?(nil, "Unsupported sensor request.")
    }
  }
  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    guard let current = request else { return }
    guard central.state == .poweredOn else {
      return finish(nil, "Enable Bluetooth in System Settings.")
    }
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
    if selected[p.identifier.uuidString] == nil { offered[p.identifier] = p }
  }
  private func choose() {
    radio.stopScan()
    guard request != nil else { return }
    let list = offered.values.sorted { ($0.name ?? "") < ($1.name ?? "") }
    guard !list.isEmpty else {
      return finish(nil, "No nearby sensors. Wake the device and try again.")
    }
    let panel = NSAlert()
    panel.messageText = "Pair a device"
    let items = NSPopUpButton(frame: NSRect(x: 0, y: 0, width: 310, height: 30))
    for p in list {
      items.addItem(withTitle: (p.name ?? "Sensor") + " · " + p.identifier.uuidString.suffix(4))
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
    guard connecting === p, let r = request else { return radio.cancelPeripheralConnection(p) }
    p.discoverServices([r.service])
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
  }
  func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor s: CBService, error: Error?) {
    guard connecting === p else { return }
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
    if let reply = pending.removeValue(forKey: key(p, c, "read")) {
      reply(bytes, error?.localizedDescription)
      return
    }
    if let code = Int(c.uuid.uuidString, radix: 16), error == nil {
      emit?(["id": p.identifier.uuidString, "uuid": code, "bytes": bytes])
    }
  }
  func centralManager(
    _ central: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?
  ) {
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
