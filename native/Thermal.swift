// apoji-thermal (Nexus '28 4.8.1): prints the CPU temperature and macOS's thermal state as one line of JSON, for the
// Command Center's System panel. No sudo and no extra permissions: it reads the temperature sensors the same way Activity
// Monitor-style apps do on Apple silicon (IOKit HID). Intel Macs and sensors it can't read just give "c": null.
//   {"c": 46.5, "state": "nominal", "sensors": 12}
// Built separately from NexusCore (scripts/build-thermal.sh), so if this ever fails to compile nothing else breaks.
import Foundation
import IOKit

@_silgen_name("IOHIDEventSystemClientCreate")
func IOHIDEventSystemClientCreate(_ allocator: CFAllocator?) -> Unmanaged<AnyObject>?
@_silgen_name("IOHIDEventSystemClientSetMatching")
func IOHIDEventSystemClientSetMatching(_ client: AnyObject, _ matching: CFDictionary) -> Int32
@_silgen_name("IOHIDEventSystemClientCopyServices")
func IOHIDEventSystemClientCopyServices(_ client: AnyObject) -> Unmanaged<CFArray>?
@_silgen_name("IOHIDServiceClientCopyProperty")
func IOHIDServiceClientCopyProperty(_ service: AnyObject, _ key: CFString) -> Unmanaged<AnyObject>?
@_silgen_name("IOHIDServiceClientCopyEvent")
func IOHIDServiceClientCopyEvent(_ service: AnyObject, _ type: Int64, _ options: Int32, _ timestamp: Int64) -> Unmanaged<AnyObject>?
@_silgen_name("IOHIDEventGetFloatValue")
func IOHIDEventGetFloatValue(_ event: AnyObject, _ field: Int32) -> Double

let kTemperatureEvent: Int64 = 15
let kTemperatureField: Int32 = 15 << 16

func cpuTemps() -> [Double] {
  guard let client = IOHIDEventSystemClientCreate(kCFAllocatorDefault)?.takeRetainedValue() else { return [] }
  let match = ["PrimaryUsagePage": 0xff00, "PrimaryUsage": 5] as CFDictionary
  _ = IOHIDEventSystemClientSetMatching(client, match)
  guard let services = IOHIDEventSystemClientCopyServices(client)?.takeRetainedValue() as? [AnyObject] else { return [] }
  var cpu: [Double] = [], all: [Double] = []
  for s in services {
    let name = (IOHIDServiceClientCopyProperty(s, "Product" as CFString)?.takeRetainedValue() as? String) ?? ""
    guard let ev = IOHIDServiceClientCopyEvent(s, kTemperatureEvent, 0, 0)?.takeRetainedValue() else { continue }
    let t = IOHIDEventGetFloatValue(ev, kTemperatureField)
    if t < 5 || t > 130 { continue }
    all.append(t)
    let n = name.lowercased()
    if n.contains("tdie") || n.contains("pacc") || n.contains("eacc") || n.contains("cpu") || n.contains("soc mtr") { cpu.append(t) }
  }
  return cpu.isEmpty ? all : cpu
}

let temps = cpuTemps()
let state: String
switch ProcessInfo.processInfo.thermalState {
case .nominal: state = "nominal"
case .fair: state = "fair"
case .serious: state = "serious"
case .critical: state = "critical"
@unknown default: state = "unknown"
}
let c: String = temps.isEmpty ? "null" : String(format: "%.1f", temps.reduce(0, +) / Double(temps.count))
print("{\"c\": \(c), \"state\": \"\(state)\", \"sensors\": \(temps.count)}")
