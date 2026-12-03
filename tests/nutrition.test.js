// Synthetic food data only (tests/fixtures). Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../core.js');

const fx = n => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8');
const NOW = new Date('2026-12-10T21:05:00');
const withWorkout = () => {
  const S = C.empty();
  S.exercises.e1 = { id: 'e1', name: 'Test curl', group: 'Arms', load: 'machine' };
  S.routines.push({ id: 'r1', name: 'Pull', ex: ['e1'] });
  S.sessions.push({ id: 's1', date: '2026-12-05', routineId: 'r1', routine: 'Pull', source: 'gym-hq', items: [{ exId: 'e1', sets: [{ w: 20, r: 10 }] }] });
  return S;
};
const imp = (S, file) => { const p = C.parseImport(fx(file), NOW); assert.strictEqual(p.kind, 'nutrition'); const prev = C.previewNutrition(S, p.data); C.applyNutrition(S, p.data, NOW); return prev; };

test('first import: per local day, kJ converted, missing macros and missing days stay unknown', () => {
  const S = withWorkout();
  const prev = imp(S, 'food-first.txt');
  assert.deepStrictEqual(prev.map(r => r.date), ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']);
  assert.strictEqual(C.dayTotal(S, '2026-12-03'), null, '3 Dec is a partial day outside the period');
  assert.deepStrictEqual(C.dayTotal(S, '2026-12-04'), { kcal: 1000, protein: 70, carbs: 50, fat: 20 });
  assert.deepStrictEqual(C.dayTotal(S, '2026-12-05'), { kcal: 1850, protein: 12.5, carbs: null, fat: null });
  assert.strictEqual(C.dayTotal(S, '2026-12-06'), null, 'unlogged day is unknown, not zero');
  assert.deepStrictEqual(C.dayTotal(S, '2026-12-07'), { kcal: 2000, protein: null, carbs: null, fat: null });
  assert.strictEqual(prev.find(r => r.date === '2026-12-06').status, 'none');
  assert.ok(prev.filter(r => r.next).every(r => r.status === 'new'));
});

test('repeat import replaces (no doubling) and keeps workouts and complete marks', () => {
  const S = withWorkout();
  imp(S, 'food-first.txt');
  C.toggleComplete(S, '2026-12-05');
  const sessions = JSON.stringify(S.sessions);
  const prev = imp(S, 'food-first.txt');
  assert.ok(prev.every(r => r.status === 'same' || r.status === 'none'));
  assert.strictEqual(C.dayTotal(S, '2026-12-05').kcal, 1850);
  assert.strictEqual(S.nutrition.complete['2026-12-05'], true);
  assert.strictEqual(JSON.stringify(S.sessions), sessions);
});

test('corrected export: edited total updates, deleted day clears, other dates untouched', () => {
  const S = withWorkout();
  imp(S, 'food-first.txt');
  C.toggleComplete(S, '2026-12-09');
  const prev = imp(S, 'food-corrected.txt');
  const st = Object.fromEntries(prev.map(r => [r.date, r.status]));
  assert.strictEqual(st['2026-12-05'], 'updated');
  assert.strictEqual(st['2026-12-09'], 'cleared');
  assert.strictEqual(st['2026-12-10'], 'updated');
  assert.strictEqual(C.dayTotal(S, '2026-12-05').kcal, 1650);
  assert.strictEqual(C.dayTotal(S, '2026-12-09'), null);
  assert.strictEqual(C.dayTotal(S, '2026-12-10').kcal, 1350);
  assert.strictEqual(S.nutrition.complete['2026-12-09'], true, 'mark kept even though the totals were cleared');
  // a separate source's totals for the same date are not replaced by a Cal AI import
  S.nutrition.days['2026-12-07']['Other App'] = { kcal: 100, protein: null, carbs: null, fat: null, n: 1 };
  imp(S, 'food-corrected.txt');
  assert.strictEqual(C.dayTotal(S, '2026-12-07').kcal, 2100);
});

test('average uses only complete days with data; unlogged complete day is not zero', () => {
  const S = withWorkout();
  imp(S, 'food-first.txt');
  for (const d of ['2026-12-04', '2026-12-05', '2026-12-06']) C.toggleComplete(S, d);
  const a = C.nutritionAverage(S, '2026-12-10');
  assert.strictEqual(a.complete, 3);
  assert.strictEqual(a.kcalN, 2);
  assert.strictEqual(a.kcal, Math.round((1000 + 1850) / 2));
  assert.strictEqual(a.proteinN, 2);
  assert.strictEqual(C.nutritionAverage(C.empty(), '2026-12-10').kcal, null);
});

test('backup includes nutrition; old backups restore with empty nutrition', () => {
  const S = withWorkout(); imp(S, 'food-first.txt'); C.toggleComplete(S, '2026-12-04');
  const r = C.parseImport(JSON.stringify(C.backup(S)));
  assert.deepStrictEqual(r.data.nutrition, S.nutrition);
  const old = C.backup(withWorkout()); delete old.data.nutrition;
  assert.deepStrictEqual(C.parseImport(JSON.stringify(old)).data.nutrition, { days: {}, complete: {}, lastImport: null });
  assert.throws(() => C.parseImport('hello world'));
});

test('number and date parsing', () => {
  assert.deepStrictEqual(['1,250', '1.234,5', '1 234', '12,5', '450', '1,234.5'].map(C.parseNum), [1250, 1234.5, 1234, 12.5, 450, 1234.5]);
  assert.strictEqual(C.localDay('2026-12-04 23:59'), '2026-12-04');
});
