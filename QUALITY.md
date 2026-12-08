# QUALITY

## app/style.css
- `#buttons { … flex-wrap: nowrap; }` in the landscape block is overridden on the next line by
  `#buttons { flex-wrap: wrap; }`. Fix: drop the dead `nowrap`. (Weekly check-in PR review.)
