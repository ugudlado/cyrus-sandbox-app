# AGENTS.md

Guidance for AI coding agents working in this repo. See `README.md` for the intro.

## Overview

A throwaway Node HTTP app used only to test Kittu. Plain Node, ESM (`"type": "module"`), `engines.node` `^20.19.0 || ^22.13.0 || >=24`. Content is disposable: there are no real secrets and no deploy steps.

## Commands

```sh
npm test         # node --test; no install needed
npm run lint     # eslint .; run npm install first (npm ci also works, package-lock.json is committed)
npm start        # node src/server.js; PORT defaults to 3000
```

To run one test, filter by name: `npm test -- --test-name-pattern="GET /ping"` (the pattern is a regex matched against the test name). To run a single file, pass its path: `npm test -- test/app.test.js`.

There is no CI on purpose, so run `npm test` and `npm run lint` before finishing.

## Layout

- `src/app.js`: `handle(req, res)` and `createServer()` (wraps `http.createServer(handle)`). `handle` takes the path without its query string and is a flat chain of `if (req.method === "GET" && path === ...)` blocks for `/`, `/health`, `/ping`, `/hello`, `/version`, `/echo` and `/time`. Anything else returns 404 `{"error":"not found"}`.
- `src/server.js`: entry point. Reads `PORT` and logs `listening on <port>`.
- `test/app.test.js`: `node:test` and `node:assert/strict`. Starts a real server on port 0 in `before`, closes it in `after`, and calls it with `fetch`.
- `eslint.config.js`: flat config with `js.configs.recommended` and node globals.
- `node_modules/`, `.claude/` and `.tmp/` are gitignored. Worktrees go in `.tmp/worktrees/<slug>`; ESLint skips `.tmp/`.

## Conventions

- Tabs for indentation, double quotes, semicolons. This is observed from the code; ESLint does not enforce it.
- Every response is JSON with a `content-type: application/json` header.
- Add a new route as another `if` block in `handle`, before the 404 fallthrough.
- A new or changed endpoint needs a test in `test/app.test.js` in the same change, and a new one goes in the list in `README.md`.
- Keep changes small: one focused change at a time.
- Don't add dependencies without need; the tests use none.

## Gotchas

- The version is only in `package.json` and its lock file: `/version` and its test read it from there.
