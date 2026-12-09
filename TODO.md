# TODO

- `app/app.js` `send()`: swallows `flush()` rejections, so `run()`'s `Promise.all(writes).then(refresh, …)`
  never reaches its error handler, and an offline or rate-limited write triggers a second `flush()` straight
  away through `refresh()`. Fix: let `send()` return the rejection to callers that want it. (Weekly check-in PR review.)
- `app/app.js` `#stepInput` input listener: a pasted line break counts as "Go", so a multi-line paste saves the
  weekly note (or adds a step) straight away. Fix: submit on `beforeinput` `insertLineBreak` only, and check the
  Samsung keyboard's Go key fires it. (PR #3 review, declined there: paste is rare on the desk phone.)
