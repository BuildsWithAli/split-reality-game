# SplitReality V2 — Live Demo & Viva Preparation

## What to say at the start

> SplitReality is a cooperative two-player escape-room website built using HTML, CSS, JavaScript, Node.js and native WebSockets. The two people enter the same room code but each receives a different, role-restricted view. Neither player has all the information and control required to solve the puzzles. The game server owns the timer, secrets, penalties and puzzle validation. We built it to run locally without a domain, API key or database.

## Demonstration setup (5–10 minutes)

### Before the presentation

- Test Node.js using `node -v` (must show version 22 or newer).
- Unzip the project and open the inner `SplitReality` folder in VS Code.
- Open one VS Code terminal and run `node server/index.js`.
- Decide between two browser tabs on one laptop (most reliable) and laptop+phone on the same Wi-Fi/hotspot (most impressive). Do not rely on campus Wi-Fi if it isolates devices.
- Use **Recruit** mode for the shortest live walkthrough, since it allows 20 minutes and free route dry-runs.
- Keep a second terminal for `npm test`.

### Suggested order

1. Show the homepage and its difficulty selector. Create a Recruit room.
2. Show the six-character room code. Join on the second device/browser tab.
3. Show that each seat has a separate browser connection and Ready status synchronizes.
4. Press Start on the Observer.
5. **Signal Relay:** Operator reads lamp states 0/1. Observer matches the 8-row rulebook, says the corresponding four symbols. Operator queues them. Observer receives the approval panel, compares the draft, confirms. Both automatically advance.
6. **Frequency Lock:** Observer reads the three NOISE values. Operator calculates each wheel according to the secret offsets and operations and sends the three target digits back. Observer dials and submits. Operator sees a live mirror and approves.
7. **Pressure Matrix:** Operator reads the three GAUGE drifts. Observer computes the target valves from four equations; Operator dials and submits. Observer confirms. You can explain the extra checksum mathematically.
8. **Blind Corridor:** Operator sees hazards, current facing and the dry-run route tool; Observer sees only the safe/unknown map and is the only one who can move. Operator gives F/L/R command sequence. Observer executes.
9. **Split Key:** Each player announces their OWN last two digits. Each enters their PARTNER'S full four-digit code using the partner's first two already on screen.
10. Show the victory screen, remaining time, total penalties and restart option.
11. Demonstrate mobile chat drawer and quick callouts; restart to show randomly generated new secrets.
12. In VS Code, run `npm test` and explain at least one unit test and one real WebSocket integration test.

## How to solve each sector manually

### Signal Relay

If the Operator's lamps are `OFF, ON, OFF`, the bit pattern is `010`. Find the rule row labelled `(010)` and read the symbol names exactly in left-to-right order. Correctness is NOT reported until the four-symbol draft is confirmed by the other player.

### Frequency Lock

For each wheel ask Observer for its noise digit N. Operator reads its offset O and formula:

- ADD: `(N + O) mod 10`.
- SUBTRACT: `(N − O) mod 10`; add 10 first if the result is negative.
- DOUBLE THEN ADD: `(2×N + O) mod 10`.

Example: noise 7, offset 6, ADD gives `(7+6) mod10 = 3`. Tell Observer `3` for that wheel. At all three positions, Operator confirms.

### Pressure Matrix

The Observer receives C1,C2,C3,C4. Operator sends G1,G2,G3. First subtract drift modulo 10:

```
S12 = (C1 − G1) mod10 = A + B mod10
S23 = (C2 − G2) mod10 = B + C mod10
S13 = (C3 − G3) mod10 = A + C mod10
Scheck = (C4 − G1) mod10 = A + B + 3C mod10
```

Try A from 0 to 9:

```
B = (S12 − A + 10) mod10
C = (S13 − A + 10) mod10
```

