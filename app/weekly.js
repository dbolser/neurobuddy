// Weekly check-in before the Tuesday stand-up. Pure logic: no DOM, no network.
//
// Claude (a scheduled job on outsee2) looks for evidence of last week's work and
// writes one card into the board's "Check-in" list. Its description ends with a
// ```json block: { "standup": "...", "cards": [{ "id", "guess", "evidence" }] }.
// This walks Dan through it: was each "This week" card done (and if not, why),
// then what goes in "This week" now, then a three-line read-out for the stand-up.
// The answers go back to Trello as moves and comments; a Tuesday job writes the log.

export const REASONS = [
  { id: 'a', label: 'Badly written task' },
  { id: 'b', label: 'Unrealistic' },
  { id: 'c', label: 'Had to wait for something' },
  { id: 'd', label: 'Pulled onto something else' },
];
export const MAX_WEEK = 5;   // "This week" holds 3–5 things
export const INBOX_DEAL = 8; // Inbox cards offered after the carry-overs
export const NOTE_MAX = 200; // characters in a "pulled onto what?" note

// The json block that ends a card's description or comment (one line of json,
// fences on their own lines, so backticks in names or notes can't confuse it), or null.
export function jsonBlock(text) {
  const m = /\n```json\n(.+)\n```\s*$/.exec('\n' + (text || ''));
  try { return m ? JSON.parse(m[1]) : null; } catch (e) { return null; }
}

// The check-in card's payload, or null.
export function parseCheckin(card) {
  const j = jsonBlock(card && card.desc);
  if (!j) return null;
  {
    return Array.isArray(j.cards) ? { id: card.id, name: card.name, standup: j.standup || '', cards: j.cards } : null;
  }
}

// The check-in waiting for answers (oldest first), or null.
export function pendingCheckin(checkinCards) {
  const open = (checkinCards || []).filter((c) => !c.dueComplete).map(parseCheckin).filter(Boolean);
  return open[0] || null;
}

// "Search site v1: decide which milestones…" -> "Search site v1".
export function shortName(name) {
  const i = name.indexOf(':');
  if (i > 0 && i <= 40) return name.slice(0, i);
  const w = name.split(/\s+/);
  return w.length > 6 ? w.slice(0, 6).join(' ') + '…' : name;
}

// "pulled onto something else: server backup"; the card comment adds the letter: "(d) pulled onto…".
const plainReason = (a) => REASONS.filter((r) => r.id === a.reason)[0].label.toLowerCase() + (a.note ? ': ' + a.note : '');
const reasonText = (a) => '(' + a.reason + ') ' + plainReason(a);

// cards: every card on the board (byId); week / inbox: the cards in those lists, in board order.
export function startWeekly(checkin, byId, week, inbox) {
  const inWeek = (id) => week.some((c) => c.id === id);
  const items = checkin.cards.filter((c) => byId[c.id]).map((c) =>
    ({ id: c.id, name: byId[c.id].name, guess: c.guess || '', evidence: c.evidence || '', inWeek: inWeek(c.id) }));
  const reviewed = (id) => items.some((x) => x.id === id);
  const s = { checkinId: checkin.id, items: items, i: 0, phase: 'review', answers: [], deck: [], j: 0, picked: [],
    later: week.filter((c) => !reviewed(c.id)).map((c) => ({ id: c.id, name: c.name })),
    inbox: inbox.filter((c) => !reviewed(c.id)).slice(0, INBOX_DEAL).map((c) => ({ id: c.id, name: c.name })) };
  return items.length ? s : toCommit(s);
}

// startWeekly, plus the answers if there is nothing to ask: { next, effects }.
export function openWeekly(checkin, byId, week, inbox) {
  return finishIfOver(startWeekly(checkin, byId, week, inbox), []);
}

// After the review: the carry-overs (not done, plus anything added to "This week"
// since), then a few Inbox cards.
function toCommit(s) {
  // A reviewed card moved out of "This week" in the meantime goes back there if kept.
  const carry = s.answers.filter((a) => a.outcome === 'not')
    .map((a) => ({ id: a.id, name: a.name, carry: true, away: !s.items.filter((x) => x.id === a.id)[0].inWeek }))
    .concat(s.later.map((c) => ({ id: c.id, name: c.name, carry: true })));
  const deck = carry.concat(s.inbox.filter((c) => !carry.some((x) => x.id === c.id)));
  return Object.assign({}, s, { phase: deck.length ? 'commit' : 'readout', deck: deck, j: 0 });
}

export function readout(s) {
  const names = (as) => as.map((a) => shortName(a.name)).join('; ');
  const done = s.answers.filter((a) => a.outcome === 'done');
  const not = s.answers.filter((a) => a.outcome === 'not');
  const lines = [];
  lines.push('Done: ' + (done.length ? names(done) : 'nothing from the list') + '.');
  lines.push('Not done: ' + (not.length ? not.map((a) => shortName(a.name) + ' (' + plainReason(a) + ')').join('; ') : 'nothing') + '.');
  lines.push('This week: ' + (s.picked.length ? names(s.picked) : 'to decide') + '.');
  return lines;
}

// Also shown again from the menu on Tuesday morning.
export function readoutPrompt(lines) {
  return { mode: 'Weekly check-in', q: 'For the stand-up: read this out', title: lines.join('\n'), pre: true,
    buttons: [{ id: 'ok', label: 'Got it', cls: 'yes' }], swipe: { left: 'ok', right: 'ok' } };
}

