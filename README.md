# cyrus-sandbox-app

A tiny Node HTTP app used only to test a self-hosted Cyrus. It is the one repository the test GitHub token may write to.

```sh
npm test     # node --test (run npm install first)
npm run lint # ESLint, check only (run npm install first)
npm start    # PORT=3000 by default
```

There is no CI on purpose: tests run locally and in Cyrus worktrees.