Keep only candidates for which `(B+C) mod10 = S23` and `(A+B+3C) mod10 = Scheck`. Exactly one candidate survives. This is an interesting point for your viva: the original three-equation suggestion had a second mathematically identical solution; a fourth checksum fixes that problem.

### Blind Corridor

The Operator sees both hazards and starting direction. Example starting face EAST: `F` moves one cell right, `L` changes facing NORTH, `R` changes facing SOUTH. Operator can type a string like `FFRFFLFFF` into the private Dry-Run panel to see whether it is safe or hits a hazard; on Recruit the trial is free. Only the Observer can actually enter F/L/R. Don't guess through hazards, as their location is not revealed to the Pilot.

### Split Key

Suppose Observer has **partner first 28** and **own last 34**; Operator has **partner first 56** and **own last 19**. Observer says “34” to Operator, Operator says “19” to Observer. Observer enters `2819`, Operator enters `5634`. Both successful submissions win. These numbers are purely illustrative; the game generates new values every time.

## Common viva questions and concise answers

**Q: Why didn't you just build a simple HTML game?**  A: The assignment covers web technology, so we implemented real-time client/server state, session recovery, communication, input validation, responsive UI, role-based permissions and automated integration tests.

**Q: What is WebSocket?**  A: A persistent two-way communication protocol. It lets the server push state updates and chat events to both players without repeated HTTP polling.

**Q: Why is the Node server required?**  A: It owns the official game state, hidden puzzle data, timer, roles and room memberships. A static frontend cannot authoritatively synchronize two strangers.

**Q: Does the server send all secrets to both devices?**  A: No. `getPublicState(room, role)` constructs separate, restricted snapshots. An Observer never sees Operator-only lamps/gauges/hazards unless the partner communicates them.

**Q: How do you ensure one person cannot approve their own draft?**  A: Every request is checked against the authenticated room seat. If `room.pending.by === role`, `confirm:accept` is rejected server-side.

**Q: Why not show whether a press is correct immediately?**  A: It would let one player brute-force a correct sequence by observing progress. V2 evaluates the complete draft only after the other person approves it.

**Q: How are lockouts calculated?**  A: Base milliseconds times `2^(n−1)` where n is wrong attempts in the current sector. Base is 5 seconds Recruit, 10 seconds other modes, plus a 12-second timer penalty per wrong attempt.

**Q: What happens if a player disconnects?**  A: Server pauses the game, keeps room state and reconnection token, and resumes with adjusted deadlines when both seats are online again.

**Q: How do you protect chat?**  A: Server checks message length/rate and strips control characters. Client renders message text with DOM `textContent`, not HTML. Chat broadcasts only within the room.

**Q: Why not use Socket.IO?**  A: Native browser WebSockets plus a small Node WebSocket handler provide everything needed for a small local classroom application with no installed dependencies. For public deployment we would switch to a maintained WebSocket library.

**Q: What are potential limitations?**  A: Room state is in memory only; public internet play and voice are intentionally excluded. The minimal WebSocket transport is suitable for trusted local use, not as an unchanged public service.

**Q: Can two people use different phones?**  A: Yes if one Node-running host laptop and both phones can connect to its local IP on the same network. A phone is a browser client, not a server.

**Q: Can two people play from different cities?**  A: Not out of the box. They would need a private network connection/tunnel or public deployment with suitable security and networking. The assignment does not require that.

**Q: What would you improve next?**  A: Voice via WebRTC (with HTTPS/STUN/TURN where needed), a richer level editor, accessibility and test coverage, persistent high scores, and production hosting only if justified.

## Three-person demonstration protocol

If you are demonstrating solo, use two separate tabs and tell the teacher which tab corresponds to which player. If you have a classmate, let them be the second player. For maximum impact, use one laptop and one phone; your laptop screen shows the Analyst's secret row while your classmate's phone shows a different control interface.

**Never reveal the entire solution by opening the Node engine during the live puzzle.** Solve it through the UI first, then explain the actual secret storage code as part of the technical viva.
