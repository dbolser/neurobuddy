import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DETAILS, jsonBlock, parseCheckin, pendingCheckin, openWeekly, startWeekly, weeklyPrompt, weeklyAnswer, shortName, readout, MAX_WEEK } from '../app/weekly.js';

const desc = (j) => 'My guesses for last week.\n\n```json\n' + JSON.stringify(j) + '\n```';
const checkinCard = { id: 'K', name: 'Check-in for Tue 8 Dec', dueComplete: false,
  desc: desc({ standup: '2026-12-08', cards: [
    { id: 's', guess: 'no sign', evidence: 'no v1.0 tag' },
    { id: 'o', guess: 'partly', evidence: 'OFH branch opened 4 Dec' },
    { id: 'gone', guess: 'done', evidence: 'card since deleted' }] }) };
const search = { id: 's', name: 'Search site v1: decide which milestones mark it done' };
const ofh = { id: 'o', name: 'Our Future Health: check access; plan a run within £10k' };
const nas = { id: 'n', name: 'NAS: swap the faulty disk' };
const inbox = Array.from({ length: 12 }, (_, i) => ({ id: 'i' + i, name: 'Inbox thing ' + i }));
const byId = Object.fromEntries([search, ofh, nas].concat(inbox).map((c) => [c.id, c]));
const types = (fx) => fx.map((e) => e.type + (e.list ? ':' + e.list : '') + ':' + (e.cardId || e.checkinId));

function walk(s, choices) {
  const fx = [];
  for (const c of choices) {
    const r = weeklyAnswer(s, c[0], c[1]);
    fx.push(...r.effects);
    s = r.next;
  }
  return { s, fx };
}

test('parses the json block; answered or broken cards are not pending', () => {
  assert.equal(parseCheckin(checkinCard).cards.length, 3);
  assert.equal(parseCheckin({ id: 'x', desc: 'no block' }), null);
  assert.equal(parseCheckin({ id: 'x', desc: '```json\n{oops\n```' }), null);
  assert.equal(pendingCheckin([Object.assign({}, checkinCard, { dueComplete: true })]), null);
  assert.equal(pendingCheckin([{ id: 'x', desc: '' }, checkinCard]).id, 'K');
});

test('review shows the guess; cards no longer on the board are skipped', () => {
  const s = startWeekly(parseCheckin(checkinCard), byId, [search, ofh, nas], inbox);
  assert.deepEqual(s.items.map((x) => x.id), ['s', 'o']);
  const p = weeklyPrompt(s);
  assert.equal(p.title, search.name);
  assert.match(p.sub, /My guess: no sign · no v1.0 tag/);
});

test('done moves to Done; not done asks why; (d) asks what, and the note is optional', () => {
  let s = startWeekly(parseCheckin(checkinCard), byId, [search, ofh, nas], inbox);
  let r = walk(s, [['done']]);
  assert.deepEqual(types(r.fx), ['move:done:s', 'comment:s']);
  r = walk(r.s, [['not'], ['d'], ['save', '  server backup  ']]);
  assert.deepEqual(types(r.fx), ['comment:o']);
  assert.match(r.fx[0].text, /not done\. \(d\) pulled onto something else: server backup$/);
  assert.equal(r.s.phase, 'plan', 'a clear break before planning');
  assert.equal(weeklyAnswer(r.s, 'go').next.phase, 'commit');
  // Skip the note: just the reason.
  s = startWeekly(parseCheckin(checkinCard), byId, [search, ofh], inbox);
  r = walk(s, [['not'], ['c'], ['not'], ['d'], ['skip', 'typed but skipped']]);
  assert.match(r.fx[0].text, /\(c\) had to wait for something$/);
  assert.match(r.fx[1].text, /\(d\) pulled onto something else$/);
});

test('commit: carry-overs first (incl. cards added since), then Inbox; no "enough" until the Inbox', () => {
  const s = walk(startWeekly(parseCheckin(checkinCard), byId, [search, ofh, nas], inbox), [['done'], ['not'], ['b'], ['go']]).s;
  assert.deepEqual(s.deck.slice(0, 3).map((c) => c.id), ['o', 'n', 'i0']);
  assert.deepEqual(weeklyPrompt(s).buttons.map((b) => b.id), ['no', 'yes']);
  // Keep OFH (put back in This week, open), drop NAS (back to Inbox), add one Inbox card, then "that's my week".
  const r = walk(s, [['yes'], ['no'], ['yes'], ['no'], ['enough']]);
  assert.deepEqual(types(r.fx).filter((t) => !/^comment/.test(t)), ['move:week:o', 'move:inbox:n', 'move:week:i0', 'finish:K']);
  assert.equal(r.s.phase, 'readout');
  const fin = r.fx.filter((e) => e.type === 'finish')[0].text;
  const data = JSON.parse(/```json\n([\s\S]*)\n```/.exec(fin)[1]);
  assert.deepEqual(data.week, ['o', 'i0']);
  assert.deepEqual(data.readout, [
    'Done: Search site v1.',
    'Not done: Our Future Health (unrealistic).',
    'This week: Our Future Health; Inbox thing 0.']);
  assert.equal(weeklyAnswer(r.s, 'ok').next, null);
  assert.deepEqual(weeklyAnswer(r.s, 'ok').effects, [], 'finish is sent once');
});

