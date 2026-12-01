# Nexus '28 for Safari (4.5.0)

A Safari Web Extension that hands the page you're on to the Nexus '28 app on your Mac:

- **Ask Nexus** about the page (type a question in the popup)
- **Summarize** the page
- **Send selection** to a chat
- **Save to Space**: saves the page (or what you selected) as a chat in a Space, "Saved from Safari" unless you name one

Also in the right-click menu. Everything goes to the Nexus app through its `nexus28://` link; the extension sends
nothing anywhere else, and it only reads a page when you use it (activeTab).

## Build it (needs Xcode on a Mac)

```
cd ~/Developer/Nexus-28
xcrun safari-web-extension-converter safari/extension --app-name "Nexus 28 for Safari" \
  --bundle-identifier com.apojidelegraphics.nexus28.safari --macos-only --copy-resources --no-open
open "Nexus 28 for Safari/Nexus 28 for Safari.xcodeproj"
```

In Xcode: pick your team under Signing & Capabilities, then Product → Run. In Safari: Settings → Extensions → turn on
Nexus '28. (While testing unsigned builds: Safari → Develop → Allow Unsigned Extensions.)

The same folder loads in Chrome too (chrome://extensions → Developer mode → Load unpacked → safari/extension).
