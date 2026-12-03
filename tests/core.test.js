// Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../core.js');

const REF = path.join(__dirname, '..', 'reference', 'lift-log-export-2026-12-03.json');
const exportJson = JSON.parse(fs.readFileSync(REF, 'utf8'));
const memStore = () => { const m = {}; return { getItem: k => k in m ? m[k] : null, setItem: (k, v) => { m[k] = String(v); }, m }; };
const fresh = () => { const S = C.empty(); C.mergeLiftLog(S, exportJson); return S; };

test('Lift Log import keeps every entry exactly and invents nothing', () => {
  const S = fresh();
  const entries = S.sessions.flatMap(s => s.items.map(i => ({ date: s.date, exId: i.exId, sets: i.sets })));
  assert.strictEqual(entries.length, exportJson.history.length);
  for (const h of exportJson.history) {
    const m = entries.find(e => e.date === h.date && e.exId === h.exerciseId);
    assert.deepStrictEqual(m.sets, h.sets.map(s => ({ w: s.weightKg, r: s.reps })));
  }
  assert.strictEqual(S.sessions.length, 32);
  assert.deepStrictEqual(S.routines.map(r => r.name), ['Push', 'Pull', 'Legs']);
  assert.strictEqual(S.sessions.find(s => s.date === '2026-10-12').routine, 'Mixed');
  assert.strictEqual(S.sessions.find(s => s.date === '2026-11-30').routine, 'Push');
  // re-import merges nothing new
  assert.deepStrictEqual(C.mergeLiftLog(S, exportJson), { added: 0, skipped: 32 });
});

test('load conventions: Smith unconfirmed, DB per hand, pull ups bodyweight', () => {
  const S = fresh();
  assert.strictEqual(S.exercises.ewkofjree.load, 'smith');
  assert.strictEqual(S.exercises.ecj99g03c.load, 'per_hand');
  assert.strictEqual(S.exercises.e7r3qetgx.load, 'bw');
  assert.strictEqual(C.fmtSet(S.exercises.ecj99g03c, { w: 32.5, r: 7 }), '32.5/hand × 7');
  assert.strictEqual(C.fmtSet(S.exercises.e7r3qetgx, { w: 0, r: 12 }), 'BW × 12');
  S.exercises.ewkofjree.load = 'smith_ex';
  assert.strictEqual(C.fmtSet(S.exercises.ewkofjree, { w: 30, r: 8 }), '30+bar × 8');
});

test('Today suggests the routine trained least recently (Legs after Pull 28 Nov, Push 30 Nov)', () => {
  assert.strictEqual(C.nextRoutine(fresh()).name, 'Legs');
});

test('save → reload mid-workout → edit → finish → previous sets shown next time', () => {
  const ls = memStore();
  let S = fresh();
  const legs = S.routines.find(r => r.name === 'Legs');
  const curlId = 'e7lkidxgf';
  const before = C.lastFor(S, curlId);
  C.start(S, legs.id, new Date('2026-12-04T09:00:00'));
  // prefilled from last time via double progression
  assert.deepStrictEqual(C.item(S, curlId).sets.map(s => [s.w, s.r]), C.target(S.exercises[curlId], before).sets.map(s => [s.w, s.r]));
  C.setValue(S, curlId, 0, 'w', '52,5'); C.setValue(S, curlId, 0, 'r', '10'); C.toggleDone(S, curlId, 0);
  C.save(ls, S);

  // phone locked / page refreshed: reload from storage
  S = C.load(ls);
  assert.ok(S.active, 'workout resumes');
  assert.deepStrictEqual(C.item(S, curlId).sets[0], { w: 52.5, r: 10, done: true });

  // correct a mistake, repeat set, bump weight on another exercise
  C.setValue(S, curlId, 0, 'r', '9');
  C.repeatSet(S, curlId); // fills set 2 with 52.5 × 9
  C.bump(S, 'eiakhulns', 0, 'w', 1); C.toggleDone(S, 'eiakhulns', 0);
  C.toggleDone(S, 'eiakhulns', 0); C.toggleDone(S, 'eiakhulns', 0); // undo + redo
  C.save(ls, S); S = C.load(ls);

  const n = S.sessions.length;
  const saved = C.finish(S, new Date('2026-12-04T10:00:00')); C.save(ls, S); S = C.load(ls);
  assert.strictEqual(S.active, null);
  assert.strictEqual(S.sessions.length, n + 1);
  assert.strictEqual(saved.routine, 'Legs');
  assert.strictEqual(saved.items.length, 2, 'only exercises with ticked sets are kept');
  assert.deepStrictEqual(saved.items[0].sets, [{ w: 52.5, r: 9 }, { w: 52.5, r: 9 }]);

  // next time: previous sets come from this session, and Legs is no longer next
  assert.deepStrictEqual(C.lastFor(S, curlId), { date: '2026-12-04', routine: 'Legs', sets: [{ w: 52.5, r: 9 }, { w: 52.5, r: 9 }], note: '' });
  assert.notStrictEqual(C.nextRoutine(S).name, 'Legs');
  C.start(S, legs.id, new Date('2026-12-08T09:00:00'));
  assert.deepStrictEqual(C.item(S, curlId).sets.map(s => [s.w, s.r, s.done]), [[52.5, 10, false], [52.5, 9, false]]);
});

test('backup → restore round trip, and bad files are rejected', () => {
  const S = fresh(); C.start(S, S.routines[0].id);
  const p = C.parseImport(JSON.stringify(C.backup(S)));
  assert.strictEqual(p.kind, 'backup');
  assert.deepStrictEqual(p.data.sessions, S.sessions);
  assert.deepStrictEqual(p.data.active, S.active);
  assert.strictEqual(C.parseImport(fs.readFileSync(REF, 'utf8')).kind, 'liftlog');
  assert.throws(() => C.parseImport('{"hello":1}'));
  assert.throws(() => C.parseImport('not json'));
});
