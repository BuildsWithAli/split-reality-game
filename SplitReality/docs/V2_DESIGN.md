# SPLITREALITY V2 — EXTREMELY DETAILED IMPLEMENTATION PLAN

Version: 2.0 | Project: The Signal Vault | Audience: University Web Technologies

## 1. Project objective

Create a distinctive two-player escape-room application that demonstrates client/server architecture, browser DOM manipulation, HTML forms, CSS responsive design, persistent socket connections, message passing, session management, role authorization, game-state machines, basic security, randomized puzzles and automated tests. Both players interact with different views of the same virtual facility. Each is essential to completion; neither gets all the correct inputs and controls in one screen.

The project is deliberately **local-first**. It must start in Visual Studio Code using `node server/index.js`, without a domain, registration, database, API keys, React, or third-party npm downloads. Two browser tabs on a single computer or two devices on the same LAN are sufficient.

## 2. Chosen scope

IN SCOPE: Room creation, six-character codes, two seats, session resume, three difficulties, five randomized sectors, rotating puzzle responsibilities, partner confirmation, escalating lockouts, shared countdown, shared event ledger, in-app text chat, typing signals, quick callouts, mobile drawer, private dry-run, final dual authorization, restart, unit tests, two-client integration tests, README, Windows launcher and demo script.

OUT OF SCOPE: Cloud hosting, domain registration, online user accounts, persisted chat histories, cross-device remote internet sessions, voice/video calls, matchmaking, payments, public leaderboards and mobile app store deployment. These are not needed for a strong university evaluation.

## 3. User journeys

### 3.1 Host player
1. Launch Node server in VS Code.
2. Navigate to `http://localhost:3000`.
3. Choose Recruit, Operative or Black Vault, click Create Room.
4. Share the six-character access code.
5. Mark Ready and wait for the second person to mark Ready.
6. Press Start Mission. Explain the role information visible on their terminal and exchange the missing information.
7. When the partner requests an approval, review the entire drafted sequence/number set, then Confirm or Reject.
8. Use local chat for communication. If the partner disconnects, wait for reconnection and resume from where the clock stopped.
9. Finish all five puzzles. Optionally Restart for new randomized puzzles.

### 3.2 Joining player
1. Open the same local URL on a second browser or another device on the LAN.
2. Enter the six-character room code.
3. Mark Ready.
4. Use their own role-restricted clues, controls, confirmation actions, route simulation and split key to cooperate.
5. Leave or reconnect using the saved session token if the browser connection drops.

### 3.3 Instructor evaluation
1. See that opening the web page alone is not the whole system: node server provides rooms, state, and validation.
2. See two visibly distinct role views that synchronise instantly.
3. See the team use communication to produce, mirror and approve a puzzle submission.
4. See a failed submission generate a penalty and escalating temporary lockout.
5. See the same mission continue after a disconnected player reconnects.
6. See mobile responsiveness, tests, and explainable architecture.

## 4. System architecture

Components:
- Client A: HTML/CSS/vanilla JS Observer browser.
- Client B: HTML/CSS/vanilla JS Operator browser.
- Node.js HTTP server: static file serving, health check.
- WebSocket protocol: request/ack, room snapshots, per-second ticks, feedback, chat.
- Engine: deterministic state transitions given generated secrets + input actions.
- In-memory rooms: dictionary keyed by six-character codes; two seats maximum.

Sequence: browser loads files → opens `/ws` → sends room:create or room:join → server validates → server attaches socket to seat → sends role-specific `room:state` → users send `game:action` → server checks phase, role, lockout and action shape → engine updates authoritative room → server sends acknowledgement + fresh redacted snapshots.

No browser computes a winning answer from a secret stored in another role. The server holds both answers and checks all submissions.

## 5. Roles

Observer and Operator are stable player seats. Analytical and execution responsibilities switch by sector.

| Sector | Analyst | Executor | Confirmation |
|---|---|---|---|
| 1. Conditional Cascade | Observer | Operator | Observer confirms Operator draft |
| 2. Calibration | Operator | Observer | Operator confirms Observer draft |
| 3. Drift-Corrected Pressure | Observer | Operator | Observer confirms Operator draft |
| 4. Cartographer/Pilot | Operator | Observer | No confirm; only Pilot moves |
| 5. Split Key | Both | Both | Each submits separate partner code |

Role checks are performed on the server, never just by disabling buttons in HTML.

## 6. Puzzle specifications

