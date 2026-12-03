/* Gym HQ UI. All state lives in S and is written to localStorage after every change (save()). */
'use strict';
const C = window.GymCore;
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = d => { const [y, m, dd] = d.split('-').map(Number); return `${dd} ${MON[m - 1]}${y !== new Date().getFullYear() ? ' ' + y : ''}`; };
const ago = d => { const n = Math.round((new Date(C.today() + 'T12:00') - new Date(d + 'T12:00')) / 864e5); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? n + ' days ago' : fmtDate(d); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const exName = id => (S.exercises[id] || { name: 'Unknown exercise' }).name;

let S = C.load(localStorage);
let tab = localStorage.getItem('gymhq.tab') || 'today';
let pview = 'sessions', openSession = null, sheetEx = null;

function save() {
  try { C.save(localStorage, S); }
  catch (e) { toast('Could not save! Storage full or blocked. Export a backup now.', 6000); }
}
function toast(msg, ms = 2400) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, ms); }
function ask(msg, okLabel = 'OK', danger = false) {
  return new Promise(res => {
    const d = document.createElement('dialog');
    d.innerHTML = `<p>${msg}</p><div class="row"><button class="btn ghost grow" value="no">Cancel</button><button class="btn grow ${danger ? 'danger' : 'primary'}" value="yes">${esc(okLabel)}</button></div>`;
    d.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { d.close(); d.remove(); res(b.value === 'yes'); } });
    document.body.appendChild(d); d.showModal();
  });
}

/* ---------------- render ---------------- */
function render() {
  if (tab === 'train' && !S.active) tab = 'today';
  localStorage.setItem('gymhq.tab', tab);
  document.querySelectorAll('.tabs button').forEach(b => {
    b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false');
    if (b.dataset.tab === 'train') b.innerHTML = 'Train' + (S.active ? '<span class="dot"></span>' : '');
  });
  $('#view').innerHTML = tab === 'today' ? viewToday() : tab === 'train' ? viewTrain() : viewProgress();
  if (sheetEx) renderSheet();
}

function routineBtn(r, on) {
  const d = C.lastDoneRoutine(S, r.id);
  return `<button class="btn${on ? ' on' : ''}" data-act="start" data-id="${r.id}">${esc(r.name)}<small>${d ? ago(d) : 'not yet'}</small></button>`;
}
function viewToday() {
  let h = `<h1>Today</h1>`;
  if (S.active) {
    const a = S.active, n = C.doneCount(a);
    h += `<div class="card"><p class="sub">Workout in progress · started ${a.date === C.today() ? new Date(a.startedAt).toTimeString().slice(0, 5) : fmtDate(a.date)}</p>
      <h2 style="font-size:30px;margin:4px 0">${esc(a.routine)}</h2><p class="sub">${n.sets} sets logged · ${n.ex} of ${a.items.length} exercises</p>
      <button class="btn primary big" data-act="tab" data-tab="train" style="margin-top:12px">Resume workout</button></div>`;
    return h + foodCard() + lastSessionCard();
  }
  if (!S.routines.length) {
    return h + `<div class="card"><h2>Bring in your Lift Log history</h2><p class="sub">Import the .json export from Lift Log (Edit tab → Export). Your past sessions, exercises and Push/Pull/Legs routines come across unchanged.</p>
      <button class="btn primary big" data-act="import" style="margin-top:12px">Import Lift Log export</button>
      <div id="reflink"></div><p class="sub" style="margin-top:12px">Or restore a Gym HQ backup with the same button.</p></div>`;
  }
  const nx = C.nextRoutine(S);
  const ld = C.lastDoneRoutine(S, nx.id);
  h += `<div class="card"><p class="sub">Next up</p><h2 style="font-size:34px;margin:2px 0">${esc(nx.name)}</h2>
    <p class="sub">${plural(nx.ex.length, 'exercise')} · last ${nx.name} ${ld ? ago(ld) : 'never'}</p>
    <button class="btn primary big" data-act="start" data-id="${nx.id}" style="margin-top:12px">Start ${esc(nx.name)}</button></div>
    <h3>Plans changed? Pick another</h3><div class="pick">${S.routines.map(r => routineBtn(r, r.id === nx.id)).join('')}</div>`;
  return h + foodCard() + lastSessionCard();
}
function lastSessionCard() {
  const s = S.sessions[S.sessions.length - 1]; if (!s) return '';
  return `<h3>Last session</h3><button class="li" data-act="gosession" data-id="${s.id}"><span class="t"><b>${esc(s.routine)}</b> · ${fmtDate(s.date)}<br><span class="sub">${plural(s.items.length, 'exercise')} · ${plural(s.items.reduce((a, i) => a + i.sets.length, 0), 'set')}</span></span><span class="chev">›</span></button>`;
}


