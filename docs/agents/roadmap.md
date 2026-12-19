# High-Value Improvement Roadmap

## Recently Completed

1. Trigger and timer reliability
- Centralized run-state transitions through GameLevel orchestration methods.
- Added anti-cheat sanity checks for impossible run times and invalid checkpoint counts.
- Added deterministic trigger/timer unit coverage.

2. Multiplayer smoothing
- Added interpolation for remote player transforms to reduce visible jitter.
- Improved update handling to reduce abrupt remote snaps.

3. Camera robustness (phase 2)
- Unified orbit and follow modes into one `MyArcRotateCamera` with a pure spring-arm module (`src/cameras/camera-rig.ts`); removed the separate `FollowCamera` and its jitter-prone wall-avoidance loop.
- Spring arm probes the desired pose, pulls in immediately, tilts toward top-down when squeezed, and eases out with a clearance dwell/hysteresis; follow mode ignores camera triggers, manual drag suspends follow until the player moves, and editor edit mode suspends follow while free-camera editing bypasses the arm.

4. Physics stability (phase 1)
- Kept remote-player physics pre-step suspended for the entire interpolation window.
- Added collision layer audit helpers and tests to detect contradictory mask setups.

5. Replay and ghost quality (phase 1)
- Added replay format versioning (`v1`) and payload validation.
- Added fail-safe handling for missing/corrupt/unsupported replay data.
- Added replay metadata capture/surface (player, time, date, map, replay version, source).
- Added legacy replay migration path with warning logs and tests.

6. UX polish (phase 1)
- Improved onboarding copy in lobby/settings flows.
- Added explicit start/end/teleport run-status feedback in timer UI.
- Added multiplayer connection status indicators for connect/disconnect/reconnect states.

7. Multiplayer authority hardening
- Moved further toward server-authoritative transform resolution with distance and speed validation.
- Kept local prediction minimal and capped. Added client correction via rubber-banding when cheating or severe desync occurs.
- Implemented rate-limited teleport flags to allow legitimate instant movement.

8. UX polish (phase 2)
- Reverted timer position back to bottom-center to avoid overlapping with game settings in top-right. Kept `pointer-events: none` safety.
- Tuned multiplayer connection messages to hide on success, minimizing screen clutter.
- Mapped distinct sound effects to critical state transitions (start, reset, teleport, connect, disconnect).

9. Replay and ghost quality (phase 2)
- Separated local-best and bundled-map-record storage slots to prevent local runs from overwriting bundled map records.
- Added explicit migration telemetry via warning logs for legacy storage key conversions.

10. Multiplayer lobby polish
- Removed "Select Level" selector in multiplayer mode — server now dictates the map.
- Lobby shows read-only current map info with correct wall count from the running level.
- Fixed server `/api/levels` hardcoded wall count returning 0.
- Color/nickname change detection loop in player sync identified (reduced player mesh recreate cycles).

11. Dev tooling infrastructure
- Browser automation for visual debugging via the global Playwright MCP (`playwright` server, headless Chromium; see `homelab-ai/docs/browser-automation.md`).
- Moved opencode.json configuration to `~/.config/opencode/` (out of project root).
- Fixed all ESLint errors (unused catch bindings, `any` casts).
- Formatted all source files with Prettier.

12. CSS and UI cleanup
- Added `--color-text-secondary` design token (was referenced but never defined).
- Unified `--color-status-positive`/`--color-status-negative` to alias `--green`/`--red` (were unused dark variants).
- Normalized all `font-weight: bold` to numeric `700` for consistency.
- Replaced `.debug-dot` colored dots with `.status-badge` pill badges (white=active, gray=inactive).
- Restructured PlayerInfoUI debug HUD into 3-row layout: FPS, VS/HS speeds, MOVING/JUMPING badges.
- Moved camera-triggers visibility toggle from Game Settings to Editor tab content.
- Split editor level summary from single line into individual rows (name, walls, triggers).
- Fixed PlayerInfoUI checkbox/F2 desync — `toggle()` now syncs game-settings checkbox; `show()` updates internal `enabled` flag.
- Fixed collision toggle checkbox staying checked in single-player — now toggles `player.collisionEnabled` directly when `multiplayer` is absent.

13. Visuals and audio polish
- Replaced placeholder wall textures with Poly Haven CC0 grass/rock/wood terrain (diffuse + normal maps, world-scaled tiling); fixed box face UV axes and kept flag-panel UVs untiled.
- Added generated jump/landing/wall-hit sounds, surface-specific landing and wall-hit audio, and surface-tinted landing dust.

## Next Priorities

1. Investigate and fix the `__playground_message_types` warning from `@colyseus/playground` monkey-patch.
2. Resolve the remaining player create/remove cycle in `updatePlayers` when color/nickname changes.
3. Add server-authoritative level sync — broadcast the current map name/state from the room so all clients agree.
4. Add level count returned from the server to be dynamic rather than hardcoded.
