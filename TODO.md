# TODO

- `app/app.js` `flush()`: the outbox treats every 4xx as permanent and drops the write, including
  HTTP 429 (rate limited), which should be retried. Retry 429 (and maybe 408) like a network error.
  (Found in review of the weekly check-in PR.)
