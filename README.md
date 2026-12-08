<img src="assets/icon.svg" width="64" height="64" alt="">

# NeuroBuddy

A desk clock for an old phone that pops up swipeable task cards from a Trello board.
Swipe right = do it, left = not now, up = deal something else (the task you were on waits
underneath; swipe down to swap back). Saying no walks through the card's checklist,
then asks about missing the deadline, breaking it down, or a bad-brain-day skip.

- `app/` – the web app (served by GitHub Pages), `npm test` runs the logic tests.
- First open: `<app url>#key=…&token=…&board=…` (stored on the device only).
- `phone/` – notes on the desk phone (Galaxy A20e) setup.

## Weekly check-in (before the Tuesday stand-up)

A scheduled Claude job on outsee2 looks for evidence of last week's work and puts one card in the
board's **Check-in** list. Its description ends with a json block:

    ```json
    {"standup": "2026-12-08", "cards": [{"id": "<card id>", "guess": "partly", "evidence": "a few words"}]}
    ```

The phone offers it first (at most once an hour; also in the menu: *Weekly check-in*):

1. Each "This week" card with Claude's guess: right = done (moves to Done), left = not done, then why:
   badly written / unrealistic / had to wait / pulled onto something else (with an optional note), and
   swipe up for 20 more specific reasons, four at a time. Each belongs to one of five kinds (a–d above, plus
   e: brain said no), which the log counts. Edit the list in `app/weekly.js` (`DETAILS`).
   A "Now: plan this week" card marks the switch to planning.
2. What goes in "This week": carry-overs first (left sends them back to the Inbox), then a few Inbox cards,
   up to five, or "That's my week".
3. A three-line read-out for the stand-up (the menu shows it again on Tuesday).

Answers go back as moves and comments. The check-in card then gets a summary comment, which starts with
`Answered on the phone.` and ends with a one-line json block, and is marked complete (`dueComplete`):

    ```json
    {"answers": [{"id": "…", "name": "…", "outcome": "done|not", "reason": "a|b|c|d|e", "detail": "…", "note": "…"}],
     "week": ["<card ids now in This week, picked>"], "readout": ["Done: …", "Not done: …", "This week: …"]}
    ```

(One line in practice; `reason`, `detail` (a specific reason, if picked) and `note` only on "not".) A Tuesday job on outsee2
(`TimeTracker/digest/standup/checkin_card.py read`) writes them to the stand-up log. Logic in `app/weekly.js`.
