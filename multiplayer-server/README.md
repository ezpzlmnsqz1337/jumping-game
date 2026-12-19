# Multiplayer Server

Colyseus 0.15 backend for jumping-game, built from the `create-colyseus-app` template.

## Usage

From `multiplayer-server/`:

```bash
npm install
npm start        # tsx watch src/index.ts (dev)
npm run build    # clean + tsc -> build/index.js
npm test         # mocha + tsx
npm run lint
npm run format:check
npm run typecheck
```

The server listens on port **13370** (see `src/index.ts`) and serves the built client from `../dist` (written by the root `npm run build`).

## Structure

- `src/index.ts` — entry point; starts the Colyseus server on port 13370.
- `src/app.config.ts` — registers room `my_room` → `MyRoom`, serves `GET /` (built client) and `GET /api/levels`, mounts `/colyseus` monitor, and `/pg` playground (non-production only).
- `src/rooms/MyRoom.ts` — room logic: max 4 clients, server-authoritative speed/correction validation, chat, run times.
- `src/rooms/schema/MyRoomState.ts` — replicated state schema (`MyRoomState`, `Player`, `ChatMessage`, `TimeEntry`).
- `test/MyRoom_test.ts` — Mocha tests.
- `loadtest/example.ts` — scriptable client for `npm run loadtest`.
- `tsconfig.json` — TypeScript config (outputs to `build/`).

Production deploys use the repo-root `Dockerfile` (builds client + server, runs `node /app/build/index.js`) and `deployment/quadlet/jumping-game.container` (publishes host port 8081 → container 13370).

## License

UNLICENSED (see `package.json`).
