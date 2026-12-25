# SplitReality V2 — The Signal Vault

**A complete two-person, real-time cooperative escape room for a Web Technologies university project.** This is the upgraded V2 game, with rotating puzzle roles, two-key approvals, genuinely split information, escalating penalties, three difficulties, real-time room chat, and five connected missions.

**No domain. No deployment. No database. No `npm install`. No external API keys.** Runs locally on a laptop, or on two devices connected to the same Wi-Fi or hotspot. Written with Node.js, HTML, CSS, vanilla JavaScript and a small, native-WebSocket server. Requires Node.js **22 or newer**.

## Quick start in VS Code (Windows)

1. Download and extract the project ZIP. Open the inner `SplitReality` folder (the one containing `package.json`) in VS Code, using **File → Open Folder**.
2. Install Node.js 22+ from <https://nodejs.org> if it is not already installed. Open **Terminal → New Terminal** and check `node -v`.
3. Run **`node server/index.js`** in the VS Code terminal, or use **`npm start`**. Leave it open. (Alternatively, double-click `START_WINDOWS.bat` from File Explorer.)
4. On your host laptop, open **<http://localhost:3000>** in Chrome/Edge.
5. Choose a difficulty and click **CREATE PRIVATE ROOM**. Copy the six-character code.
6. Open a **new tab** with the same `http://localhost:3000` URL. Click **JOIN** and type the room code. You now control two separate roles.
7. Both click **MARK MY TERMINAL READY**; the Observer clicks **START MISSION**.
8. Share information, use chat and complete the five sectors before time expires.

**Please note:** Do *not* use the VS Code **Go Live / Live Server** button. This project requires its Node.js server; the website alone cannot synchronize two people.

Stop the server by clicking the VS Code terminal and pressing **Ctrl+C**.

## Laptop + phone, with no deployment

1. Keep the game server running in VS Code on the laptop.
2. Connect your laptop and phone to the **same trusted Wi-Fi network** (or an appropriate hotspot).
3. In the terminal, look for `Other devices: http://192.168.x.x:3000`. On the phone, use the address that belongs to the Wi-Fi adapter. You might see several addresses from virtual adapters; try the Wi-Fi one first.
4. Open that exact address in your phone browser, **not** `localhost:3000` on the phone.
5. Create on the laptop, join with the room code from your phone. You can send messages in the in-game chat without internet.

If the phone cannot reach the website, confirm that both are actually on the same network, the server is open, and Windows Firewall permits Node.js connections on **private** networks. Some campus networks intentionally isolate clients; a private hotspot is often simpler. Your local IP may change when you switch networks.

## Game rules

There are two named seats: **Observer** and **Operator**. These are permanent player identities, but the puzzle responsibilities **rotate**. The **Analyst** has rules/maps/equations; the **Executor** has readings/physical controls. The observer is Analyst in sector 1 and 3, Executor in 2 and 4. The operator does the opposite. Sector 5 is shared.

| Sector | Analyst | Executor | Collaboration |
|---|---|---|---|
| 1. Signal Relay | Observer | Operator | Operator reads three ON/OFF lamps; Observer looks up the four-symbol rulebook; Operator enters a draft; Observer confirms. |
| 2. Frequency Lock | Operator | Observer | Observer reads noise digits; Operator uses hidden offsets/operations to compute targets; Observer turns dials; Operator confirms. |
| 3. Pressure Matrix | Observer | Operator | Operator reads gauge drifts; Observer solves four modular equations; Operator calibrates valves; Observer confirms. |
| 4. Blind Corridor | Operator | Observer | Operator sees hazards and true facing, can privately simulate routes; Observer pilots using F/L/R without knowing the map. |
| 5. Split Key | Both | Both | Each screen shows the first half of partner's key plus the last half of its own key. Players must exchange their missing halves. |

For sectors 1–3, **only the other person** can approve a draft. Approval must happen within 15 seconds. Expired or declined drafts have no time penalty. Wrong approved drafts, maze collisions, and incorrect final keys cost **12 seconds** and trigger an escalating lockout: base, 2× base, 4× base, etc. Chat remains available during lockouts.

**Crucial gameplay improvement:** Signal Relay does **not** tell you which symbol was incorrect as you enter it; the entire four-symbol draft is assessed only after partner confirmation. That closes the easy guess-by-progress loophole in the original version.

### Difficulty modes

| Setting | Recruit | Operative (default) | Black Vault |
|---|---:|---:|---:|
| Game timer | 20 minutes | 15 minutes | 12 minutes |
| First lockout | 5 seconds | 10 seconds | 10 seconds |
| Lockout growth | Doubles | Doubles | Doubles |
| Cartographer dry-run | Free | Costs 5 seconds | Costs 5 seconds |
| Black Vault numeric read-back | Not needed | Not needed | Required in sectors 2, 3 |
| Split Key fragments | Stay visible | Stay visible | Own last half disappears after 25 seconds |
| Signal draft progress | Shown | Shown | Hidden until confirmation |

