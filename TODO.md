# TODO

- `app/app.js` `send()`: swallows `flush()` rejections, so `run()`'s `Promise.all(writes).then(refresh, …)`
  never reaches its error handler, and an offline or rate-limited write triggers a second `flush()` straight
  away through `refresh()`. Fix: let `send()` return the rejection to callers that want it. (Weekly check-in PR review.)
