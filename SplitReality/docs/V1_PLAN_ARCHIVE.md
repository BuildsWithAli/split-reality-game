# SPLITREALITY: THE SIGNAL VAULT
## Detailed project plan — Web Technologies university project

**Version:** 1.0 · **Format:** two-player, cooperative browser escape room · **Deployment:** NONE required · **Devices:** two tabs, laptop + phone, or two laptops on the same Wi-Fi · **Primary stack:** HTML5, CSS3, vanilla JavaScript, Node.js built-in HTTP server, native browser WebSockets (no external dependencies).

---

## 1. Project definition

**Problem / opportunity.** Most student web projects are CRUD dashboards or clones. SplitReality demonstrates browser networking, state synchronization, role-based experiences, interactive game mechanics, input validation, timing, responsive design and error handling through a live, memorable demonstration.

**Concept.** Two people are trapped in different compartments of a fictional facility, The Signal Vault. They must restore five subsystems before the facility's countdown reaches zero. The **Observer** can read confidential information, maps, and formulas but cannot touch controls. The **Operator** can manipulate controls but cannot see the secret solutions. They must communicate verbally. Both see the same progress and countdown, with role-specific information. In the final puzzle, BOTH players must submit codes sourced from the OTHER person's screen.

**One-sentence pitch.** "An asymmetric multiplayer escape room where two phones share one world but not the same information."

**Main learning outcomes.** (1) Distinguish client-side rendering from server-side authority. (2) Use WebSockets for low-latency event delivery. (3) Design a role-aware state machine. (4) Validate untrusted network inputs. (5) Support disconnect/reconnect without corrupting progress. (6) Ship a responsive, accessible multi-device UI.

**Important scope boundary.** This is a working game, not a photorealistic 3-D FPS. A polished responsive 2-D control-room UI creates a much more reliable classroom demo and requires no graphics libraries or external APIs.

---

## 2. Core objectives and measurable acceptance criteria

| ID | Goal | How to verify |
|---|---|---|
| F01 | Make a session without registration | Observer clicks **Create Room** and gets 6-character code |
| F02 | Join from a second browser or device | Operator enters code and occupies second role |
| F03 | Different information per role | Observer has private clues; Operator has controls, not private answer values |
| F04 | Synchronized gameplay | Each valid action updates both screens without page reload |
| F05 | Five distinct puzzles | Sequence, digit lock, simultaneous-equations valves, blind maze, cross-coded dual authorization |
| F06 | Cooperative final stage | Each player must type the code displayed on the other player's screen |
| F07 | Shared authoritative timer | Server counts down; browsers display synchronized time; timeout ends game |
| F08 | Failure feedback | Invalid submissions cause strikes and modest time penalties |
| F09 | Disconnect safety | Game pauses when a player disconnects and resumes after token-based rejoin |
| F10 | Host restart | Host can restart after a win/loss; a fresh mission begins |
| F11 | Laptop/phone use | UI adapts to narrow portrait screens with touch-friendly controls |
| F12 | No public deployment | Run `node server/index.js`, access localhost or host's LAN IP |
| N01 | No database | Room and puzzle state stored in Node process memory |
| N02 | No paid services | All app fonts, styles, scripts, graphics served locally |
| N03 | Server validates moves | Tampered clients cannot skip stages or submit Observer-only/Operator-only actions |
| N04 | Documentation | Complete README, demo walkthrough, architecture and testing guidance |

---

## 3. Target users and user stories

**Primary users:** university classmates, instructor/examiner, student developer. Two people play on either one laptop or two devices on local Wi-Fi.

1. As the Observer, I create a room and share an easy-to-type code, so a friend can join.
2. As the Operator, I join without accounts or installation, so gameplay starts in a normal browser.
3. As either player, I see who is connected, whether each teammate is ready, and our current level.
4. As the Observer, I have enough confidential instructions to verbally guide the Operator.
5. As the Operator, I have responsive interactive instruments but no built-in access to hidden solutions.
6. As either player, I see immediate feedback for every interaction, including errors and progress.
7. As either player, I can lose my Wi-Fi briefly and rejoin using the same tab/session token.
8. As the examiner, I can watch two windows simultaneously and see a convincing real-time system.
9. As the presenter, I can restart the game quickly after showing the win screen.

---

