# SplitReality V2 — Test & Verification Report

## Automated test result

Run `npm test` or `node --test` in the project folder. The test suite contains **12 tests**, currently passing on **Node.js 22.16.0** in the build environment.

1. Full five-sector victory in all three difficulty modes.
2. Two hundred generated puzzle sets: exactly one Pressure Matrix solution and 8–24 step safe route.
3. Role-specific secret snapshots in every sector.
4. No Signal progress oracle; another role is required to approve.
5. Fifteen-second approval expiration and no-penalty rejection.
6. Wrong-attempt time penalty, role lockout and doubling lockout duration for Recruit/Operative.
7. Cartographer/Pilot access separation; private route test during lockout.
8. Disconnection preserves shared time and advances pending/lockout deadlines only when reconnected.
9. Black Vault readback and twenty-five-second fragment visibility.
10. Restart clears secrets, chat, readiness and penalty state.
11. Two live WebSocket clients: join, send chat and approve a sector; authorization and permissions enforced.
12. Room-level chat isolation, rate limiting, history and token resume.

## Static browser verification

The actual HTML/CSS/JavaScript UI was rendered using Chromium with mock server snapshots at desktop (1365×900) and phone (390×844) widths for Signal, Pressure, Corridor, and Split Key. All five renders had **no uncaught JavaScript errors or horizontal page overflow**. Screenshots in this folder are marked `v2_*.png` and illustrate the real V2 frontend under simulated valid states.

## What was not verified in this environment

A physical phone connected to a laptop hotspot or a university Wi-Fi access point was **not** tested. Network routing and firewall rules vary by device and network. Before submission, complete a real two-device Wi-Fi/hotspot walkthrough. Similarly, the app has **not** been security audited for public internet deployment and is designed for a trusted LAN.

## Known intentional exclusions

- No WebRTC voice/video.
- No internet-hosted server, registration, public URL or domain.
- No data persistence across server restarts.
- The minimal WebSocket handler is intended for local classroom traffic only.

## Developer regression commands

```bash
node --check public/js/app.js
node --check server/engine.js
node --check server/index.js
node --check server/websocket.js
node --test
```

Also test `http://localhost:3000/health` in a browser; it should respond with JSON indicating the server is healthy.
