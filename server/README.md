# Nexus '28 Home Server (NAS or always-on computer)

The Nexus app can be the home server itself (Settings → Home → Be the home server). On a NAS or a Linux box with no
screen, run the same server with Node 18 or newer. No Docker.

```
cd Nexus-28
node server/index.js
```

Optional settings (environment variables):

| | |
|---|---|
| `NEXUS_HOME_DIR` | where the data goes (default `./nexus-home-data`) |
| `NEXUS_HOME_PORT` | port (default `28280`) |
| `NEXUS_HOME_NAME` | the name your computers see |

It prints a 6-digit pairing code. On each computer: Settings → Home → Use a home server → Find home servers (or type
the NAS's address) → enter the code. Press Enter in the server's terminal for a new code.

**Synology / QNAP:** install Node.js from the package center, copy the Nexus folder to the NAS, and start
`node server/index.js` from Task Scheduler at boot (Synology) or an autorun script (QNAP).

**Shared models:** install Ollama or LM Studio on the same box. Every paired computer can pick
"Home Server (shared models)" with models named like `ollama/llama3.2`.

**Always-on agents:** use local models, or put your own OpenAI-compatible keys in `nexus-home-data/config.json`.
They never use the Nexus keys.

**Family screen:** the Family hub card in Nexus shows a link for a spare tablet.

Keep it on your home network. Don't forward the port to the internet.