/* ---------------- food (milestone 2) ---------------- */
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmtN = n => Math.round(n).toLocaleString('en');
const dayLabel = d => { const [y, m, dd] = d.split('-').map(Number); return `${WD[new Date(y, m - 1, dd).getDay()]} ${dd}`; };
const agoTime = iso => { const m = Math.round((Date.now() - new Date(iso)) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : fmtDate(C.today(new Date(iso))) + ' ' + new Date(iso).toTimeString().slice(0, 5); };
let pendingFood = null;
function foodCard() {
  const N = S.nutrition, d = C.today(), t = C.dayTotal(S, d), done = !!N.complete[d], li = N.lastImport;
  const main = t && t.kcal != null ? `<span class="foodn num">${fmtN(t.kcal)}</span> kcal` : `<span class="muted">No food logged yet today</span>`;
  const prot = t && t.protein != null ? `<div class="sub" style="margin-top:2px"><b class="num" style="color:var(--ink);font-size:20px">${fmtN(t.protein)} g</b> protein</div>` : (t && t.kcal != null ? `<div class="sub">Protein not in Apple Health data</div>` : '');
  return `<h3>Food today</h3><div class="card"><div>${main}</div>${prot}
    <p class="sub" style="margin-top:6px">${li ? 'Last imported ' + agoTime(li.at) : 'Not imported yet. Run the “Gym HQ Food” Shortcut, then tap Paste.'}</p>
    <div class="row" style="margin-top:10px"><button class="btn grow" data-act="paste">Paste from Shortcut</button><button class="btn${done ? ' primary' : ' ghost'}" data-act="fdone" data-d="${d}" aria-pressed="${done}">${done ? '✓ Complete' : 'Mark complete'}</button></div></div>`;
}
function foodWeek() {
  const to = C.today(), N = S.nutrition, rows = [];
  for (let i = 6; i >= 0; i--) {
    const d = C.addDays(to, -i), t = C.dayTotal(S, d), done = !!N.complete[d];
    const wk = S.sessions.filter(s => s.date === d).map(s => s.routine).join(', ');
    rows.push(`<div class="fd"><span>${dayLabel(d)}</span><span class="num">${t && t.kcal != null ? fmtN(t.kcal) : '<small class="muted">not logged</small>'}</span><span class="num muted">${t && t.protein != null ? fmtN(t.protein) + 'g' : ''}</span><span class="fdw">${wk ? `<span class="chip">${esc(wk)}</span>` : ''}</span><button class="ck${done ? ' on' : ''}" data-act="fdone" data-d="${d}" aria-pressed="${done}" aria-label="${done ? 'Unmark' : 'Mark'} ${d} complete">✓</button></div>`);
  }
  const a = C.nutritionAverage(S, to);
  const avg = a.kcal != null ? `Avg <b class="num">${fmtN(a.kcal)}</b> kcal from ${a.complete > a.kcalN ? `${a.kcalN} of ${plural(a.complete, 'complete day')} (the others have no data)` : plural(a.kcalN, 'complete day')}${a.protein != null ? ` · <b class="num">${fmtN(a.protein)}</b> g protein (${a.proteinN} ${a.proteinN === 1 ? 'day' : 'days'})` : ''}` : 'Tick ✓ on days you logged fully to see an average.';
  return `<div class="card food7"><div class="row" style="justify-content:space-between"><b>Food · 7 days</b><span class="sub">kcal · protein · ✓ = complete</span></div>${rows.join('')}<p class="sub" style="margin:8px 0 0">${avg}</p></div>`;
}
async function pasteFood() {
  let text = '';
  try { text = await navigator.clipboard.readText(); } catch (e) { }
  if (text && /gymhq-nutrition|;\s*\d{4}-\d{2}-\d{2}/i.test(text)) return importText(text);
  const sh = $('#sheet'); sheetEx = null;
  sh.innerHTML = `<header><button class="back" data-act="closesheet" aria-label="Back">‹</button><h2 class="grow">Paste food data</h2></header><div class="wrap">
    <p class="sub">${text ? 'The clipboard doesn’t look like Gym HQ food data.' : 'Couldn’t read the clipboard.'} Run the “Gym HQ Food” Shortcut, then long-press below and choose Paste.</p>
    <textarea id="pastebox" style="min-height:160px" placeholder="gymhq-nutrition v1;…"></textarea>
    <button class="btn primary big" data-act="pastego" style="margin-top:12px">Preview</button></div>`;
  sh.hidden = false;
}
function showFoodPreview(p) {
  pendingFood = p; sheetEx = null;
  const rows = C.previewNutrition(S, p);
  const has = k => rows.some(r => r.next && r.next[k] != null);
  const v = (t, k, u = '') => t && t[k] != null ? fmtN(t[k]) + u : '<span class="muted">–</span>';
  const lab = r => ({ new: 'new', same: 'no change', none: 'not logged', updated: `updated (was ${r.prev && r.prev.kcal != null ? fmtN(r.prev.kcal) : '?'})`, cleared: `cleared (was ${r.prev && r.prev.kcal != null ? fmtN(r.prev.kcal) : '?'})` }[r.status]);
  const warn = [];
  if (!p.count) warn.push('No food entries found in this period.');
  for (const [k, n] of [['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat']]) if (p.count && !has(k)) warn.push(`${n} isn’t in this data, so it will show as unknown.`);
  if (p.sources.length > 1) warn.push(`Several sources (${p.sources.map(esc).join(', ')}) are added together. If one app copies another, filter the Shortcut to Cal AI.`);
  if (p.skipped) warn.push(`${plural(p.skipped, 'line')} couldn’t be read and ${p.skipped === 1 ? 'was' : 'were'} ignored.`);
  if (!p.hasHeader) warn.push('No header line: only dates that have entries will be replaced.');
  const sh = $('#sheet');
  sh.innerHTML = `<header><button class="back" data-act="closesheet" aria-label="Cancel">‹</button><div class="grow"><h2>Check food import</h2><span class="sub">${esc(p.sources.join(', ') || 'No source')} · ${fmtDate(p.from)} – ${fmtDate(p.to)}</span></div></header><div class="wrap">
    ${warn.map(w => `<p class="chip warn" style="display:block;padding:8px 12px;margin:6px 0">${w}</p>`).join('')}
    <div class="card" style="padding:8px 12px"><div class="fp sub"><span>Day</span><span>kcal</span><span>P</span><span>C</span><span>F</span></div>
    ${rows.map(r => `<div class="fp"><span>${dayLabel(r.date)}</span><span class="num">${v(r.next, 'kcal')}</span><span class="num">${v(r.next, 'protein')}</span><span class="num">${v(r.next, 'carbs')}</span><span class="num">${v(r.next, 'fat')}</span><small class="fps${r.status === 'same' || r.status === 'none' ? ' muted' : ''}">${lab(r)}</small></div>`).join('')}</div>
    <p class="sub">Saving replaces ${esc(p.sources.join(', ') || 'these')} totals for these ${p.dates.length} days. Workouts and ✓ marks stay as they are. “–” means unknown, not zero.</p>
    <div class="row" style="margin-top:12px"><button class="btn ghost grow" data-act="closesheet">Cancel</button><button class="btn primary grow" data-act="savefood">Save</button></div></div>`;
  sh.hidden = false; sh.scrollTop = 0;
}

function viewTrain() {
  const a = S.active, n = C.doneCount(a);
  const pct = a.items.length ? n.ex / a.items.length * 100 : 0;
  let h = `<div class="wkhead"><div class="row"><div><h2>${esc(a.routine)}</h2><span class="sub"><span id="elapsed">${elapsed()}</span> · ${n.sets} sets · ${n.ex}/${a.items.length} exercises</span></div>
    <button class="btn primary small" data-act="finish">Finish</button></div><div class="bar"><i style="width:${pct}%"></i></div></div>`;
  h += a.items.map(exCard).join('');
  const others = Object.values(S.exercises).filter(e => !a.items.some(i => i.exId === e.id));
  h += `<h3>Add an exercise</h3><select data-act="addex" aria-label="Add an exercise"><option value="">Choose…</option>${groups(others).map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(e => `<option value="${e.id}">${esc(e.name)}</option>`).join('')}</optgroup>`).join('')}</select>
    <button class="btn ghost danger" data-act="discard" style="margin-top:28px;width:100%">Discard this workout</button>`;
  return h;
}
function elapsed() { const m = Math.max(0, Math.round((Date.now() - new Date(S.active.startedAt)) / 6e4)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; }
function groups(list) { const g = {}; for (const e of list) (g[e.group || 'Other'] = g[e.group || 'Other'] || []).push(e); return Object.entries(g); }

function loadChip(ex) {
  if (ex.load === 'smith') return `<button class="chip warn" data-act="exsheet" data-id="${ex.id}">Smith: is the bar counted? Set it</button>`;
  if (ex.load && ex.load !== 'machine') return `<span class="chip">${esc(C.unitNote(ex))}</span>`;
  return '';
}
function exCard(it) {
  const ex = S.exercises[it.exId] || { id: it.exId, name: 'Unknown' };
  const open = S.active.open === it.exId;
  const done = it.sets.filter(s => s.done).length;
  const last = C.lastFor(S, it.exId);
  let h = `<section class="ex${done && done >= it.sets.length ? ' done' : ''}"><button class="exh" data-act="open" data-id="${it.exId}" aria-expanded="${open}">
    <span class="t"><h2>${esc(ex.name)}</h2>${open ? '' : `<span class="sub">${last ? 'Last: ' + esc(last.sets.map(s => C.fmtSet(ex, s)).join(', ')) : 'No history yet'}</span>`}</span>
    <span class="cnt">${done}/${it.sets.length}</span></button>`;
  if (!open) return h + '</section>';
  const t = C.target(ex, last);
  h += `<div class="exb"><div class="chips" style="margin:-4px 2px 8px">${loadChip(ex)}</div>`;
  h += last ? `<div class="last">Last time · ${fmtDate(last.date)} (${esc(last.routine)})<br><b>${esc(last.sets.map(s => C.fmtSet(ex, s)).join('  ·  '))}</b>${last.note ? `<div class="note">“${esc(last.note)}”</div>` : ''}</div>`
    : `<div class="last">No previous sets for this exercise.</div>`;
  h += `<p class="why">${esc(t.why)}</p>`;
  h += `<div class="sethd"><span>${esc(C.unitNote(ex))}</span><span>reps</span><span></span></div>`;
  h += it.sets.map((s, i) => {
    const p = last && last.sets[i];
    return `<div class="set${s.done ? ' on' : ''}" data-ex="${it.exId}" data-i="${i}">
      <span class="meta"><span class="n">Set ${i + 1}</span><span class="prev">${p ? 'Last ' + esc(C.fmtSet(ex, p)) : 'No previous set'}</span></span>
      <div class="stp"><button data-act="bump" data-f="w" data-d="-1" aria-label="Less weight">−</button><input data-f="w" inputmode="decimal" value="${C.fmtW(s.w)}" aria-label="Set ${i + 1} weight"><button data-act="bump" data-f="w" data-d="1" aria-label="More weight">+</button></div>
      <div class="stp"><button data-act="bump" data-f="r" data-d="-1" aria-label="Fewer reps">−</button><input data-f="r" inputmode="numeric" value="${s.r}" aria-label="Set ${i + 1} reps"><button data-act="bump" data-f="r" data-d="1" aria-label="More reps">+</button></div>
      <button class="tick" data-act="tick" aria-label="${s.done ? 'Undo set ' + (i + 1) : 'Log set ' + (i + 1)}" aria-pressed="${s.done}">✓</button></div>`;
  }).join('');
  h += `<div class="exa"><button class="btn small" data-act="repeat" data-id="${it.exId}">↻ Repeat set</button><button class="btn small" data-act="addset" data-id="${it.exId}">+ Set</button>
    ${it.sets.length ? `<button class="btn small ghost" data-act="delset" data-id="${it.exId}">Remove last</button>` : ''}</div>
    <textarea data-act="note" data-id="${it.exId}" placeholder="Note (optional): seat, felt, etc.">${esc(it.note)}</textarea>
    <button class="btn small ghost" data-act="exsheet" data-id="${it.exId}" style="margin-top:10px;width:100%">History &amp; settings</button>
    ${C.doneCount({ items: [it] }).sets ? '' : `<button class="btn small ghost danger" data-act="rmex" data-id="${it.exId}" style="margin-top:8px;width:100%">Skip exercise today</button>`}</div></section>`;
  return h;
}

function viewProgress() {
  let h = `<h1>Progress</h1>${foodWeek()}<div class="seg" role="group"><button data-act="pview" data-v="sessions" aria-pressed="${pview === 'sessions'}">Sessions</button><button data-act="pview" data-v="exercises" aria-pressed="${pview === 'exercises'}">Exercises</button><button data-act="pview" data-v="data" aria-pressed="${pview === 'data'}">Backup</button></div>`;
  if (pview === 'sessions') {
    if (!S.sessions.length) return h + `<p class="sub">No completed sessions yet.</p>`;
    const d30 = C.today(new Date(Date.now() - 30 * 864e5));
    h += `<p class="sub">${plural(S.sessions.length, 'session')} · ${S.sessions.filter(s => s.date >= d30).length} in the last 30 days</p>`;
    h += S.sessions.slice().reverse().map(s => {
      const o = openSession === s.id;
      let x = `<button class="li" data-act="session" data-id="${s.id}" aria-expanded="${o}" style="${o ? 'border-radius:12px 12px 0 0;margin-bottom:0' : ''}"><span class="t"><b>${esc(s.routine)}</b> · ${fmtDate(s.date)}<br><span class="sub">${plural(s.items.length, 'exercise')} · ${plural(s.items.reduce((a, i) => a + i.sets.length, 0), 'set')}${s.source === 'lift-log' ? ' · from Lift Log' : ''}</span></span><span class="chev">${o ? '▾' : '›'}</span></button>`;
      if (o) x += `<div class="det">${s.items.map(i => { const ex = S.exercises[i.exId]; return `<div class="r" data-act="exsheet" data-id="${i.exId}" role="button"><span>${esc(exName(i.exId))}${i.note ? `<div class="note">“${esc(i.note)}”</div>` : ''}</span><span class="num">${i.sets.map(st => esc(C.fmtSet(ex, st))).join('<br>')}</span></div>`; }).join('')}
        <div class="r"><button class="btn small ghost danger" data-act="delsession" data-id="${s.id}">Delete session</button></div></div>`;
      return x;
    }).join('');
    return h;
  }
  if (pview === 'exercises') {
    const used = new Set(S.sessions.flatMap(s => s.items.map(i => i.exId)));
    for (const [g, list] of groups(Object.values(S.exercises))) {
      h += `<h3>${esc(g)}</h3>` + list.map(e => { const l = C.lastFor(S, e.id); return `<button class="li" data-act="exsheet" data-id="${e.id}"><span class="t">${esc(e.name)}<br><span class="sub">${l ? `${fmtDate(l.date)} · ${esc(l.sets.map(s => C.fmtSet(e, s)).join(', '))}` : 'No sessions yet'}</span></span><span class="chev">›</span></button>`; }).join('');
    }
    return h + (used.size ? '' : '<p class="sub">No history yet.</p>');
  }
  return h + `<div class="card"><h2>Back up</h2><p class="sub">Saves everything (sessions, exercises, routines, settings, any unfinished workout, food totals and ✓ marks) as one .json file. Keep a copy in iCloud Drive or Files after each week.</p>
      <button class="btn primary big" data-act="export" style="margin-top:12px">Export backup</button>
      <p class="sub" style="margin-top:8px">${S.lastBackup ? 'Last export: ' + fmtDate(S.lastBackup.slice(0, 10)) : 'Not exported yet.'}</p></div>
    <div class="card"><h2>Restore or import</h2><p class="sub">A Gym HQ backup <b>replaces</b> all data here (the current data is kept aside once, in case). A Lift Log export is <b>merged</b>: only dates you don't already have are added. A food file from the Shortcut is previewed first, then replaces that source's totals for its dates.</p>
      <button class="btn big" data-act="import" style="margin-top:12px">Choose file…</button></div>
    <p class="sub">Records live in this browser's storage on this device (${S.sessions.length} sessions${S.savedAt ? ', last saved ' + new Date(S.savedAt).toLocaleString() : ''}).</p>`;
}

