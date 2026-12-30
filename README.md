# cyrus-sandbox-app

A tiny Node HTTP app used only to test a self-hosted Cyrus. It is the one repository the test GitHub token may write to.

```sh
npm test     # node --test, no dependencies
npm run lint # ESLint, check only (run npm install first)
npm start    # PORT=3000 by default, prints "listening on 3000"
```

The app's endpoints are `GET /`, `GET /health`, `GET /ping`, `GET /hello`, `GET /version`, `GET /echo`, `GET /time` and `GET /random`.

Example: `GET /random?min=1&max=6` answers a whole number from `min` to `max`, both included:

```sh
curl 'localhost:3000/random?min=1&max=6'
# {"random":4}
```

Both `min` and `max` are required whole numbers from -1000000000 to 1000000000, and `min` must not be greater than `max`. Otherwise it answers 400 with `{"error": ...}`.

There is no CI on purpose: tests run locally and in Cyrus worktrees.