export function weeklyPrompt(s) {
  const mode = 'Weekly check-in';
  if (s.phase === 'review' || s.phase === 'why' || s.phase === 'note') {
    const it = s.items[s.i];
    if (s.phase === 'review') {
      return { mode: mode, q: 'Last week: done?', title: it.name,
        sub: (it.guess ? 'My guess: ' + it.guess : '') + (it.evidence ? ' · ' + it.evidence : ''),
        buttons: [{ id: 'not', label: 'Not done' }, { id: 'done', label: 'Done', cls: 'yes' }],
        swipe: { left: 'not', right: 'done' } };
    }
    if (s.phase === 'why') {
      return { mode: mode, q: 'Not done. Why?', title: it.name,
        buttons: REASONS.map((r) => ({ id: r.id, label: r.label })), swipe: { left: 'd' } };
    }
    return { mode: mode, q: 'Pulled onto what? (optional)', title: it.name, input: true, note: true,
      placeholder: 'e.g. server backup',
      buttons: [{ id: 'skip', label: 'Skip' }, { id: 'save', label: 'Save', cls: 'yes' }],
      swipe: { left: 'skip', right: 'save' } };
  }
  if (s.phase === 'commit') {
    const c = s.deck[s.j];
    const n = s.picked.length;
    return { mode: mode, q: c.carry ? 'Keep it for this week?' : 'Add to this week?', title: c.name,
      sub: (c.carry ? 'Carried over' : 'From the Inbox') + ' · ' + n + (n === 1 ? ' thing' : ' things') + ' picked so far',
      buttons: [{ id: 'no', label: c.carry ? 'Back to Inbox' : 'Not this week' }, { id: 'yes', label: 'This week', cls: 'yes' }]
        .concat(c.carry ? [] : [{ id: 'enough', label: "That's my week", cls: 'quiet' }]),
      swipe: c.carry ? { left: 'no', right: 'yes' } : { left: 'no', right: 'yes', up: 'enough' } };
  }
  if (s.phase === 'readout') return readoutPrompt(readout(s));
  throw new Error('unknown phase ' + s.phase);
}

const with_ = (s, patch) => Object.assign({}, s, patch);
const tag = 'Weekly check-in: ';

// Returns { next: state|null, effects }. note: the typed text on the note card.
// Effects: { type: 'comment', cardId, text }, { type: 'move', cardId, list: 'done'|'week'|'inbox' },
// { type: 'finish', checkinId, text } (answers summary; marks the check-in answered).
export function weeklyAnswer(s, choice, note) {
  const fx = [];
  if (s.phase === 'review' || s.phase === 'why' || s.phase === 'note') {
    const it = s.items[s.i];
    let a = null;
    if (s.phase === 'review') {
      if (choice === 'done') {
        a = { id: it.id, name: it.name, outcome: 'done' };
        fx.push({ type: 'move', cardId: it.id, list: 'done' }, { type: 'comment', cardId: it.id, text: tag + 'done' });
      } else return { next: with_(s, { phase: 'why' }), effects: fx };
    } else if (s.phase === 'why') {
      if (!REASONS.some((r) => r.id === choice)) return { next: s, effects: fx };
      if (choice === 'd') return { next: with_(s, { phase: 'note' }), effects: fx };
      a = { id: it.id, name: it.name, outcome: 'not', reason: choice };
    } else {
      // Capped, so the answers comment stays well inside Trello's URL limit.
      const text = choice === 'save' ? (note || '').trim().slice(0, NOTE_MAX) : '';
      a = { id: it.id, name: it.name, outcome: 'not', reason: 'd' };
      if (text) a.note = text;
    }
    if (a.outcome === 'not') fx.push({ type: 'comment', cardId: it.id, text: tag + 'not done. ' + reasonText(a) });
    const next = with_(s, { answers: s.answers.concat([a]), i: s.i + 1, phase: 'review' });
    return finishIfOver(next.i < next.items.length ? next : toCommit(next), fx);
  }
  if (s.phase === 'commit') {
    const c = s.deck[s.j];
    let picked = s.picked;
    if (choice === 'yes') {
      picked = picked.concat([{ id: c.id, name: c.name }]);
      if (!c.carry || c.away) fx.push({ type: 'move', cardId: c.id, list: 'week' }, { type: 'comment', cardId: c.id, text: tag + 'on for this week' });
    } else if (choice === 'no' && c.carry) {
      fx.push({ type: 'move', cardId: c.id, list: 'inbox' }, { type: 'comment', cardId: c.id, text: tag + 'back to Inbox' });
    }
    const next = with_(s, { picked: picked, j: s.j + 1 });
    const inboxNow = next.j < next.deck.length && !next.deck[next.j].carry;
    const stop = choice === 'enough' || next.j >= next.deck.length || (inboxNow && picked.length >= MAX_WEEK);
    return finishIfOver(stop ? with_(next, { phase: 'readout' }) : next, fx);
  }
  if (s.phase === 'readout') return { next: null, effects: finishIfOver(s, fx).effects };
  throw new Error('unknown phase ' + s.phase);
}

// On reaching the read-out, send the answers once (so they reach Trello even if
// the read-out card is never tapped).
function finishIfOver(s, fx) {
  if (s.phase !== 'readout' || s.finished) return { next: s, effects: fx };
  fx.push({ type: 'finish', checkinId: s.checkinId, text: summary(s), readout: readout(s) });
  return { next: with_(s, { finished: true }), effects: fx };
}

// The answers, for people and for the Tuesday job that writes the stand-up log.
export function summary(s) {
  const data = { answers: s.answers, week: s.picked.map((p) => p.id), readout: readout(s) };
  return 'Answered on the phone.\n\n' + readout(s).join('\n') + '\n\n```json\n' + JSON.stringify(data) + '\n```';
}