**Pressure Math Note:** The original three modular equations cannot uniquely determine three valves because the coefficient determinant is 2, not invertible mod 10. V2 adds a **fourth checksum equation** to guarantee one unique solution. For solving: ask for G1/G2/G3, subtract gauge values modulo 10, try A from 0–9, compute B and C, and find the candidate satisfying the remaining equations and checksum.

## Built-in text chat

- Chat is in the mission sidebar on desktop and an **OPEN CHAT** bottom drawer on a phone.
- Chat messages go only to the two members in the room; 100 recent messages are retained in that room's memory. Rejoining downloads that history.
- Six quick callouts: **Say again?**, **Confirmed**, **Hold on**, **Ready to press**, **Reading now**, **Ping**.
- An on-screen typing indicator appears while a partner is typing.
- An idle nudge recommends pinging the partner after 60 seconds without input.
- Maximum 200 characters per message and 5 messages per 10 seconds per connection.
- Chat text is inserted with `textContent`, not trusted as HTML, to prevent message-based HTML/script injection.
- The server never writes chat messages to a log file, and room state exists only in memory until the program stops.

**Voice chat is not in this version.** Players can speak aloud if physically together or use text chat entirely. Browser microphone features can be a later enhancement, but they may require HTTPS, STUN/TURN infrastructure and/or hosting.

## Architecture and source code

```text
SplitReality/
├── public/
│   ├── index.html             browser shell
│   ├── css/app.css            responsive dark sci-fi UI
│   ├── js/app.js              views, chat, controls, live state rendering
│   └── favicon.svg
├── server/
│   ├── index.js               HTTP server, sessions, rooms, chat, timers
│   ├── engine.js              five puzzles, role authorization, scoring
│   └── websocket.js           small local-only RFC 6455 WebSocket handler
├── tests/
│   ├── engine.test.js         full wins, generator validity, secrecy, penalties
│   └── multiplayer.test.js    real two-client WebSocket test, chat, room isolation
├── docs/
│   ├── V2_DESIGN.md           detailed implementation specification
│   ├── DEMO_AND_VIVA.md       walkthrough and oral-exam prep
│   ├── TEST_REPORT.md         validation and limitations
│   ├── V1_PLAN_ARCHIVE.md     preserved original plan, historical only
│   └── v2_*.png              V2 interface previews
├── PROJECT_PLAN.md           V2 project plan and build rationale
├── README.md                 this guide
├── START_WINDOWS.bat         Windows double-click launcher
└── package.json              no runtime dependencies
```

No React or Socket.IO is needed. The server uses a simple custom WebSocket protocol; browser clients send `{event, payload, id}`, and the server replies with `{event:'ack', data, id}`, plus server-pushed state/chat/tick messages. The server computes all puzzle answers, enforces role permissions, validates input and sends each player **only the data their role is allowed to see**.

`sessionStorage` holds each browser tab's reconnection token. Room secrets are kept only in server memory. A disconnect pauses the mission clock, pending-confirm countdown and lockouts; reconnecting with the session token resumes. Restarting generates new puzzles, clears attempts and readbacks, clears chat and returns players to the lobby.

## Running the tests

```powershell
npm test
```

Or, using only Node:

```powershell
node --test
```

The test suite covers complete cooperative victories in all difficulty modes, randomized puzzle solvability, role-specific data, authorization checks, lockout timing, reconnection, Black Vault features, and real two-client WebSocket chat. See `docs/TEST_REPORT.md` for test counts and limitations.

## Troubleshooting

| Symptom | Suggested fix |
|---|---|
| `node` is not recognized | Install Node.js 22+ and restart VS Code. |
| `Cannot find module server/index.js` | Open the inner `SplitReality` folder, not `public` or the ZIP itself. |
| `EADDRINUSE: 3000` | Another server already uses port 3000. Close it with `Ctrl+C` or set a new `PORT`. |
| Browser cannot reach `localhost:3000` | Check that `node server/index.js` is still running. |
| Phone can't reach the laptop address | Use the laptop's actual Wi-Fi IP; check same network and private firewall access. |
| One tab seems to kick out another | Open a **new tab** with the URL rather than duplicating a tab with a saved session. |
| Lost room after closing server | This is expected: all rooms and chat live in RAM. Start a new room. |
| Timed out / wrong puzzle answer | The lockout is deliberate. Exchange missing information; don't guess. |

## Boundaries and security

This is **a classroom/LAN project**, not a hardened public internet service. It uses a minimal custom WebSocket implementation and in-memory rooms. The WebSocket upgrade checks same-origin browser headers, input length and action rates are limited, room codes and tokens use cryptographic randomness, but there is **no user authentication, persistent database, IP-level abuse protection, or production-grade load control**. **Do not forward port 3000 to the public internet or deploy this source unchanged.** If remote play becomes necessary, first plan for maintained WebSocket libraries, HTTPS, stricter origin/rate/connection checks and operational monitoring.

## Contact and contribution

This is a self-contained university project. You may inspect, edit, present, and extend the source code. It includes an MIT license. Start with `server/engine.js` to understand the puzzles and `public/js/app.js` to see how the interface works.