### Sector 1 — Signal Relay
Generate random ON/OFF values for three lamps, 8 possible bit patterns. Generate a different random permutation of TRIANGLE, CIRCLE, SQUARE, CROSS for every pattern. Operator sees ONLY lamps and a set of four symbol buttons. Observer sees ONLY the eight-row rulebook. After four buttons, the server saves a draft; it does not report which presses are correct. Observer must confirm the whole draft within 15 seconds. Wrong confirmed drafts incur penalties. Operator may clear and re-enter a sequence before submitting.

### Sector 2 — Frequency Lock
Generate three noise digits (Observer) and three secret offsets plus a randomized permutation of operations add/subtract/double-then-add (Operator). Target for wheel i is `mod10(ni + oi)`, `mod10(ni − oi)` or `mod10(2·ni + oi)` as specified on its secret table. Observer turns the dials. Operator sees a live value mirror and approves the proposed triple. Black Vault adds a readback where the Operator must enter the noise triple heard from Observer. Wrong readbacks cost five seconds, no strike.

### Sector 3 — Pressure Matrix
Generate target valves A/B/C in 0–9 and independent drift gauges G1/G2/G3, available only to Operator. Observer gets four modular equations:

```
(A+B+G1) mod10 = C1
(B+C+G2) mod10 = C2
(A+C+G3) mod10 = C3
(A+B+3C+G1) mod10 = C4
```

The *fourth* equation is deliberate. The proposed three-equation system always has a second distinct candidate `(A+5,B+5,C+5) mod10`; a generator that rejects non-unique three-equation instances can never succeed. The C4 equation separates those two solutions by five mod 10. The generator enumerates all 1,000 triples to guarantee uniqueness. Operator enters valve settings; Observer mirrors, checks and confirms. Black Vault requires Observer to read back the gauge digits first.

### Sector 4 — Blind Corridor
Create a 5×5 grid from A1 to E5 and eight random hazards, excluding start and goal. Start direction is randomized. Search reachable states `(x,y,facing)` with breadth-first search, using F move forward, L rotate left and R rotate right. Discard maps with no path or shortest path outside 8–24 commands. Operator sees hazards and facing and has a 60-character private dry-run tool. Dry-run reports safe, hazard at step k, or boundary at step k. It is free on Recruit and costs five seconds otherwise; it remains available during lockout. Observer sees only position and goal, cannot see hazards or facing, and is the only person allowed to issue F/L/R actions. Collisions reset position and facing, penalize and lock both terminals.

### Sector 5 — Split Key
Generate independent four-digit codes O and P, allowing leading zeros. Observer sees P's first two digits and O's last two digits. Operator sees O's first two digits and P's last two digits. Each player must submit the partner's *complete* four-digit code. Both successes are required to win. In Black Vault, each role's own last-half display disappears 25 seconds after the final stage activates. Server snapshots are refreshed at the deadline and never expose the full code.

## 7. Shared rules and timers

- Mission duration is 20/15/12 minutes for Recruit/Operative/Black Vault.
- Timers and game transitions are server authoritative. Browser timers are display-only.
- Submission requires other-role confirmation in the first three sectors; draft expires after 15 seconds without penalty.
- Incorrect approved answers, collisions and wrong final keys cost 12 seconds.
- Each sector tracks its own wrong-attempt count. Wrong attempt n locks controls for `base_ms * 2^(n−1)` where base is 5s Recruit or 10s otherwise. Lockout counts against the mission clock and is not capped.
- During lockout, chat and private route simulation are still available.
- Six most recent non-secret events appear on both screens; do not include hidden answer fragments.
- Disconnect pauses mission countdown, confirm expiry and lockout. Resume shifts pending deadlines and lock deadlines by the time spent paused.
- Reconnection session tokens live in sessionStorage per browser tab. Closing the server clears rooms because no persistence is installed.
- A room can restart only after win/loss, and the Observer initiates it. Restart clears readiness, chat, penalties, timers and puzzle secrets.

## 8. Chat behavior and security

Each browser can emit `chat:send` with a text field. Trim whitespace, strip control characters, reject empty text and values over 200 Unicode codepoints. Limit rate to 5 messages per 10s per connection. Attach sender role, timestamp and monotonic room message ID; retain maximum 100 entries in server memory. Broadcast only to sockets attached to the same room. Reconnection sends chat history in chunks of 12 messages to remain below the native frame size. Draw messages by assigning `element.textContent`, not `innerHTML`, to prevent script injection. Provide six fixed one-tap phrases, a typing indicator throttled at one event/second and an idle-ping reminder after 60 seconds of partner inactivity.