/* ---------------- exercise sheet ---------------- */
function renderSheet() {
  const ex = S.exercises[sheetEx]; const sh = $('#sheet');
  if (!ex) { sheetEx = null; sh.hidden = true; return; }
  const hist = C.historyFor(S, ex.id), c = C.cfg(ex);
  const bs = hist.reduce((b, x) => { const v = C.bestSet(x.sets); return v.v > b.v ? v : b; }, { v: -1 });
  sh.innerHTML = `<header><button class="back" data-act="closesheet" aria-label="Back">‹</button><div class="grow"><h2>${esc(ex.name)}</h2><span class="sub">${esc(ex.group || '')}</span></div></header><div class="wrap">
    <div class="chips">${bs.v > 0 ? `<span class="chip">Best set ${esc(C.fmtSet(ex, bs))}</span>` : ''}<span class="chip">${hist.length} sessions</span></div>
    <h3>Load convention</h3><select data-act="load" data-id="${ex.id}">${Object.entries(C.LOADS).map(([k, v]) => `<option value="${k}"${(ex.load || 'machine') === k ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>
    <p class="sub">Only changes how numbers are labelled. Your logged numbers are never converted.</p>
    <h3>Progression</h3><div class="row">${[['sets', 'Sets'], ['lo', 'Min reps'], ['hi', 'Max reps'], ['inc', '+kg']].map(([k, l]) => `<label class="grow"><span class="sub">${l}</span><div class="stp"><input data-act="cfg" data-k="${k}" data-id="${ex.id}" inputmode="decimal" value="${c[k]}"></div></label>`).join('')}</div>
    <h3>History</h3><div class="det hist" style="border-radius:12px;margin:0;padding-top:4px">${hist.length ? hist.map(x => `<div class="r"><span class="sub">${fmtDate(x.date)} · ${esc(x.routine)}</span><div class="num" style="text-align:left;font-size:18px">${esc(x.sets.map(s => C.fmtSet(ex, s)).join('  ·  '))}</div>${x.note ? `<div class="note">“${esc(x.note)}”</div>` : ''}</div>`).join('') : '<p class="sub">No sessions yet.</p>'}</div></div>`;
  sh.hidden = false;
}

/* ---------------- actions ---------------- */
async function act(a, el, e) {
  const id = el.dataset.id, row = el.closest('.set');
  const exId = row ? row.dataset.ex : id, i = row ? +row.dataset.i : -1;
  switch (a) {
    case 'tab': tab = el.dataset.tab; window.scrollTo(0, 0); break;
    case 'start': {
      if (S.active && !(await ask(`You have an unfinished ${esc(S.active.routine)} workout. Discard it and start ${esc(S.routines.find(r => r.id === id).name)}?`, 'Discard & start', true))) return;
      C.start(S, id); tab = 'train'; window.scrollTo(0, 0); break;
    }
    case 'open': S.active.open = S.active.open === id ? null : id; break;
    case 'bump': C.bump(S, exId, i, el.dataset.f, +el.dataset.d); break;
    case 'tick': C.toggleDone(S, exId, i); break;
    case 'repeat': C.repeatSet(S, exId); break;
    case 'addset': C.addSet(S, exId); break;
    case 'delset': { const it = C.item(S, exId); C.removeSet(S, exId, it.sets.length - 1); break; }
    case 'rmex': C.removeExercise(S, exId); break;
    case 'finish': {
      const n = C.doneCount(S.active);
      if (!n.sets) { if (await ask('No sets ticked yet. Discard this workout?', 'Discard', true)) { C.discard(S); save(); render(); } return; }
      if (!(await ask(`Finish ${esc(S.active.routine)}? ${n.sets} sets across ${n.ex} exercises will be saved. Unticked sets are dropped.`, 'Finish & save'))) return;
      const s = C.finish(S); tab = 'progress'; pview = 'sessions'; openSession = s && s.id; toast('Session saved'); window.scrollTo(0, 0); break;
    }
    case 'discard': if (!(await ask('Discard this workout? Its sets will not be saved.', 'Discard', true))) return; C.discard(S); toast('Workout discarded'); break;
    case 'pview': pview = el.dataset.v; break;
    case 'session': openSession = openSession === id ? null : id; break;
    case 'gosession': tab = 'progress'; pview = 'sessions'; openSession = id; break;
    case 'delsession': if (!(await ask('Delete this session from your records? Export a backup first if unsure.', 'Delete', true))) return; C.deleteSession(S, id); break;
    case 'exsheet': sheetEx = id; renderSheet(); $('#sheet').scrollTop = 0; return;
    case 'closesheet': sheetEx = null; pendingFood = null; $('#sheet').hidden = true; break;
    case 'export': return exportBackup();
    case 'import': $('#file').value = ''; $('#file').click(); return;
    case 'paste': return pasteFood();
    case 'pastego': return importText($('#pastebox').value);
    case 'savefood': { if (!pendingFood) return; C.applyNutrition(S, pendingFood); const n = pendingFood.dates.length; pendingFood = null; $('#sheet').hidden = true; toast(`Food saved for ${n} days`); break; }
    case 'fdone': C.toggleComplete(S, el.dataset.d); break;
    case 'importref': return importText(await (await fetch(REF)).text());
    default: return;
  }
  save(); render();
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab]:not([data-act])');
  if (t && t.closest('.tabs')) { tab = t.dataset.tab; if (tab === 'train' && !S.active) { toast('No workout running. Start one from Today.'); tab = 'today'; } sheetEx = null; $('#sheet').hidden = true; render(); window.scrollTo(0, 0); return; }
  const el = e.target.closest('[data-act]');
  if (el && !['addex', 'load', 'cfg', 'note'].includes(el.dataset.act) && el.tagName !== 'INPUT') act(el.dataset.act, el, e);
});
// typed edits: update state and save on every keystroke, without re-rendering (keeps the keyboard open)
document.addEventListener('input', e => {
  const el = e.target, row = el.closest('.set');
  if (row && el.dataset.f) { C.setValue(S, row.dataset.ex, +row.dataset.i, el.dataset.f, el.value); save(); return; }
  if (el.dataset.act === 'note') { const it = C.item(S, el.dataset.id); if (it) { it.note = el.value; save(); } return; }
  if (el.dataset.act === 'cfg') { const v = C.num(el.value); const ex = S.exercises[el.dataset.id]; if (v > 0) ex[el.dataset.k] = el.dataset.k === 'inc' ? v : Math.round(v); else delete ex[el.dataset.k]; save(); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.act === 'addex' && el.value) { C.addExercise(S, el.value); save(); render(); return; }
  if (el.dataset.act === 'load') { S.exercises[el.dataset.id].load = el.value; save(); render(); toast('Saved'); return; }
  if (el.closest('.set') && el.dataset.f) { const row = el.closest('.set'), s = C.item(S, row.dataset.ex).sets[+row.dataset.i]; el.value = el.dataset.f === 'w' ? C.fmtW(s.w) : s.r; } // tidy in place (no re-render, so taps aren't lost)
});
document.addEventListener('focusin', e => { if (e.target.matches('.stp input')) setTimeout(() => e.target.select(), 0); });

/* ---------------- backup / import ---------------- */
async function exportBackup() {
  S.lastBackup = new Date().toISOString(); save();
  const text = JSON.stringify(C.backup(S), null, 1), name = `gym-hq-backup-${C.today()}.json`;
  const file = new File([text], name, { type: 'application/json' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); render(); return; } } catch (err) { if (err.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000); render();
}
async function importText(text) {
  let p; try { p = C.parseImport(text); } catch (err) { toast(err.message, 4000); return; }
  if (p.kind === 'nutrition') return showFoodPreview(p.data);
  if (p.kind === 'backup') {
    if (!(await ask(`Replace everything on this device (${S.sessions.length} sessions) with this backup (${p.data.sessions.length} sessions)?`, 'Replace', true))) return;
    localStorage.setItem('gymhq.beforeRestore', JSON.stringify(S));
    S = p.data; toast(`Restored ${S.sessions.length} sessions`);
  } else {
    const r = C.mergeLiftLog(S, p.data); toast(`Imported ${r.added} sessions${r.skipped ? `, skipped ${r.skipped} already here` : ''}`, 3500);
  }
  save(); render();
}
$('#file').addEventListener('change', async e => { const f = e.target.files[0]; if (f) importText(await f.text()); });

/* Convenience when served from the project folder on your computer: offer the reference export. */
const REF = 'reference/lift-log-export-2026-12-03.json';
async function probeRef() {
  if (S.routines.length || !/^http/.test(location.protocol)) return;
  try { const r = await fetch(REF, { method: 'HEAD' }); if (r.ok && $('#reflink')) $('#reflink').innerHTML = `<button class="btn big" data-act="importref" style="margin-top:10px">Import from project reference folder</button>`; } catch (e) { }
}

/* keep the clock fresh; re-read storage if another tab changed it */
setInterval(() => { const el = $('#elapsed'); if (el && S.active) el.textContent = elapsed(); }, 30000);
window.addEventListener('storage', e => { if (e.key === C.KEY) { S = C.load(localStorage); render(); } });
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
// offline caching (only works over https or localhost, e.g. GitHub Pages)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => { });
render(); probeRef();