test('stops dealing Inbox cards at the cap, and when the deck runs out', () => {
  let s = startWeekly(parseCheckin(checkinCard), byId, [search, ofh], inbox);
  s = walk(s, [['not'], ['a'], ['not'], ['a'], ['go'], ['yes'], ['yes']]).s;
  const r = walk(s, Array(MAX_WEEK - 2).fill(['yes']));
  assert.equal(r.s.picked.length, MAX_WEEK);
  assert.equal(r.s.phase, 'readout');
  // Nothing on the list and an empty Inbox: straight to the read-out after the review.
  const one = { id: 'K', desc: desc({ cards: [{ id: 's' }] }) };
  const t = walk(startWeekly(parseCheckin(one), byId, [search], []), [['done']]);
  assert.equal(t.s.phase, 'readout');
  assert.deepEqual(types(t.fx), ['move:done:s', 'comment:s', 'finish:K']);
});

test('short names for the read-out', () => {
  assert.equal(shortName('UKB: find out the redaction list'), 'UKB');
  assert.equal(shortName('Return the faulty disk and fit the new one today'), 'Return the faulty disk and fit…');
  assert.equal(shortName('Assemble the NAS'), 'Assemble the NAS');
});

test('backticks in names, evidence or notes do not hide the json block', () => {
  const tricky = { id: 'K', desc: 'Guess for `x`: see ```code```\n\n```json\n' +
    JSON.stringify({ cards: [{ id: 's', evidence: 'ran ```uv run``` twice' }] }) + '\n```\n' };
  assert.equal(parseCheckin(tricky).cards[0].evidence, 'ran ```uv run``` twice');
  assert.equal(jsonBlock('```json\n{"a":1}\n```\nmore text after'), null, 'only a block that ends the text');
});

test('a reviewed card is not dealt again from the Inbox; kept, it goes back to This week', () => {
  // OFH was moved to the Inbox before the check-in; the search card too.
  const s = startWeekly(parseCheckin(checkinCard), byId, [nas], [ofh, search].concat(inbox));
  assert.ok(!s.inbox.some((c) => c.id === 'o' || c.id === 's'));
  const r = walk(s, [['done'], ['not'], ['c'], ['go'], ['yes']]);
  assert.deepEqual(types(r.fx).filter((t) => /^move/.test(t)), ['move:done:s', 'move:week:o']);
  assert.deepEqual(r.s.deck.map((c) => c.id).slice(0, 3), ['o', 'n', 'i0']);
});

test('the read-out always has three lines', () => {
  const s = walk(startWeekly(parseCheckin(checkinCard), byId, [search, ofh], []), [['done'], ['done']]).s;
  assert.deepEqual(weeklyPrompt(s).title.split('\n'), ['Done: Search site v1; Our Future Health.', 'Not done: nothing.', 'This week: to decide.']);
});

test('nothing to review, carry or pick: answered as soon as it opens', () => {
  const r = openWeekly(parseCheckin({ id: 'K', desc: desc({ cards: [{ id: 'gone' }] }) }), byId, [], []);
  assert.equal(r.next.phase, 'readout');
  assert.deepEqual(types(r.effects), ['finish:K']);
  assert.deepEqual(openWeekly(parseCheckin(checkinCard), byId, [search], inbox).effects, []);
});


test('the Inbox round ends when its cards run out, below the cap', () => {
  const two = inbox.slice(0, 2);
  const s = walk(startWeekly(parseCheckin(checkinCard), byId, [search, ofh], two), [['done'], ['done'], ['go']]).s;
  assert.equal(s.phase, 'commit');
  const r = walk(s, [['yes'], ['no']]);
  assert.equal(r.s.phase, 'readout');
  assert.deepEqual(types(r.fx).slice(-1), ['finish:K']);
  assert.equal(r.fx.slice(-1)[0].standup, '2026-12-08', 'the read-out knows its stand-up day');
});

test('swipe up deals more reasons, four at a time, then round to the first four', () => {
  const fixed = () => 0.5;
  let s = walk(startWeekly(parseCheckin(checkinCard), byId, [search, ofh], [], fixed), [['not']]).s;
  assert.deepEqual(weeklyPrompt(s).buttons.map((b) => b.id), ['a', 'b', 'c', 'd', 'more']);
  const seen = {};
  for (let k = 0; k < 5; k++) {
    s = weeklyAnswer(s, 'more').next;
    const ids = weeklyPrompt(s).buttons.map((b) => b.id).filter((id) => id !== 'more');
    assert.equal(ids.length, 4);
    ids.forEach((id) => { seen[id] = true; });
  }
  assert.equal(Object.keys(seen).length, DETAILS.length, 'every specific reason is dealt once');
  s = weeklyAnswer(s, 'more').next;
  assert.deepEqual(weeklyPrompt(s).buttons.map((b) => b.id), ['a', 'b', 'c', 'd', 'more'], 'back to the first four');
  // A specific reason keeps its kind for the log, and its own words for people.
  s = weeklyAnswer(s, 'more').next;
  const e = DETAILS.filter((d) => d.label === 'Too boring to start')[0];
  const d = DETAILS.filter((x) => x.label === 'Urgent work landed')[0];
  let r = walk(s, [[e.id]]);
  assert.match(r.fx[0].text, /not done\. \(e\) too boring to start$/);
  assert.deepEqual([r.s.answers[0].reason, r.s.answers[0].detail], ['e', 'Too boring to start']);
  assert.equal(r.s.page, 0, 'the next card starts on the first four');
  r = walk(r.s, [['not'], [d.id], ['save', 'ALS data request']]);
  assert.match(r.fx[0].text, /\(d\) urgent work landed: ALS data request$/);
  assert.match(readout(r.s)[1], /Our Future Health \(urgent work landed: ALS data request\)/);
});