## 4. Detailed puzzle specification

### Sector 01 — Signal Relay (sequence input)
- **Story:** Reactivate the four-color signal transmitter.
- **Observer sees:** Secret four-color activation order, presented as colored chips and written labels.
- **Operator sees:** Four large clickable physical-looking color switches and current progress.
- **Cooperation:** Observer reads order; Operator presses switches sequentially.
- **Server validation:** Each click must match the next secret color in sequence.
- **Success:** Fourth correct click activates Sector 02.
- **Failure:** Incorrect click resets this sequence; a strike and 12-second penalty occur.
- **Why unique:** Teaches event-by-event socket synchronization rather than only one final submit.

### Sector 02 — Frequency Lock (three independent dials)
- **Story:** Align an analog receiver with the hidden channel.
- **Observer sees:** Three-digit target frequency and short radio hint.
- **Operator sees:** Three digit wheels. Each wheel has + / – controls, wrapping between 0 and 9. An ALIGN button submits the setting.
- **Cooperation:** Observer tells the target; Operator adjusts each wheel.
- **Server validation:** Operator sends one numeric array [d1,d2,d3] of exactly three digits. Only an exact match passes.
- **Success:** Activate Sector 03.
- **Failure:** Strike + 12-second penalty; wheel settings stay for correction.
- **Why unique:** Shows stateful multi-control UI and atomic validated submission.

### Sector 03 — Pressure Matrix (logic and arithmetic)
- **Story:** Balance three pressure valves to keep the chamber stable.
- **Observer sees:** A small system of equations: A+B = x, B+C = y, A+C = z. Solutions are integers from 1 to 8.
- **Operator sees:** Three valve controls from 0–9 with +/– adjustment and a STABILIZE button.
- **Cooperation:** Observer solves the three equations, tells Operator each value; Operator sets controls.
- **Server validation:** Exact triple of solutions. Generated clues are mathematically consistent and yield one solution.
- **Success:** Activate Sector 04.
- **Failure:** Strike + 12-second penalty, controls stay in place.
- **Why unique:** Makes players reason, not just copy a password.

### Sector 04 — Blind Corridor (asymmetric navigation)
- **Story:** Guide a probe from A1 to E5 through a 5×5 grid with hidden hazards.
- **Observer sees:** Full map, including hidden hazard cells and current probe position.
- **Operator sees:** A 5×5 grid, start/exit and probe, but NOT hazard locations; four direction arrows and keyboard arrow-key support.
- **Cooperation:** Observer directs movements around hidden hazards.
- **Server validation:** Only up/down/left/right, one cell per action. Boundary moves are ignored. Hazard moves return probe to A1; strike and 12-second penalty.
- **Success:** Reaching E5 activates Sector 05.
- **Why unique:** A genuinely different cooperative mechanic, spatial reasoning and real-time map updates.

### Sector 05 — Dual Authorization (both players act)
- **Story:** Two-factor final override requires codes from opposite terminals.
- **Observer sees:** A private four-digit Observer code; must enter the **Operator's** code.
- **Operator sees:** A private four-digit Operator code; must enter the **Observer's** code.
- **Cooperation:** They exchange codes, each enters the code appearing on the partner's screen, and submit separately.
- **Server validation:** Each player's submission checked against the other role's secret; ready state is saved per role.
- **Success:** Once both are accepted, team wins.
- **Failure:** Wrong code costs a strike + 12 seconds. Correct entry cannot be undone in that round.
- **Why unique:** Both people actively interact; not a one-person control terminal.

**Game outcome.** Successful mission shows remaining time, total strikes, and a completion message. Time reaching zero shows a game-over screen with a host restart option. The app intentionally avoids gambling, advertisements, ranking pressure, or collection of personal data.

---

## 5. Screens and navigation

1. **Welcome / Home:** brand, atmosphere, explanatory tagline, Create Room card, Join Room card, How To Play, local-network hint.
2. **Lobby:** 6-character room code and Copy Link buttons, role identities, ready controls, waiting statuses, host-only Start Mission.
3. **Mission shell:** top status strip with room code, sector number, facility status, shared timer and a five-stage progress rail.
4. **Observer sector view:** intel dossier, instructions/clues, live progress visual, radio callouts, notes on team communication.
5. **Operator sector view:** clear tactile instrument panel, status readouts, interactions for relevant puzzle type.
6. **Connection overlay:** visible frozen game status while other participant is disconnected; automatic resumption on rejoin.
7. **Outcome screen:** win or loss, statistics, host restart.
8. **How to Play overlay:** short instructions covering two devices, roles, risks, and time limit.

