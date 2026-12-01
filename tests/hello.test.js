import test from 'node:test';
import assert from 'node:assert/strict';
import { pickGreeting, KINDS, LINES } from '../app/hello.js';

const at = (h) => new Date(2026, 11, 1, h);

test('never repeats the last animation', () => {
  for (const last of KINDS) {
    for (let i = 0; i < 50; i++) assert.notEqual(pickGreeting(Math.random, at(14), last).kind, last);
  }
});

test('always a known animation and a line', () => {
  for (let i = 0; i < 100; i++) {
    const g = pickGreeting(Math.random, at(15), null);
    assert.ok(KINDS.includes(g.kind));
    assert.ok(LINES.includes(g.text));
  }
});

test('mornings can say good morning, afternoons never do', () => {
  const morning = new Set(), later = new Set();
  for (let i = 0; i < 400; i++) {
    morning.add(pickGreeting(Math.random, at(9), null).text);
    later.add(pickGreeting(Math.random, at(15), null).text);
  }
  assert.ok(morning.has('Good morning!'));
  assert.ok(![...later].some((t) => /morning/i.test(t)));
});
