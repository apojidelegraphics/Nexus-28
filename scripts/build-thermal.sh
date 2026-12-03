#!/bin/sh
# Builds bin/apoji-thermal (CPU temperature for the Command Center, 4.8.1). macOS only.
# Universal (Apple silicon + Intel). If it can't build, the System panel shows no temperature.
cd "$(dirname "$0")/.." || exit 0
if [ "$(uname)" != "Darwin" ]; then echo "apoji-thermal: skipped (not macOS)"; exit 0; fi
if ! command -v swiftc >/dev/null 2>&1; then echo "apoji-thermal: swiftc not found (xcode-select --install); no temperature in the Command Center."; exit 0; fi
mkdir -p bin
if [ -f bin/apoji-thermal ] && [ bin/apoji-thermal -nt native/Thermal.swift ]; then echo "apoji-thermal: up to date"; exit 0; fi
T=$(mktemp -d)
if swiftc -O native/Thermal.swift -target arm64-apple-macos12 -o "$T/a" && swiftc -O native/Thermal.swift -target x86_64-apple-macos12 -o "$T/x"; then
  lipo -create "$T/a" "$T/x" -output bin/apoji-thermal
elif swiftc -O native/Thermal.swift -o bin/apoji-thermal; then :
else echo "apoji-thermal: build FAILED (no temperature in the Command Center)"; rm -rf "$T"; exit 0; fi
rm -rf "$T"
codesign --force --sign - bin/apoji-thermal 2>/dev/null || true
echo "apoji-thermal: built bin/apoji-thermal"
exit 0