### Visual direction
- **Theme:** premium retro-futurist control-room, dark navy/black backgrounds, steel panels, luminous cyan/orange/purple accent; no generic bootstrap appearance.
- **Typographic hierarchy:** enormous mission heading, readable body text, monospaced labels and measurements.
- **Animations:** subtle scanlines, pulse indicators, progress and stage changes; disabled/reduced for reduced-motion users.
- **Mobile:** single-column cards, sticky accessible controls, large tap targets, no horizontal scroll at 360px.
- **Semantics:** buttons for actions, labels for input, text explanations alongside colors and symbols, live regions for feedback.

---

## 6. End-to-end game flow

```text
Open site
  ├── Create Room → generate unique 6-character code → assign Observer
  └── Join Room (code) → validate code/seat → assign Operator
                  ↓
             Waiting lobby
                  ↓
        Both click Ready → Observer clicks Start
                  ↓
     Sector 1 → Sector 2 → Sector 3 → Sector 4 → Sector 5
                  ↓                      ↓
             Timer 0? → LOSS         Both codes correct → WIN
                  ↓                      ↓
                     Results → Host Restart → Lobby
```

**Disconnect transition:** `playing → paused` when either player goes offline. Store exact remaining time. When both identities reconnect, `paused → playing` with unchanged game progress and a newly computed deadline. The server never advances while paused.

**Session resume:** each browser tab stores its role's randomly generated unguessable session token in `sessionStorage`. On reconnection, browser sends room code + token; server reattaches the same role. The token is intentionally *per tab*, so two tabs on the same browser can play different roles.

**Game master:** Observer is initial room host and can start/restart. Operator cannot do host-only actions.

---

## 7. Architecture and data flow

```text
  Browser / tab A (Observer)       Browser / tab B (Operator)
   HTML + CSS + JS UI               HTML + CSS + JS UI
        |                                   |
        |     native WebSocket events              |
        +------------ LAN Wi-Fi ------------+
                         |
                  Node.js server
                   Node.js HTTP + native WebSockets
                         |
               Room manager / game engine
                 in-memory Map(code → room)
                         |
               Server validates every action
                         |
                  Role-filtered state
                 to each connected player
```

**Front end responsibilities:** present screens and instructions, collect inputs, render server state, display feedback, restore session after reconnect. Never decide whether a submitted answer is correct. Never include the opposing secret answer as part of that role's state.

**Back end responsibilities:** create/join/resume rooms, assign and validate roles, mark readiness, start/pause/end mission, generate puzzle variants, validate all actions, count strikes, synchronize a single timer, emit appropriate state to each player and clean stale rooms.

**Transport:** Native RFC 6455 WebSockets using Node.js built-in HTTP, with JSON request IDs, server acknowledgments, same-origin static assets, and automatic reconnect/resume. A small local-only WebSocket handler is included in source; no third-party modules are needed.

**Data model (conceptual):**

```js
Room = {
  code: 'ABC123', status: 'lobby|playing|paused|won|lost',
  stage: 0..4, durationMs, remainingMs, endsAt,
  strikes, stageData: { secret puzzle values and shared controls },
  players: {
    observer: { token, socketId, connected, ready },
    operator: { token, socketId, connected, ready }
  }
}
```

**Client events sent to server:**
- `room:create`, `room:join`, `room:resume` (with acknowledgment response)
- `room:ready`, `room:start`, `room:restart`, `room:leave`
- `game:action` (`signal:press`, `frequency:adjust`, `frequency:submit`, `pressure:adjust`, `pressure:submit`, `maze:move`, `final:submit`)

**Server events sent to clients:**
- `room:state` — role-specific snapshot on every meaningful state change
- `mission:tick` — updated countdown
- `game:feedback` — private or shared feedback and severity
- `room:closed` — the other player left, or server explicitly destroyed room

