/* Gym HQ core: data model, Lift Log import, progression, sessions, backup.
   Pure functions (no DOM) so they can be tested in Node. */
(function (root) {
  'use strict';
  const KEY = 'gymhq.v1';
  const VERSION = 1;

  const pad = n => String(n).padStart(2, '0');
  const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const rid = p => p + Math.random().toString(36).slice(2, 10);
  const clone = o => JSON.parse(JSON.stringify(o));
  const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0; };
  const fmtW = w => (Math.round(w * 100) / 100).toString();

  function empty() { return { v: VERSION, exercises: {}, routines: [], sessions: [], active: null, nutrition: emptyNutrition() }; }
  const emptyNutrition = () => ({ days: {}, complete: {}, lastImport: null });

  /* ---------- load conventions ----------
     machine  : weight as shown on the machine / cable stack / total
     per_hand : dumbbell weight in ONE hand
     bw       : bodyweight; logged weight is ADDED load (0 = bodyweight only)
     smith    : Smith machine, bar not yet confirmed (ask the user)
     smith_ex : Smith machine, plates only, bar NOT counted
     smith_in : Smith machine, bar counted in the logged weight */
  const LOADS = {
    machine: 'Machine / total',
    per_hand: 'Dumbbell, per hand',
    bw: 'Bodyweight + added',
    smith: 'Smith (bar not confirmed)',
    smith_ex: 'Smith, plates only (bar not counted)',
    smith_in: 'Smith, bar counted'
  };
  function guessLoad(name) {
    const n = name.toLowerCase();
    if (/smith/.test(n)) return 'smith';
    if (/\bdb\b|dumbbell/.test(n)) return 'per_hand';
    if (/pull ?ups?|chin ?ups?|dips?\b|push ?ups?/.test(n)) return 'bw';
    return 'machine';
  }
  function fmtLoad(ex, w) {
    const load = ex && ex.load || 'machine';
    if (load === 'bw') return w > 0 ? `BW+${fmtW(w)}` : 'BW';
    if (load === 'per_hand') return `${fmtW(w)}/hand`;
    if (load === 'smith_ex') return `${fmtW(w)}+bar`;
    return fmtW(w);
  }
  const fmtSet = (ex, s) => `${fmtLoad(ex, s.w)} × ${s.r}`;
  const unitNote = ex => ({ per_hand: 'kg per hand', bw: 'kg added', smith_ex: 'kg plates, bar excluded', smith_in: 'kg incl. bar', smith: 'kg · bar?' }[ex && ex.load] || 'kg');

  /* ---------- progression (same rule as Lift Log: double progression) ---------- */
  const cfg = e => ({ sets: e.sets || 2, lo: e.lo || 8, hi: e.hi || 12, inc: e.inc || 2.5 });
  function target(ex, last) {
    const c = cfg(ex);
    if (!last || !last.sets.length) return { sets: Array.from({ length: c.sets }, () => ({ w: 0, r: c.lo })), why: `First time: pick a weight for ${c.lo}–${c.hi} good reps.`, first: true };
    const base = last.sets.slice(0, c.sets).map(s => ({ w: s.w, r: s.r }));
    const missing = c.sets - base.length;
    if (missing <= 0 && base.every(s => s.r >= c.hi)) {
      const w = Math.max(...base.map(s => s.w)) + c.inc;
      return { sets: base.map(() => ({ w, r: c.lo })), why: `Hit ${c.hi} on every set last time: +${fmtW(c.inc)} kg, back to ${c.lo} reps.`, up: true };
    }
    for (let k = 0; k < missing; k++) base.push({ w: base[base.length - 1].w, r: c.lo });
    if (missing > 0) return { sets: base, why: `Last time ${last.sets.length} set(s). Aim for all ${c.sets}.` };
    let mi = 0; base.forEach((s, i) => { if (s.r < base[mi].r) mi = i; });
    base[mi].r += 1;
    return { sets: base, why: `Same weight, one more rep on set ${mi + 1}.` };
  }

  /* ---------- Lift Log import ---------- */
  function isLiftLog(j) { return j && (j.format === 'lift-log-export' || (j.raw && j.raw.hist)); }
  function fromLiftLog(j) {
    const plan = (j.raw && j.raw.plan) || j.plan || { groups: [], routines: [] };
    const exercises = {};
    for (const g of plan.groups || []) for (const e of g.ex || []) {
      exercises[e.id] = { id: e.id, name: e.name, group: g.name, load: guessLoad(e.name) };
      for (const k of ['sets', 'lo', 'hi', 'inc', 'note']) if (e[k] != null && e[k] !== '') exercises[e.id][k] = e[k];
    }
    const routines = (plan.routines || []).map(r => ({ id: r.id, name: r.name, ex: r.ex.slice() }));
    // history: prefer the flat list, fall back to raw.hist {exId:[{d,s:[{w,r}],n}]}
    const rows = [];
    if (Array.isArray(j.history)) for (const h of j.history) rows.push({ date: h.date, exId: h.exerciseId, sets: h.sets.map(s => ({ w: +s.weightKg || 0, r: +s.reps || 0 })), note: h.note || '' });
    else if (j.raw && j.raw.hist) for (const [id, list] of Object.entries(j.raw.hist)) for (const x of list) rows.push({ date: x.d, exId: id, sets: x.s.map(s => ({ w: +s.w || 0, r: +s.r || 0 })), note: x.n || '' });
    const byDate = {};
    for (const r of rows) (byDate[r.date] = byDate[r.date] || []).push(r);
    const sessions = Object.keys(byDate).sort().map(date => {
      const items = byDate[date].map(r => ({ exId: r.exId, sets: r.sets, ...(r.note ? { note: r.note } : {}) }));
      const rt = classify(routines, items.map(i => i.exId));
      return { id: 'll-' + date, date, routineId: rt ? rt.id : null, routine: rt ? rt.name : 'Mixed', source: 'lift-log', items };
    });
    return { exercises, routines, sessions };
  }
  // Session belongs to the routine holding most of its exercises (>=60%), else "Mixed".
  function classify(routines, exIds) {
    let best = null, n = 0, tie = false;
    for (const r of routines) {
      const c = exIds.filter(id => r.ex.includes(id)).length;
      if (c > n) { best = r; n = c; tie = false; } else if (c === n && c > 0) tie = true;
    }
    return best && !tie && n / exIds.length >= 0.6 ? best : null;
  }
  // Merge a Lift Log export into existing data. Never overwrites: skips dates already logged.
  function mergeLiftLog(S, j) {
    const imp = fromLiftLog(j);
    for (const [id, e] of Object.entries(imp.exercises)) if (!S.exercises[id]) S.exercises[id] = e;
    for (const r of imp.routines) if (!S.routines.some(x => x.id === r.id)) S.routines.push(r);
    const have = new Set(S.sessions.map(s => s.date));
    let added = 0, skipped = 0;
    for (const s of imp.sessions) { if (have.has(s.date)) { skipped++; continue; } S.sessions.push(s); added++; }
    sortSessions(S);
    return { added, skipped };
  }
  const sortSessions = S => S.sessions.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.finishedAt || '') < (b.finishedAt || '') ? -1 : 1);

  /* ---------- queries ---------- */
  function lastFor(S, exId) { // most recent completed session with this exercise
    for (let i = S.sessions.length - 1; i >= 0; i--) {
      const s = S.sessions[i], it = s.items.find(x => x.exId === exId && x.sets.length);
      if (it) return { date: s.date, routine: s.routine, sets: it.sets, note: it.note || '' };
    }
    return null;
  }
  function historyFor(S, exId) {
    const out = [];
    for (const s of S.sessions) for (const it of s.items) if (it.exId === exId && it.sets.length) out.push({ date: s.date, sessionId: s.id, routine: s.routine, sets: it.sets, note: it.note || '' });
    return out.reverse();
  }
  function lastDoneRoutine(S, rid) { for (let i = S.sessions.length - 1; i >= 0; i--) if (S.sessions[i].routineId === rid) return S.sessions[i].date; return null; }
  // Next = routine not trained for the longest (never trained first); ties keep routine order.
  function nextRoutine(S) {
    let pick = null, pd = null;
    for (const r of S.routines) {
      const d = lastDoneRoutine(S, r.id);
      if (!pick || (d || '') < (pd || '')) { pick = r; pd = d; }
    }
    return pick;
  }
  const e1 = (w, r) => w > 0 ? w * (1 + (r > 1 ? r / 30 : 0)) : r;
  const bestSet = sets => sets.reduce((b, s) => { const v = e1(s.w, s.r); return v > b.v ? { v, w: s.w, r: s.r } : b; }, { v: -1, w: 0, r: 0 });

  /* ---------- active workout ---------- */
  function newItem(S, exId) {
    const ex = S.exercises[exId], t = target(ex || {}, lastFor(S, exId));
    return { exId, sets: t.sets.map(s => ({ w: s.w, r: s.r, done: false })), note: '' };
  }
  function start(S, routineId, now = new Date()) {
    const r = S.routines.find(x => x.id === routineId);
    if (!r) throw new Error('Unknown routine');
    const items = r.ex.filter(id => S.exercises[id]).map(id => newItem(S, id));
    S.active = { id: rid('s'), date: today(now), routineId: r.id, routine: r.name, startedAt: now.toISOString(), items, open: items[0] ? items[0].exId : null };
    return S.active;
  }
  function item(S, exId) { const a = S.active; return a && a.items.find(i => i.exId === exId); }
  function addExercise(S, exId) { const a = S.active; if (!a || item(S, exId) || !S.exercises[exId]) return; a.items.push(newItem(S, exId)); a.open = exId; }
  function setValue(S, exId, i, field, value) { const it = item(S, exId); if (!it || !it.sets[i]) return; it.sets[i][field] = field === 'r' ? Math.round(num(value)) : num(value); }
  function bump(S, exId, i, field, dir) {
    const it = item(S, exId); if (!it || !it.sets[i]) return;
    const step = field === 'r' ? 1 : cfg(S.exercises[exId] || {}).inc;
    it.sets[i][field] = Math.max(0, Math.round((it.sets[i][field] + dir * step) * 100) / 100);
  }
  function toggleDone(S, exId, i) {
    const it = item(S, exId); if (!it || !it.sets[i]) return;
    it.sets[i].done = !it.sets[i].done;
    if (it.sets[i].done && it.sets.every(s => s.done)) { // move on to the next unfinished exercise
      const nx = S.active.items.find(x => !x.sets.some(s => s.done));
      if (nx) S.active.open = nx.exId;
    }
  }
  function repeatSet(S, exId) { // add a set identical to the last logged (or last) set and mark it done
    const it = item(S, exId); if (!it) return;
    const src = [...it.sets].reverse().find(s => s.done) || it.sets[it.sets.length - 1] || { w: 0, r: 8 };
    const idx = it.sets.findIndex(s => !s.done);
    if (idx >= 0) { it.sets[idx] = { w: src.w, r: src.r, done: true }; }
    else it.sets.push({ w: src.w, r: src.r, done: true });
  }
  function addSet(S, exId) { const it = item(S, exId); if (!it) return; const l = it.sets[it.sets.length - 1] || { w: 0, r: 8 }; it.sets.push({ w: l.w, r: l.r, done: false }); }
  function removeSet(S, exId, i) { const it = item(S, exId); if (it) it.sets.splice(i, 1); }
  function removeExercise(S, exId) { const a = S.active; if (a) a.items = a.items.filter(i => i.exId !== exId); }
  function doneCount(a) { let sets = 0, ex = 0; for (const it of a.items) { const n = it.sets.filter(s => s.done).length; sets += n; if (n) ex++; } return { sets, ex }; }
  // Finish: keep only ticked sets; exercises with none are dropped. Returns the saved session.
  function finish(S, now = new Date()) {
    const a = S.active; if (!a) return null;
    const items = a.items.map(it => ({ exId: it.exId, sets: it.sets.filter(s => s.done && s.r > 0).map(s => ({ w: s.w, r: s.r })), ...(it.note && it.note.trim() ? { note: it.note.trim() } : {}) })).filter(it => it.sets.length);
    const s = { id: a.id, date: a.date, routineId: a.routineId, routine: a.routine, source: 'gym-hq', startedAt: a.startedAt, finishedAt: now.toISOString(), items };
    if (items.length) { S.sessions.push(s); sortSessions(S); }
    S.active = null;
    return items.length ? s : null;
  }
  function discard(S) { S.active = null; }
  function deleteSession(S, id) { S.sessions = S.sessions.filter(s => s.id !== id); }


  /* ---------- nutrition (milestone 2) ----------
     Input: text from the iPhone Shortcut, one Health sample per line:
       gymhq-nutrition v1;days=8;exported=2026-12-03 21:15        (header, optional)
       Dietary Energy;2026-12-03 08:15;450;kcal;Cal AI              (type;start;value;unit;source)
     Stored: S.nutrition.days[date][source] = {kcal, protein, carbs, fat, n}; null = unknown (never 0 by default).
     Marks: S.nutrition.complete[date] = true, kept apart from imported totals so re-imports never touch them. */
  const MACROS = ['kcal', 'protein', 'carbs', 'fat'];
  function nutType(t) {
    t = String(t).toLowerCase().trim();
    if (/energy|calor/.test(t)) return 'kcal';
    if (/protein/.test(t)) return 'protein';
    if (/carb/.test(t)) return 'carbs';
    if (/fat/.test(t) && !/sat|mono|poly|trans/.test(t)) return 'fat';
    return null;
  }
  // Locale-tolerant: "1,234.5", "1.234,5", "1 234", "12,5", "450"
  function parseNum(v) {
    let t = String(v).replace(/[\s\u00a0\u202f']/g, '').replace(/[^\d.,-]/g, '');
    if (!t) return NaN;
    const c = t.lastIndexOf(','), d = t.lastIndexOf('.');
    if (c >= 0 && d >= 0) t = c > d ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
    else if (c >= 0) t = /^-?\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
    return parseFloat(t);
  }
  function localDay(str) {
    str = String(str).trim();
    if (/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/.test(str)) { const d = new Date(str); if (!isNaN(d)) return today(d); }
    const m = str.match(/(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
  }
  const addDays = (ymd, n) => { const [y, m, d] = ymd.split('-').map(Number); return today(new Date(y, m - 1, d + n, 12)); };
  function parseNutrition(text, now = new Date()) {
    const lines = String(text).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    let head = null; const samples = []; let skipped = 0;
    for (const l of lines) {
      if (/^gymhq-nutrition/i.test(l)) { head = {}; for (const kv of l.split(';').slice(1)) { const i = kv.indexOf('='); if (i > 0) head[kv.slice(0, i).trim()] = kv.slice(i + 1).trim(); } continue; }
      const f = l.split(';').map(x => x.trim());
      const type = f.length >= 3 && nutType(f[0]), date = type && localDay(f[1]); let val = type ? parseNum(f[2]) : NaN;
      if (!type || !date || !isFinite(val) || val < 0) { skipped++; continue; }
      const unit = (f[3] || '').toLowerCase();
      if (type === 'kcal' && /^kj|kilojoule/.test(unit)) val = val / 4.184;
      samples.push({ type, date, val, source: f[4] || (head && head.source) || 'Apple Health' });
    }
    if (!head && !samples.length) return null; // not a nutrition file
    // Period: the full days the Shortcut covered. "days=N" looked back N (rolling) days, so keep N-1 whole days ending on the export day.
    let from, to;
    if (head) {
      to = localDay(head.exported || '') || today(now);
      const n = Math.max(1, Math.round(parseNum(head.days || '8')) - 1);
      from = addDays(to, -(n - 1));
    } else if (samples.length) { const ds = samples.map(s => s.date).sort(); from = ds[0]; to = ds[ds.length - 1]; }
    else return null;
    const byDate = {}, sources = new Set(head && head.source ? [head.source] : []); let outside = 0;
    for (const s of samples) {
      if (s.date < from || s.date > to) { outside++; continue; }
      sources.add(s.source);
      const day = byDate[s.date] = byDate[s.date] || {};
      const t = day[s.source] = day[s.source] || { kcal: null, protein: null, carbs: null, fat: null, n: 0 };
      t[s.type] = Math.round(((t[s.type] || 0) + s.val) * 10) / 10; t.n++;
    }
    for (const day of Object.values(byDate)) for (const t of Object.values(day)) if (t.kcal != null) t.kcal = Math.round(t.kcal);
    const dates = []; for (let d = from; d <= to; d = addDays(d, 1)) dates.push(d);
    return { from, to, dates, byDate, sources: [...sources], count: samples.length - outside, skipped, outside, hasHeader: !!head };
  }
  function nut(S) { if (!S.nutrition || typeof S.nutrition !== 'object') S.nutrition = emptyNutrition(); for (const k of ['days', 'complete']) if (!S.nutrition[k]) S.nutrition[k] = {}; return S.nutrition; }
  // Sum across sources; a value is known only if every source that day knows it.
  function sumTotals(day) {
    const list = Object.values(day || {}); if (!list.length) return null;
    const o = {}; for (const k of MACROS) o[k] = list.every(t => t[k] != null) ? Math.round(list.reduce((a, t) => a + t[k], 0) * 10) / 10 : null;
    return o;
  }
  const dayTotal = (S, date) => sumTotals(nut(S).days[date]);
  function previewNutrition(S, p) {
    const N = nut(S);
    return p.dates.map(date => {
      const cur = {}; for (const src of p.sources) if (N.days[date] && N.days[date][src]) cur[src] = N.days[date][src];
      const prev = sumTotals(cur), next = sumTotals(p.byDate[date]);
      const status = !prev && !next ? 'none' : !prev ? 'new' : !next ? 'cleared' : JSON.stringify(MACROS.map(k => prev[k])) === JSON.stringify(MACROS.map(k => next[k])) ? 'same' : 'updated';
      return { date, prev, next, status, complete: !!N.complete[date] };
    });
  }
  // Replace this import's sources for every date in its period. Workouts and "complete" marks are untouched.
  function applyNutrition(S, p, now = new Date()) {
    const N = nut(S);
    for (const date of p.dates) {
      const day = N.days[date] || {};
      for (const src of p.sources) delete day[src];
      Object.assign(day, p.byDate[date] || {});
      if (Object.keys(day).length) N.days[date] = day; else delete N.days[date];
    }
    N.lastImport = { at: now.toISOString(), from: p.from, to: p.to, sources: p.sources, count: p.count };
  }
  function toggleComplete(S, date) { const c = nut(S).complete; if (c[date]) delete c[date]; else c[date] = true; return !!c[date]; }
  // Average over days marked complete that have the value; unlogged/incomplete days are excluded, never counted as 0.
  function nutritionAverage(S, to, days = 7) {
    const res = { days, complete: 0 };
    for (const k of MACROS) { let sum = 0, n = 0; for (let i = 0; i < days; i++) { const d = addDays(to, -i); if (!nut(S).complete[d]) continue; const t = dayTotal(S, d); if (t && t[k] != null) { sum += t[k]; n++; } } res[k] = n ? Math.round(sum / n) : null; res[k + 'N'] = n; }
    for (let i = 0; i < days; i++) if (nut(S).complete[addDays(to, -i)]) res.complete++;
    return res;
  }

  /* ---------- backup / restore ---------- */
  function backup(S, now = new Date()) { return { app: 'Gym HQ', format: 'gym-hq-backup', version: VERSION, exportedAt: now.toISOString(), units: 'kg', data: clone(S) }; }
  function validate(d) {
    if (!d || typeof d !== 'object' || typeof d.exercises !== 'object' || !Array.isArray(d.routines) || !Array.isArray(d.sessions)) throw new Error('Not a Gym HQ backup');
    for (const s of d.sessions) if (!s.date || !Array.isArray(s.items)) throw new Error('Backup has a broken session');
    nut(d); // older backups have no nutrition: start empty
    return d;
  }
  // Returns {kind, data}; 'backup' replaces everything, 'liftlog' merges workouts, 'nutrition' replaces food totals for its dates.
  function parseImport(text, now = new Date()) {
    let j; try { j = JSON.parse(text); } catch (e) {
      const p = parseNutrition(text, now); if (p) return { kind: 'nutrition', data: p };
      throw new Error('Not a Gym HQ backup, Lift Log export or Gym HQ food data');
    }
    if (j && j.format === 'gym-hq-backup') return { kind: 'backup', data: validate(Object.assign(empty(), j.data)) };
    if (isLiftLog(j)) return { kind: 'liftlog', data: j };
    throw new Error('Unrecognised file. Use a Gym HQ backup or a Lift Log export.');
  }

  /* ---------- storage ---------- */
  function load(ls) {
    try { const raw = ls.getItem(KEY); if (raw) { const S = Object.assign(empty(), JSON.parse(raw)); nut(S); return S; } } catch (e) { }
    return empty();
  }
  function save(ls, S) { S.savedAt = new Date().toISOString(); ls.setItem(KEY, JSON.stringify(S)); }

  const api = { KEY, LOADS, today, rid, clone, num, fmtW, empty, guessLoad, fmtLoad, fmtSet, unitNote, cfg, target, isLiftLog, fromLiftLog, classify, mergeLiftLog,
    lastFor, historyFor, lastDoneRoutine, nextRoutine, e1, bestSet, start, item, addExercise, setValue, bump, toggleDone, repeatSet, addSet, removeSet, removeExercise,
    doneCount, finish, discard, deleteSession, backup, validate, parseImport, load, save,
    parseNum, localDay, addDays, parseNutrition, dayTotal, previewNutrition, applyNutrition, toggleComplete, nutritionAverage };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GymCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