Voice/WebRTC is an optional later phase, not implemented. Microphone access commonly requires secure contexts, and off-LAN calling needs network traversal features; unnecessary for class demonstration.

## 9. Interface design

Visual language: midnight blue surfaces, cyan outlines, warm orange pending state, red critical state, monospaced telemetry, large LED numbers, cards and stage rail. Responsive breakpoints put mission consoles above telemetry and a fixed bottom drawer for text chat on phones. Color is supplemented with text and icons for accessibility; label switches and fields. Browser keyboard shortcuts F/Left/Right are supported for the Pilot, except when typing.

Pages/regions: Home (create and join); Lobby (room code, readiness, network hint); Mission header and timer; five-sector tracker; primary role console; partner approval notice; lockout status; crew connection indicators; shared ledger; chat panel/drawer; help modal; victory/failure recap. Never show data belonging to the opposite role by accident.

## 10. Server structure and API

Server files:
- `server/index.js` binds HTTP routes, WebSocket connections, room joins, sessions, chat, ticker, janitor and broadcasts.
- `server/engine.js` creates puzzle secrets, controls transitions, enforces permissions and generates role-specific snapshots.
- `server/websocket.js` implements a minimal local-only RFC 6455 text-message transport, frame size protection, ping/pong and a same-origin browser header check.

Client emits:
- `room:create {mode}`, `room:join {code}`, `room:resume {code,token}`, `room:ready {ready}`, `room:start`, `room:restart`, `room:leave`.
- `game:action {type,...}` including signal:press/clear, frequency:adjust/submit, pressure:adjust/submit, confirm:accept/reject, readback:submit, maze:dryrun/move, final:submit.
- `chat:send {text}`, `chat:typing {}`.

Server emits:
- `ack`, `room:state`, `mission:tick`, `game:feedback`, `room:closed`, `chat:history`, `chat:message`, `chat:typing`.

Only the sender receives maze dry-run output in the corresponding ack. `room:state` excludes cross-role secret fields by design. Chat intentionally permits transmitting clues because communication is the gameplay mechanic.

## 11. Verification strategy

1. Unit-test generated puzzle uniqueness, maze reachability and path length across hundreds of random instances.
2. Unit-test full victory, both seats, all five sectors, all three modes.
3. Test authorizations: a player cannot run their partner's sector controls or confirm their own draft.
4. Test lockout math and time penalties after first and second errors.
5. Test confirmation expiration and cancellation (no penalty).
6. Test Black Vault readback, visibility cutoff, and protected secrets.
7. Test disconnect/resume preserving the shared timer and lockout/confirmation remaining durations.
8. Start a real HTTP/WebSocket server in the test harness, connect two Node WebSocket clients, test room join/readiness, chat, stage changes and message isolation across rooms.
9. Inspect static browser rendering at desktop and phone widths, check for uncaught JS errors and horizontal overflow.
10. Perform human LAN playtest on the instructor's real devices before submission (environment may block a real Wi-Fi simulation).

## 12. Release and submission

Deliver one ZIP including all source code, tests, screenshots, README, project plan and viva guide. Verify `node --test` passes in the final packaged directory. Provide a Windows starter script and simple localhost instructions. The live university demo should use a laptop as the server and a second tab or phone as joining player. Do not claim the room works over the public internet without special networking infrastructure.

## 13. Potential extensions after the assignment

Browser WebRTC audio; accessibility improvements; locally persisted high scores; sound design; chapter editor; multiple simultaneous missions with admin dashboard; genuine public hosting with secure TLS, authentication and production WebSocket stack. Keep these separate from the core classroom submission.

## 14. Success criteria

- Both players can create/join in under a minute using just browser and Node.
- Each sector needs information/controls allocated to both players.
- A player cannot complete the first three stages by guessing partial answers from live correctness feedback.
- All five levels can be solved from generated clues with no impossible layouts or ambiguous pressure answers.
- Role-restricted secrets stay out of the partner's role snapshot.
- Text chat works and retains the last 100 messages during a room's lifetime.
- Shared timer, penalties, lockouts, confirmations and reconnection function correctly.
- Game works on mobile layouts and provides clear error messages.
- Automated tests run without internet or npm packages.
- Teacher can inspect source and understand each web technology used.