**Privacy & trust constraints:**
- Never put Observer-only clues in Operator's `room:state`.
- Never put Operator's final code in Observer's `room:state`.
- Sensitive puzzle solutions stay in server memory; client can't inspect source to find them.
- Every mutable action checks room membership, current stage, role, payload shape, and game status.
- Input length, per-client action frequency and room capacity are bounded.

---

## 8. Technical stack and why

| Part | Technology | Reason |
|---|---|---|
| Structure | HTML5 | Web Technologies fundamentals and semantic layout |
| Design | CSS3 | Fully custom, responsive dark sci-fi interface |
| Game UI | Vanilla JavaScript | Easy to understand during viva; no framework build step |
| Local server | Node.js | JavaScript front end + server; widely available |
| HTTP | Node.js built-in `http` | Serves static frontend assets with no npm packages |
| Realtime | Browser WebSocket + local Node WebSocket handler | Bidirectional JSON events, acknowledgments, reconnect/resume |
| State | Server-side Map | No database required for 2-player ephemeral rooms |
| Verification | Node built-in test runner | Run tests with `npm test`; simple and fast |
| Packaging | Source folder and ZIP | Easy transfer/submission, works without deployment |

**Environment prerequisites:** Node.js 22+ (no npm installation), any modern browser, same network (for multiple devices), permission through OS firewall if prompted. There are NO package dependencies and NO `npm install` step. The game can run entirely offline on a local network once Node.js is installed.

---

## 9. Local setup and LAN plan

1. Copy/unzip project folder to computer.
2. No installation of packages is needed; the project has zero external dependencies.
3. Start server with `npm start`.
4. On the host computer open `http://localhost:3000`.
5. Click Create Room. Open a second tab and join via the room code for the easiest demo.
6. Or connect phone and laptop to same Wi-Fi/hotspot. Note the terminal's LAN URL, e.g. `http://192.168.1.5:3000`; open it on phone and enter room code.
7. Each player clicks Ready; Observer clicks Start.
8. At the end, click Restart and try again.

**No purchased domain, certificate, hosting provider or cloud service is required.** HTTP on a trusted LAN is appropriate for this classroom prototype. If the phone cannot connect, check same hotspot/Wi-Fi, client isolation, port 3000, and firewall. Public network deployment would require HTTPS and different hardening steps, and is NOT within this project scope.

---

## 10. Failure cases and recoverability

| Condition | Expected behavior |
|---|---|
| Join with incorrect room code | Friendly inline error; no crash |
| Third player tries joining | "Room full" error; original two unaffected |
| Observer starts before both ready | Server rejects and UI explains |
| Operator attempts to start game | Server refuses |
| One tab refreshes | Same tab token resumes same role, stage preserved |
| One player loses Wi-Fi | Mission pauses; other player sees reconnect message |
| Wi-Fi returns | Socket reconnects and mission resumes automatically |
| Invalid stage/action payload | Server ignores/rejects; room state not corrupted |
| Incorrect puzzle response | Strike and timer penalty, status message |
| Countdown hits zero | Mission lost, inputs disabled |
| Browser opened on another laptop IP | Works if host reachable and firewall permits |
| Node process restarts | In-memory rooms disappear; users create a new room |
| Guest leaves deliberately | Shared room closes and both return to welcome |
| Many stale sessions | Idle rooms cleaned periodically |

---

## 11. Testing strategy

**Engine unit tests:** code generation validity, deterministic first-stage progression, role-based clue filtering, right/wrong action handling, timer penalty, final cross-code validation, out-of-bounds/hazard maze behavior, inability to operate wrong role/stage.

**Multiplayer integration tests:** two native WebSocket clients create/join, ready and start; state events reach both; third player rejected; reconnect role recovery; server pause/resume; full five-sector win; reset.

**Visual/manual tests:** 360px mobile viewport, laptop width, two windows side by side, cursor and touch controls, readable contrast, keyboard maze arrows, reduced motion, no network assets, clipboard share fallback, mobile hotspot connection.

**Negative tests:** wrong room code, wrong frequency, invalid final code, duplicate join, wrong-role action, pressing start before ready, stage action after completion, timer expiring, network interruption.

**Demo rehearsal:** Start on one laptop with two side-by-side tabs. Then, if available, demonstrate a phone via the same Wi-Fi. Never make a live demonstration depend exclusively on campus Wi-Fi.

---

## 12. Development phases and deliverables

**Phase A — Requirements & UX.** Freeze two roles, five sector mechanics, room lifecycle, visual theme and measurable acceptance criteria. **Deliverable:** this plan.

**Phase B — Backend foundation.** Node.js HTTP server, native WebSocket connection management, room ID generation, membership, role assignments, readiness, host start, state serialization. **Deliverable:** multiplayer lobby.

**Phase C — Game engine.** Server-driven countdown, five distinct puzzle implementations, transitions, success/fail, penalties. **Deliverable:** playable mission.

**Phase D — UI & responsive polish.** Welcome, lobby, observer/operator dashboards, controls, clues, stage indicators, feedback overlays, win/loss views. **Deliverable:** classroom-ready visual experience.

**Phase E — Resilience.** Session resume, pause-on-disconnect, room capacity, invalid action protection, stale room cleanup. **Deliverable:** reliable multi-device demo.

**Phase F — QA & documentation.** Unit/integration tests, bug fixes, manual demo script, README, concise viva questions. **Deliverable:** final ZIP.

---

## 13. Suggested live demo (about 5–8 minutes; not a performance guarantee)

1. Put two windows side by side (or laptop and phone) and point out that they run the same URL.
2. On Observer, click Create Room. On Operator, join with visible room code.
3. Both click Ready; Observer starts. Show both timers counting down in sync.
4. Show that the Observer knows the signal order but cannot press switches; only Operator controls them.
5. Mistype a color to demonstrate server-side validation, strike and time penalty.
6. Fix sequence; align three dials using Observer clue; solve three-valve equation.
7. Demonstrate hidden hazard map on Observer and blind controls on Operator; navigate to exit.
8. For dual authorization, exchange codes verbally and submit on both devices. Show victory.
9. Explain WebSockets, server state, session tokens, authoritative timing, role-filtered payloads.
10. Optional: refresh one tab or disconnect briefly to demonstrate pause/recovery; restart mission.

---

## 14. Viva / oral-defense preparation

**Why use WebSockets instead of simple page refresh?** Player actions and state changes should arrive quickly without polling or reloading; native WebSockets provide event-based synchronization, while client-side reconnection logic restores the session.

**Why use a Node.js server?** The server is the authoritative referee, maintains shared rooms, validates moves, tracks time, and filters each role's secret information.

**Why not put answers in frontend JS?** Source is visible to browser users; secret answers and validation must stay on server to preserve the game's asymmetric design.

**Why no database?** Rooms are short-lived, temporary and anonymous. In-memory state is simpler for local classroom demonstrations. A production version could persist results/recovery in Redis/PostgreSQL.

**What happens when a player disconnects?** The server freezes the remaining time, remembers the role's resume token and waits for both to reconnect; once both are present the game resumes.

**Why not deploy?** A local server can be reached by other devices on the same Wi-Fi. Deployment is optional, not a technical requirement for real-time multiplayer.

**What would you improve next?** Custom level editor, more puzzles, sound effects with mute control, voice chat, accessible non-color alternatives, spectator mode, scalable room storage and authentication.

---

## 15. Risks, boundaries, and non-goals

**Risk: classroom Wi-Fi blocks device-to-device traffic.** Mitigation: present using two tabs on one machine or use your own hotspot.

**Risk: gameplay requires verbal communication and an accompanying player.** Mitigation: demo with two browser windows, operator/observer simultaneously visible; rehearsal guide tells the exact flow.

**Risk: UI relies on colors.** Mitigation: color-coded buttons and Observer clues also include readable text names.

**Risk: users can forge requests.** Mitigation: each connection is linked to a role, actions and lengths are bounded and validated, and secrets remain server-side. The compact built-in WebSocket protocol is intended for a trusted local classroom network, not public internet production deployment.

**Non-goals:** 3-D engine, database/login accounts, cloud saves, player chat/voice/video, in-app purchases, domain/hosting, AI APIs, arbitrary >2 player rooms, cross-server room persistence, automated malware/security scanner, geographic location access.

**Definition of done.** From a fresh extracted ZIP with Node.js installed, two browsers can create/join/ready/start, solve all five different cooperative puzzles, see synchronized clocks and states, recover from refresh/disconnect, show a win screen and restart—all through a local server, with documented setup and passing automated tests.
