// Kaitlyn's Lifts: today's workout, set logging, progress, calendar, bodyweight, history, split editor.
// Data lives on this phone (localStorage) and, when signed in, syncs through sync.js.
(() => {
  const DEFAULT_SPLIT = window.SPLIT, ORDER = window.ORDER, BY_WEEKDAY = window.BY_WEEKDAY;
  const NOTES = window.CAM_NOTES || [];
  const LS = 'kaitlyn-lifts-v1', LS_PROFILE = 'kaitlyn-lifts-profile', LS_OLD_SET = 'kaitlyn-lifts-settings', LS_DRAFTS = 'kaitlyn-lifts-drafts';
  const GOAL = 10; // default rep goal before suggesting more weight

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const nice = (iso) => parse(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const short = (iso) => parse(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const num = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // ---------- data ----------
  let sessions = {};
  try { sessions = JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch { sessions = {}; }
  // Profile: everything that isn't a workout. Synced as one document.
  let profile = { rest: 90, notes: {}, names: {}, body: {}, split: null, updated: 0 };
  try {
    const old = JSON.parse(localStorage.getItem(LS_OLD_SET) || '{}');
    if (old && old.rest) profile.rest = old.rest;
    Object.assign(profile, JSON.parse(localStorage.getItem(LS_PROFILE) || '{}'));
  } catch {}
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(sessions)); return true; } catch { toast("Couldn't save to this phone. Free up some storage, then change or log a set to save again.", 6000); return false; } };
  // Every local change to one workout goes through here so it also syncs when signed in.
  function changed(k) {
    if (sessions[k]) sessions[k].updated = Date.now();
    const ok = save();
    if (window.liftsSync) window.liftsSync.push(k);
    return ok;
  }
  function profileChanged() {
    profile.updated = Date.now();
    try { localStorage.setItem(LS_PROFILE, JSON.stringify(profile)); } catch {}
    if (window.liftsSync && window.liftsSync.pushProfile) window.liftsSync.pushProfile();
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  const SPLIT = () => profile.split || DEFAULT_SPLIT;
  // Exercise names by id: the original split, anything she named herself, and the current split.
  function names() {
    const n = {};
    for (const d of ORDER) for (const e of DEFAULT_SPLIT[d].ex) n[e[0]] = n[e[0]] || e[1];
    Object.assign(n, profile.names || {});
    for (const d of ORDER) for (const e of SPLIT()[d].ex) if (e[1]) n[e[0]] = e[1];
    return n;
  }

  const today = () => localDate();
  const keyFor = (day) => `${today()}_${day}`;
  function sessionFor(day) {
    const k = keyFor(day);
    if (!sessions[k]) sessions[k] = { date: today(), day, ex: {}, updated: 0 };
    return sessions[k];
  }
  const filled = (s) => s && (num(s.w) != null || num(s.r) != null);
  const hasData = (sess) => sess && Object.values(sess.ex || {}).some((a) => a.some(filled));
  const chrono = () => Object.entries(sessions).filter(([, s]) => hasData(s))
    .sort((a, b) => a[1].date.localeCompare(b[1].date) || (a[1].updated || 0) - (b[1].updated || 0));
  function past(exKey, skipKey) {
    return chrono().reverse().filter(([k, s]) => k !== skipKey && (s.ex[exKey] || []).some(filled))
      .map(([, s]) => ({ date: s.date, sets: s.ex[exKey].filter(filled) }));
  }
  const fmtSet = (s) => num(s.w) ? `${num(s.r) ?? '–'} @ ${s.w}` : `${num(s.r) ?? '–'} reps`;
  const fmtSets = (a) => { const out = []; for (const s of a) { const t = fmtSet(s), l = out[out.length - 1]; if (l && l.t === t) l.n++; else out.push({ t, n: 1 }); } return out.map((x) => x.n > 1 ? `${x.n} × ${x.t.replace(' reps', '')}` : x.t).join(', '); };
  // Estimated one-rep max (Epley), the same measure ProgOVLD charts.
  const e1rm = (s) => { const w = num(s.w), r = num(s.r); return w == null || r == null || r < 1 ? 0 : r === 1 ? w : w * (1 + Math.min(r, 15) / 30); };

  // "Try heavier": every set last time reached the rep goal at the same weight.
  function suggestion(last, n, goal) {
    if (!last) return null;
    const sets = last.sets.filter((s) => num(s.w) > 0 && num(s.r) != null);
    if (sets.length < Math.min(n, last.sets.length) || !sets.length) return null;
    const w = Math.max(...sets.map((s) => num(s.w)));
    if (!sets.every((s) => num(s.w) === w && num(s.r) >= goal)) return null;
    const step = w < 30 ? 2.5 : 5;
    return { from: w, to: Math.round((w + step) * 10) / 10 };
  }

  // PRs: a set beats every earlier set of that exercise on weight, or on reps at that weight or heavier.
  function computePRs() {
    const prior = {}, out = {};
    for (const [k, s] of chrono()) {
      for (const [ek, sets] of Object.entries(s.ex)) {
        const p = prior[ek] = prior[ek] || new Map(); // weight → most reps so far
        const marks = (out[k] = out[k] || {})[ek] = [];
        sets.forEach((set, i) => {
          const w = num(set.w) ?? 0, r = num(set.r);
          if (!filled(set) || r == null || r < 1) return;
          if (p.size) {
            const heaviest = Math.max(...p.keys());
            const best = Math.max(0, ...[...p].filter(([pw]) => pw >= w).map(([, pr]) => pr));
            if (w > heaviest && w > 0) marks[i] = 'Weight PR';
            else if (r > best) marks[i] = 'Rep PR';
          }
          p.set(w, Math.max(p.get(w) || 0, r));
        });
      }
    }
    return out;
  }

  // ---------- routing ----------
  const ROUTES = ['today', 'progress', 'history', 'settings', 'edit', 'review'];
  let route = 'today', day = BY_WEEKDAY[new Date().getDay()] || 'rest';
  const openHist = new Set(), openNote = new Set();
  function readHash() {
    const h = location.hash.replace(/^#\/?/, '');
    route = ROUTES.includes(h) ? h : 'today';
  }
  window.addEventListener('hashchange', () => { readHash(); render(); scrollTo(0, 0); if (route === 'today') showOpen(); });

  // ---------- Today ----------
  function renderChips() {
    const c = $('chips');
    if (route !== 'today') { c.innerHTML = ''; return; }
    const S = SPLIT();
    c.innerHTML = ORDER.map((d) => `<button type="button" data-day="${d}" aria-pressed="${day === d}">${esc(S[d].name)}${S[d].tag ? `<span class="tag">${esc(S[d].tag)}</span>` : ''}</button>`).join('');
    const on = c.querySelector('[aria-pressed=true]');
    // Bring the chosen workout into view only if it's cut off, measured against the chip row itself.
    if (on) {
      const cr = c.getBoundingClientRect(), r = on.getBoundingClientRect();
      if (r.left < cr.left || r.right > cr.right) c.scrollLeft += r.left - cr.left - (cr.width - r.width) / 2;
    }
  }


  // ---------- garden: one bud per set, and each logged set opens a flower ----------
  const petals = (n, r, w, h, f) => Array.from({ length: n }, (_, i) => `<ellipse cy="${-r}" rx="${w}" ry="${h}" fill="${f}" transform="rotate(${i * 360 / n})"/>`).join('');
  const flowers = [
    () => petals(9, 7.5, 3.1, 5.6, 'var(--f1)') + '<circle r="4.4" fill="var(--f2)"/>',
    () => petals(5, 6, 5.6, 6.4, 'var(--f3)') + '<circle r="3.6" fill="var(--f2)"/>',
    () => '<path d="M-9-9C-5-6-3-9 0-13 3-9 5-6 9-9 11 2 7 9 0 9S-11 2-9-9z" fill="var(--f4)"/><path d="M0-13C-5-6-5 3 0 9 5 3 5-6 0-13z" fill="var(--f5)"/>',
  ];
  const garden = (d, t) => {
    const W = 360, H = 92, gap = W / t;
    return `<svg class="pic" viewBox="0 0 ${W} ${H}" aria-hidden="true">${Array.from({ length: t }, (_, i) => {
      const x = gap * (i + .5), y = [34, 54, 24, 46, 62, 30, 50][i % 7], lean = [5, -4, 3, -6, 4, -3, 6][i % 7], on = i < d;
      return `<path d="M${x + lean} ${H}Q${x + lean} ${(y + H) / 2} ${x} ${y}" stroke="var(--stem)" stroke-width="2.4" fill="none"/>
        <path d="M${x + lean} ${H - 6}q${lean > 0 ? -12 : 12}-3 ${lean > 0 ? -12 : 12}-15q${lean > 0 ? 11 : -11} 2 ${lean > 0 ? 12 : -12} 15z" fill="var(--stem)"/>
        <g transform="translate(${x} ${y})">${on ? `<g class="${i === d - 1 ? 'pop' : ''}"><g transform="scale(${Math.min(1.2, gap / 24).toFixed(2)})">${flowers[i % 3]()}</g></g>` : '<path d="M0-8C5-3 5 4 0 6-5 4-5-3 0-8z" fill="var(--stem)"/><path d="M0-8C2.500-5 2.500-2 0 0-2.500-2-2.500-5 0-8z" fill="var(--f3)"/>'}</g>`;
    }).join('')}</svg>`;
  };


  // ---------- one lift open at a time ----------
  let openEk, editI = null, lastTap = 0;
  // Numbers dialed in but not logged yet. Kept on this phone so a reload mid-set loses nothing.
  let drafts = {};
  try { drafts = JSON.parse(localStorage.getItem(LS_DRAFTS) || '{}') || {}; } catch {}
  const saveDrafts = () => { try { localStorage.setItem(LS_DRAFTS, JSON.stringify(drafts)); } catch {} };
  const planSets = (ek, n) => Math.max(n, (sessionFor(day).ex[ek] || []).length);
  const nextSet = (ek, n) => { const a = sessionFor(day).ex[ek] || []; for (let i = 0; i < planSets(ek, n); i++) if (!a[i] || !a[i].d) return i; return -1; };
  function nextLift(after) {
    const ex = SPLIT()[day].ex, from = ex.findIndex((e) => e[0] === after) + 1;
    const hit = [...ex.slice(from), ...ex.slice(0, from)].find((e) => nextSet(e[0], e[2]) >= 0);
    return hit ? hit[0] : null;
  }
  function draftFor(ek, i, last, sug, goal) {
    const sets = sessionFor(day).ex[ek] || [];
    if (editI != null && sets[i]) return { w: num(sets[i].w) || 0, r: num(sets[i].r) || 0 };
    if (filled(sets[i])) return { w: num(sets[i].w) || 0, r: num(sets[i].r) || goal }; // typed in the old version, never checked off
    const before = sets.slice(0, i).filter((s) => s && s.d).pop(), l = last && (last.sets[i] || last.sets[last.sets.length - 1]);
    return { w: before ? num(before.w) || 0 : sug ? sug.to : l ? num(l.w) || 0 : 0, r: (l && num(l.r)) || (before && num(before.r)) || goal };
  }
  const stepOf = (f, v, dir) => f === 'r' ? 1 : (dir < 0 ? v <= 30 : v < 30) ? 2.5 : 5;
  function control(f, v, label) {
    return `<div class="num"><span class="lab" id="lab-${f}">${label}</span><div class="step">
      <button type="button" data-act="minus" data-f="${f}" aria-label="Less ${label.toLowerCase()}">−</button>
      <input id="num-${f}" data-num="${f}" inputmode="${f === 'w' ? 'decimal' : 'numeric'}" aria-labelledby="lab-${f}" value="${v}" autocomplete="off">
      <button type="button" data-act="plus" data-f="${f}" aria-label="More ${label.toLowerCase()}">+</button></div></div>`;
  }
  function renderToday() {
    if (day === 'rest') return renderRest();
    const plan = SPLIT()[day], sess = sessionFor(day), k = keyFor(day), prs = computePRs()[k] || {};
    if (openEk === undefined || (openEk && !plan.ex.some((e) => e[0] === openEk))) openEk = nextLift();
    let total = 0, done = 0;
    const lifts = plan.ex.map(([ek, name, n, focus, goalIn]) => {
      const goal = goalIn || GOAL, sets = sess.ex[ek] || [], count = planSets(ek, n), logged = sets.filter((s) => s && s.d);
      total += count; done += logged.length;
      const full = logged.length === count, open = ek === openEk, hasPR = (prs[ek] || []).some(Boolean);
      const status = logged.length ? (full ? fmtSets(logged) : `${logged.length} of ${count} sets`) : `${count} ${count === 1 ? 'set' : 'sets'}`;
      const head = `<h3><button type="button" class="lhead" data-act="open" aria-expanded="${open}"><span class="nm">${esc(name)}</span>${open ? `<span class="st">${esc(focus || '')}</span>` : `<span class="st">${hasPR ? '<b>PR</b> ' : ''}${esc(status)}</span>${full ? '<svg class="tick" viewBox="0 0 24 24" aria-label="Done"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''}`}</button></h3>`;
      if (!open) return `<section class="lift${full ? ' full' : ''}" data-ex="${ek}">${head}</section>`;
      const hist = past(ek, k), last = hist[0], sug = suggestion(last, n, goal), note = (profile.notes || {})[ek] || '';
      const i = editI != null ? editI : nextSet(ek, n);
      if (i >= 0 && (!drafts[ek] || drafts[ek].i !== i || drafts[ek].day !== k)) drafts[ek] = { i, day: k, ...draftFor(ek, i, last, sug, goal) };
      const d = drafts[ek];
      const tiles = Array.from({ length: count }, (_, j) => {
        const s = sets[j], on = s && s.d, pr = (prs[ek] || [])[j];
        return `<button type="button" class="tile${on ? ' on' : ''}${j === i ? ' cur' : ''}" data-act="tile" data-i="${j}"${on ? ` aria-label="Change set ${j + 1}, ${esc(fmtSet(s))}"` : ' disabled'}><span>${on && pr ? pr : `Set ${j + 1}`}</span>${on ? `<b>${esc(fmtSet(s))}</b>` : ''}</button>`;
      }).join('');
      const empty = count > n && !(sets[count - 1] && sets[count - 1].d);
      return `<section class="lift open" data-ex="${ek}">${head}<div class="lbody">
        <p class="last">${last ? `Last time ${esc(fmtSets(last.sets))}, ${esc(short(last.date))}${sug ? `. You hit ${goal} on every set, so <b>try ${sug.to} lb</b>.` : ''}` : 'First time logging this one. Pick a weight that feels solid.'}</p>
        ${openNote.has(ek) ? `<label class="noteedit"><span>Note for ${esc(name)}</span><textarea data-note="${ek}" rows="2" placeholder="Seat 4, pin 6, blue handle">${esc(note)}</textarea></label>` : note ? `<p class="note">${esc(note)}</p>` : ''}
        <div class="tiles">${tiles}</div>
        ${i >= 0 ? `<div class="nums">${control('w', d.w, 'Weight, lb')}${control('r', d.r, 'Reps')}</div>
        <button type="button" class="log" data-act="log">${editI != null ? `Save set ${i + 1}` : `Log set ${i + 1}`}</button>` : '<p class="alldone">All sets logged. Tap a set to change it.</p>'}
        <div class="ltools">${editI != null ? '<button type="button" data-act="unset">Delete set</button><button type="button" data-act="cancel">Cancel</button>' : `
          <button type="button" data-act="${empty ? 'remove' : 'add'}">${empty ? 'Remove set' : 'Add set'}</button>
          <button type="button" data-act="note" aria-expanded="${openNote.has(ek)}">${openNote.has(ek) ? 'Close note' : note ? 'Edit note' : 'Note'}</button>
          <button type="button" data-act="hist" aria-expanded="${openHist.has(ek)}">${openHist.has(ek) ? 'Hide history' : 'History'}</button>`}</div>
        ${openHist.has(ek) ? `<div class="hist">${hist.length ? hist.slice(0, 6).map((h) => `<div><span>${esc(nice(h.date))}</span><span>${esc(fmtSets(h.sets))}</span></div>`).join('') : '<div><span>No history yet. It fills in as you log.</span></div>'}</div>` : ''}
      </div></section>`;
    }).join('');
    const prCount = Object.values(prs).flat().filter(Boolean).length, fin = done && done === total;
    if (fin && !sess.note) { sess.note = pick(NOTES) || ''; save(); }
    $('view').innerHTML = `<div class="prog">${garden(done, total)}<p>${done} of ${total} sets done${prCount ? `, ${prCount} PR${prCount > 1 ? 's' : ''} today` : ''}</p></div>
      ${fin ? `<div class="yay"><b>All sets done!</b>${sess.note ? `<p>${esc(sess.note)}</p><span>Cam</span>` : ''}</div>` : ''}
      <div class="lifts">${lifts}</div>${reviewBanner()}${syncLine()}`;
  }
  // Keep the open lift's tiles, numbers and Log button in view together.
  function showOpen() {
    const el = document.querySelector('.lift.open'); if (!el) return;
    const top = el.getBoundingClientRect().top - $('statusbar').offsetHeight - 12;
    const bar = $('timer').classList.contains('show') ? $('timer') : document.querySelector('.tabbar');
    const low = (el.querySelector('.log') || el).getBoundingClientRect().bottom + 16 - bar.getBoundingClientRect().top;
    if (top < 0) scrollBy(0, top);
    else if (low > 0) scrollBy(0, Math.min(low, top));
  }

  function renderRest() {
    const wd = new Date().getDay(), S = SPLIT();
    const next = [1, 2, 3, 4, 5, 6].map((o) => BY_WEEKDAY[(wd + o) % 7]).find(Boolean);
    $('view').innerHTML = `<div class="rest"><h2>Rest day</h2><p class="muted">Recovery is where the gains happen. Next up: ${esc(S[next].name)} on ${esc(S[next].when || '')}.</p>
      <p>Want to train anyway? Pick a workout above, or try the alternate day.</p><button type="button" class="btn main" data-day="upper">Start ${esc(S.upper.name)}</button></div>${reviewBanner()}${syncLine()}`;
  }

  // ---------- Progress ----------
  let progEx = null, metric = 'e1rm', calOffset = 0, calPick = null;
  function weekStart(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function renderProgress() {
    const list = chrono(), NAMES = names(), S = SPLIT();
    const counts = {};
    for (const [, s] of list) for (const [ek, a] of Object.entries(s.ex)) if (a.some(filled)) counts[ek] = (counts[ek] || 0) + 1;
    const exs = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    const ws = weekStart(new Date()).getTime();
    const thisWeek = list.filter(([, s]) => parse(s.date) >= ws).length;
    const monthKey = today().slice(0, 7);
    const thisMonth = list.filter(([, s]) => s.date.startsWith(monthKey)).length;
    const totalSets = list.reduce((n, [, s]) => n + Object.values(s.ex).reduce((m, a) => m + a.filter(filled).length, 0), 0);
    // Weeks in a row with at least one workout, counting back from this week (or last week if none yet).
    const weeks = new Set(list.map(([, s]) => weekStart(parse(s.date)).getTime()));
    let streak = 0; const w = new Date(ws);
    if (!weeks.has(w.getTime())) w.setDate(w.getDate() - 7);
    while (weeks.has(w.getTime())) { streak++; w.setDate(w.getDate() - 7); }

    const prs = computePRs();
    const recent = [];
    for (const [k, s] of list.slice().reverse()) {
      for (const [ek, marks] of Object.entries(prs[k] || {})) marks.forEach((m, i) => { if (m) recent.push({ date: s.date, ek, m, set: s.ex[ek][i] }); });
      if (recent.length >= 6) break;
    }
    const stats = `<div class="stats">
      <div class="stat"><b>${thisWeek}</b><span>workouts this week</span></div>
      <div class="stat"><b>${streak}</b><span>${streak === 1 ? 'week' : 'weeks'} in a row</span></div>
      <div class="stat"><b>${thisMonth}</b><span>workouts this month</span></div>
      <div class="stat"><b>${totalSets}</b><span>sets logged, all time</span></div></div>`;

    // calendar
    const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + calOffset);
    const y = base.getFullYear(), mo = base.getMonth(), days = new Date(y, mo + 1, 0).getDate(), lead = (base.getDay() + 6) % 7;
    const byDate = {}; for (const [, s] of list) (byDate[s.date] = byDate[s.date] || []).push(s.day);
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<span></span>';
    let inMonth = 0;
    for (let d = 1; d <= days; d++) {
      const iso = `${y}-${pad(mo + 1)}-${pad(d)}`, did = byDate[iso];
      if (did) inMonth++;
      cells += did
        ? `<button type="button" class="cd on${iso === today() ? ' now' : ''}${calPick === iso ? ' sel' : ''}" data-cal="${iso}" aria-label="${esc(nice(iso))}: ${esc(did.map((x) => S[x] ? S[x].name : x).join(', '))}">${d}</button>`
        : `<span class="cd${iso === today() ? ' now' : ''}">${d}</span>`;
    }
    const picked = calPick && byDate[calPick] ? `<p class="muted">${esc(nice(calPick))}: ${esc(byDate[calPick].map((x) => S[x] ? S[x].name : x).join(', '))}</p>` : '';
    const cal = `<section class="card"><div class="calhead"><button type="button" class="btn" data-calnav="-1" aria-label="Previous month">‹</button>
      <h3>${esc(base.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))}</h3>
      <button type="button" class="btn" data-calnav="1" aria-label="Next month"${calOffset >= 0 ? ' disabled' : ''}>›</button></div>
      <div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<span class="dow">${x}</span>`).join('')}${cells}</div>
      <p class="muted">${inMonth} ${inMonth === 1 ? 'workout' : 'workouts'} this month</p>${picked}</section>`;

    // bodyweight
    const bodyDates = Object.keys(profile.body || {}).sort();
    const bodySeries = bodyDates.map((d) => ({ date: d, v: profile.body[d] }));
    const bLast = bodySeries[bodySeries.length - 1], bFirst = bodySeries[0];
    const bDelta = bLast && bFirst && bLast !== bFirst ? Math.round((bLast.v - bFirst.v) * 10) / 10 : null;
    const body = `<section class="card"><h3>Bodyweight</h3>
      <div class="field"><label for="bodyIn">Today's weight</label><span class="bodyin"><input id="bodyIn" type="number" inputmode="decimal" step="0.1" value="${esc((profile.body || {})[today()] ?? '')}" placeholder="${esc(bLast ? bLast.v : '')}"><span class="muted">lb</span></span></div>
      ${bLast ? `<div class="big">${bLast.v} <small>lb</small></div>${bDelta != null ? `<div class="muted">${bDelta >= 0 ? '+' : '−'}${Math.abs(bDelta)} lb since ${esc(short(bFirst.date))}</div>` : ''}<div class="chart small" id="bodyChart"></div>` : '<p class="muted">Log a morning weigh-in now and then to see the trend.</p>'}
    </section>`;

    let lift = '<section class="card"><h3>Lifts</h3><p class="muted">Log a workout and your charts show up here.</p></section>';
    let liftSeries = [], liftUnit = 'lb';
    if (!exs.includes(progEx)) progEx = exs[0] || null;
    if (progEx) {
      const bw = list.every(([, s]) => (s.ex[progEx] || []).every((x) => !num(x.w)));
      const m = bw ? 'reps' : metric;
      const byDay = new Map();
      for (const [, s] of list) {
        const a = (s.ex[progEx] || []).filter(filled); if (!a.length) continue;
        const v = m === 'reps' ? Math.max(...a.map((x) => num(x.r) || 0)) : m === 'e1rm' ? Math.max(...a.map(e1rm)) : Math.max(...a.map((x) => num(x.w) || 0));
        if (v > 0 && (!byDay.has(s.date) || byDay.get(s.date).v < v)) byDay.set(s.date, { date: s.date, v });
      }
      liftSeries = [...byDay.values()];
      const first = liftSeries[0], last = liftSeries[liftSeries.length - 1];
      liftUnit = m === 'reps' ? 'reps' : 'lb';
      const delta = first && last && first !== last ? Math.round(last.v - first.v) : null;
      let bestSet = null;
      for (const [, s] of list) for (const x of (s.ex[progEx] || []).filter(filled)) if (!bestSet || (bw ? (num(x.r) || 0) > (num(bestSet.x.r) || 0) : e1rm(x) > e1rm(bestSet.x))) bestSet = { x, date: s.date };
      const label = { e1rm: 'Estimated 1-rep max', top: 'Heaviest set', reps: 'Most reps in a set' }[m];
      lift = `<section class="card">
        <div class="pick"><select id="pickEx" aria-label="Exercise to chart">${exs.map((e) => `<option value="${e}"${e === progEx ? ' selected' : ''}>${esc(NAMES[e] || e)} (${counts[e]})</option>`).join('')}</select>
        ${bw ? '' : `<div class="seg" role="group" aria-label="What to chart"><button type="button" data-metric="e1rm" aria-pressed="${m === 'e1rm'}">Strength</button><button type="button" data-metric="top" aria-pressed="${m === 'top'}">Heaviest set</button></div>`}</div>
        <div class="muted">${label}</div>
        <div class="big">${last ? Math.round(last.v) : '–'} <small>${liftUnit}</small></div>
        ${delta != null ? `<div class="${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '+' : '−'}${Math.abs(delta)} ${liftUnit} since ${esc(short(first.date))}</div>` : '<div class="muted">Log it again to see the trend.</div>'}
        <div class="chart" id="chart"></div>
        ${bestSet ? `<div class="kv muted"><span>Best set ever</span><span>${esc(fmtSet(bestSet.x))} on ${esc(short(bestSet.date))}</span></div>` : ''}
        ${m === 'e1rm' ? '<p class="muted">Strength is an estimate of the most you could lift once, worked out from weight and reps, so heavier sets and extra reps both count.</p>' : ''}
      </section>`;
    }
    const prCard = `<section class="card"><h3>Recent PRs</h3>
      ${recent.length ? recent.slice(0, 6).map((r) => `<div class="kv"><span>${esc(NAMES[r.ek] || r.ek)} · ${esc(fmtSet(r.set))}</span><span class="muted">${r.m}, ${esc(short(r.date))}</span></div>`).join('') : '<p class="muted">PRs show up here as soon as you beat an earlier set.</p>'}</section>`;

    $('view').innerHTML = `<div class="head"><h2>Progress</h2></div>${stats}<a class="card banner" href="#/review"><b>Month in review</b><span>Workouts, PRs and biggest gains, month by month</span></a>${lift}${prCard}${cal}${body}`;
    drawChart('chart', liftSeries, liftUnit);
    drawChart('bodyChart', bodySeries, 'lb');
  }

  const chartROs = {};
  function drawChart(id, series, unit) {
    const el = $(id);
    if (chartROs[id]) { chartROs[id].disconnect(); delete chartROs[id]; }
    if (!el) return;
    const draw = () => {
      const W = el.clientWidth, H = el.clientHeight;
      if (!W || !series.length) { el.innerHTML = ''; return; }
      const m = { l: 40, r: 12, t: 12, b: 24 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
      let t0 = parse(series[0].date).getTime(), t1 = parse(series[series.length - 1].date).getTime();
      if (t0 === t1) { t0 -= 3 * 864e5; t1 += 3 * 864e5; }
      let v0 = Math.min(...series.map((p) => p.v)), v1 = Math.max(...series.map((p) => p.v));
      const padV = Math.max(unit === 'reps' ? 2 : 3, (v1 - v0) * 0.15); v0 = Math.max(0, v0 - padV); v1 += padV;
      const x = (d) => m.l + ((parse(d).getTime() - t0) / (t1 - t0)) * iw;
      const y = (v) => m.t + ih - ((v - v0) / (v1 - v0)) * ih;
      const ticks = [0, 1, 2, 3].map((i) => v0 + ((v1 - v0) * i) / 3);
      const xl = series.length > 1 ? [series[0], series[series.length - 1]] : [series[0]];
      const path = series.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
      const area = `${path}L${x(series[series.length - 1].date).toFixed(1)},${m.t + ih}L${x(series[0].date).toFixed(1)},${m.t + ih}Z`;
      el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Progress chart">
        <defs><linearGradient id="g-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--acc)" stop-opacity=".25"/><stop offset="1" stop-color="var(--acc)" stop-opacity="0"/></linearGradient></defs>
        ${ticks.map((v) => `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`).join('')}
        ${xl.map((p, i) => `<text x="${x(p.date)}" y="${H - 6}" text-anchor="${series.length > 1 ? (i ? 'end' : 'start') : 'middle'}">${esc(short(p.date))}</text>`).join('')}
        ${series.length > 1 ? `<path d="${area}" fill="url(#g-${id})"/><path d="${path}" fill="none" stroke="var(--acc)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
        ${series.length <= 40 ? series.map((p) => `<circle cx="${x(p.date)}" cy="${y(p.v)}" r="4.5" fill="var(--card)" stroke="var(--acc)" stroke-width="2.5"><title>${esc(short(p.date))}: ${p.v} ${unit}</title></circle>`).join('') : ''}
      </svg>`;
    };
    chartROs[id] = new ResizeObserver(draw); chartROs[id].observe(el);
  }

  // ---------- History ----------
  function renderHistory() {
    const list = chrono().reverse(), NAMES = names(), S = SPLIT();
    const prs = computePRs();
    $('view').innerHTML = '<div class="head"><h2>History</h2></div>' + (list.length ? list.map(([k, s]) => {
      const items = Object.entries(s.ex).filter(([, a]) => a.some(filled));
      const n = Object.values(prs[k] || {}).flat().filter(Boolean).length;
      return `<article class="card session"><div class="top"><h3>${esc(S[s.day] ? S[s.day].name : s.day)}</h3><span class="muted">${esc(nice(s.date))}</span></div>
        ${n ? `<div class="muted">${n} PR${n > 1 ? 's' : ''}</div>` : ''}
        <ul>${items.map(([ek, a]) => `<li><span>${esc(NAMES[ek] || ek)}</span><span>${esc(fmtSets(a.filter(filled)))}</span></li>`).join('')}</ul>
        <div class="tools"><button type="button" data-act="del" data-k="${esc(k)}">Delete</button></div></article>`;
    }).join('') : '<p class="empty">No workouts logged yet. Your sessions show up here.</p>');
  }

  // ---------- Settings ----------
  function renderSettings() {
    const n = chrono().length;
    $('view').innerHTML = `<div class="head"><h2>Settings</h2></div>
      <section class="card"><h3>Workouts</h3><p class="muted">Rename workouts, swap exercises, change sets or rep goals.</p>
        <div class="tools"><a class="btn main" href="#/edit">Edit workouts</a></div></section>
      ${syncCard()}
      <section class="card"><div class="field"><label for="restIn"><b>Rest timer</b><br><span class="muted">Seconds after each checked set</span></label>
        <input id="restIn" type="number" inputmode="numeric" min="15" max="600" step="15" value="${profile.rest}"></div></section>
      <section class="card"><h3>Backup</h3>
        <p class="muted">${sync.user ? `Workouts sync to ${esc(sync.user.name)} (${n} so far). A file backup is still a nice extra.` : `Workouts are saved on this phone only (${n} so far). Save a backup now and then, for example to Files or iCloud Drive, so nothing is lost if the phone is replaced.`}</p>
        <div class="tools"><button type="button" class="btn main" id="backup">Save a backup</button><button type="button" class="btn" id="restoreBtn">Restore a backup</button></div>
        <input type="file" id="restoreFile" accept="application/json,.json" hidden></section>
      <section class="card"><h3>Add to home screen</h3>
        <p class="muted">iPhone: open this page in Safari, tap Share, then "Add to Home Screen". Android: open it in Chrome, tap the ⋮ menu, then "Install app" or "Add to Home screen".</p></section>`;
  }

  // ---------- Edit workouts ----------
  function editable() { if (!profile.split) profile.split = clone(DEFAULT_SPLIT); return profile.split; }
  function renderEdit() {
    const S = SPLIT(), NAMES = names();
    const known = [...new Set(Object.values(NAMES))].sort();
    $('view').innerHTML = `<div class="head"><a class="back" href="#/settings">‹ Settings</a><h2>Edit workouts</h2>
      <p class="muted">Changes save as you go. Renaming an exercise keeps its history. Pick a name from the list to reuse an exercise from another day, so they share history.</p></div>
      <datalist id="exNames">${known.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
      ${ORDER.map((d) => `<section class="card edit" data-wd="${d}">
        <label class="ename"><span class="muted">Workout name${S[d].when ? ` (${esc(S[d].when)})` : ''}</span><input data-e="wname" value="${esc(S[d].name)}"></label>
        ${S[d].ex.map((e, i) => `<div class="erow" data-i="${i}">
          <input data-e="name" list="exNames" aria-label="Exercise name" placeholder="Exercise name" value="${esc(e[1])}">
          <label><input data-e="sets" type="number" inputmode="numeric" min="1" max="10" value="${e[2]}"><span>sets</span></label>
          <label><input data-e="goal" type="number" inputmode="numeric" min="1" max="50" value="${e[4] || GOAL}"><span>reps</span></label>
          <div class="emove"><button type="button" data-e="up" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button type="button" data-e="down" aria-label="Move down"${i < S[d].ex.length - 1 ? '' : ' disabled'}>↓</button><button type="button" data-e="del" aria-label="Remove ${esc(e[1])}">✕</button></div>
        </div>`).join('')}
        <div class="tools"><button type="button" data-e="add">+ Add exercise</button></div>
      </section>`).join('')}
      <section class="card"><h3>Start over</h3><p class="muted">Go back to the 7/28 split. Logged workouts are kept.</p>
        <div class="tools"><button type="button" class="btn" data-e="reset">${profile.split ? 'Reset to original split' : 'Using the original split'}</button></div></section>`;
  }
  function editClick(b) {
    const act = b.dataset.e, card = b.closest('[data-wd]');
    if (act === 'reset') {
      if (!profile.split) return;
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again to reset'; return; }
      profile.split = null; profileChanged(); render(); toast('Back to the original split'); return;
    }
    if (!card) return;
    const ex = editable()[card.dataset.wd].ex, row = b.closest('.erow'), i = row ? +row.dataset.i : -1;
    if (act === 'add') ex.push([`ex-${Date.now().toString(36)}`, '', 2, '', GOAL]);
    else if (act === 'up' && i > 0) [ex[i - 1], ex[i]] = [ex[i], ex[i - 1]];
    else if (act === 'down' && i < ex.length - 1) [ex[i + 1], ex[i]] = [ex[i], ex[i + 1]];
    else if (act === 'del') {
      if (ex.length <= 1) { toast('A workout needs at least one exercise'); return; }
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Sure?'; b.classList.add('sure'); return; }
      ex.splice(i, 1);
    } else return;
    profileChanged(); render();
    if (act === 'add') { const ins = document.querySelectorAll(`[data-wd="${card.dataset.wd}"] .erow input[data-e=name]`); ins[ins.length - 1].focus(); }
  }
  function editInput(inp, final) {
    const card = inp.closest('[data-wd]'); if (!card) return;
    const w = editable()[card.dataset.wd], f = inp.dataset.e;
    if (f === 'wname') { if (inp.value.trim()) w.name = inp.value.trim(); profileChanged(); return; }
    const row = inp.closest('.erow'), e = w.ex[+row.dataset.i];
    if (f === 'sets') { const v = num(inp.value); if (v >= 1 && v <= 10) e[2] = Math.round(v); }
    if (f === 'goal') { const v = num(inp.value); if (v >= 1 && v <= 50) e[4] = Math.round(v); }
    if (f === 'name') {
      const name = inp.value.trim(); if (!name) return;
      e[1] = name;
      if (final) {
        // A brand-new exercise named like an existing one takes over that one's id, so history is shared.
        const NAMES = names(), match = Object.keys(NAMES).find((id) => id !== e[0] && NAMES[id].toLowerCase() === name.toLowerCase());
        if (match && e[0].startsWith('ex-') && !Object.values(sessions).some((s) => s.ex && s.ex[e[0]])) e[0] = match;
        (profile.names = profile.names || {})[e[0]] = name;
      }
    }
    profileChanged();
  }

  // ---------- Month in review ----------
  const ymOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  const monthName = (ym) => parse(ym + '-01').toLocaleDateString(undefined, { month: 'long' });
  // The month the review is about: this month on its last day, last month during the first week.
  function dueReview() {
    const now = new Date(), tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
    if (tomorrow.getMonth() !== now.getMonth()) return ymOf(now);
    if (now.getDate() <= 7) { const p = new Date(now.getFullYear(), now.getMonth() - 1, 1); return ymOf(p); }
    return null;
  }
  function monthStats(ym) {
    const list = chrono(), prs = computePRs(), NAMES = names(), S = SPLIT();
    const inM = list.filter(([, s]) => s.date.startsWith(ym));
    let sets = 0, volume = 0, prCount = 0;
    const kinds = {};
    for (const [k, s] of inM) {
      kinds[s.day] = (kinds[s.day] || 0) + 1;
      for (const a of Object.values(s.ex)) for (const x of a.filter(filled)) { sets++; volume += (num(x.w) || 0) * (num(x.r) || 0); }
      prCount += Object.values(prs[k] || {}).flat().filter(Boolean).length;
    }
    // Biggest strength gains: best this month vs best before it.
    // With no earlier history, compare against her first session of the month instead.
    const before = {}, during = {}, first = {};
    for (const [, s] of list) {
      const early = s.date < ym + '-01', inMonth = s.date.startsWith(ym);
      if (!early && !inMonth) continue;
      for (const [ek, a] of Object.entries(s.ex)) {
        const best = Math.max(0, ...a.filter(filled).map(e1rm)); if (!best) continue;
        if (early) before[ek] = Math.max(before[ek] || 0, best);
        else { during[ek] = Math.max(during[ek] || 0, best); if (!(ek in first)) first[ek] = best; }
      }
    }
    for (const ek of Object.keys(during)) if (!before[ek]) before[ek] = first[ek];
    const gains = Object.keys(during).filter((ek) => before[ek] && during[ek] > before[ek])
      .map((ek) => ({ name: NAMES[ek] || ek, gain: Math.round(during[ek] - before[ek]) })).filter((g) => g.gain > 0)
      .sort((a, b) => b.gain - a.gain).slice(0, 3);
    const fav = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0];
    const bd = Object.keys(profile.body || {}).filter((d) => d.startsWith(ym)).sort();
    const bodyChange = bd.length > 1 ? Math.round((profile.body[bd[bd.length - 1]] - profile.body[bd[0]]) * 10) / 10 : null;
    const prevYm = ymOf(new Date(+ym.slice(0, 4), +ym.slice(5) - 2, 1));
    const prevCount = list.filter(([, s]) => s.date.startsWith(prevYm)).length;
    const note = NOTES.length ? NOTES[(+ym.slice(0, 4) * 12 + +ym.slice(5)) % NOTES.length] : '';
    return { ym, workouts: inM.length, sets, volume: Math.round(volume), prCount, gains, fav: fav ? `${S[fav[0]] ? S[fav[0]].name : fav[0]} (${fav[1]}×)` : null, bodyChange, prevCount, prevName: monthName(prevYm), note };
  }
  function reviewBody(r) {
    const diff = r.workouts - r.prevCount;
    return `<div class="stats">
        <div class="stat"><b>${r.workouts}</b><span>workouts${r.prevCount ? ` (${diff >= 0 ? '+' : '−'}${Math.abs(diff)} vs ${esc(r.prevName)})` : ''}</span></div>
        <div class="stat"><b>${r.prCount}</b><span>PRs</span></div>
        <div class="stat"><b>${r.sets}</b><span>sets</span></div>
        <div class="stat"><b>${r.volume >= 10000 ? (r.volume / 1000).toFixed(1) + 'k' : r.volume.toLocaleString()}</b><span>lb lifted in total</span></div></div>
      ${r.gains.length ? `<section class="card"><h3>Biggest gains</h3>${r.gains.map((g) => `<div class="kv"><span>${esc(g.name)}</span><span class="up">+${g.gain} lb</span></div>`).join('')}<p class="muted">Estimated 1-rep max: best this month compared with your best before it.</p></section>` : ''}
      <section class="card">${r.fav ? `<div class="kv"><span>Most-done workout</span><span>${esc(r.fav)}</span></div>` : ''}
        ${r.bodyChange != null ? `<div class="kv"><span>Bodyweight</span><span>${r.bodyChange >= 0 ? '+' : '−'}${Math.abs(r.bodyChange)} lb</span></div>` : ''}
        ${r.note ? `<p class="note">${esc(r.note)}</p><span class="muted">Cam</span>` : ''}</section>`;
  }
  let reviewYm = null;
  window.addEventListener('hashchange', () => { if (location.hash !== '#/review') reviewYm = null; });
  function renderReview() {
    const ym = reviewYm || dueReview() || ymOf(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1));
    reviewYm = ym;
    const r = monthStats(ym), cur = ymOf(new Date());
    $('view').innerHTML = `<div class="head"><a class="back" href="#/progress">‹ Progress</a>
      <div class="calhead"><button type="button" class="btn" data-rev="-1" aria-label="Previous month">‹</button><h2>${esc(monthName(ym))} in review</h2>
      <button type="button" class="btn" data-rev="1" aria-label="Next month"${ym >= cur ? ' disabled' : ''}>›</button></div></div>
      ${r.workouts ? reviewBody(r) : `<p class="empty">No workouts logged in ${esc(monthName(ym))}.</p>`}`;
    (profile.reviewSeen = profile.reviewSeen || {});
    if (ym === dueReview() && !profile.reviewSeen[ym]) { profile.reviewSeen[ym] = true; profileChanged(); }
  }
  function reviewBanner() {
    const ym = dueReview();
    if (!ym || (profile.reviewSeen || {})[ym]) return '';
    const r = monthStats(ym); if (!r.workouts) return '';
    return `<a class="card banner" href="#/review"><b>Your ${esc(monthName(ym))} in review is ready</b><span>${r.workouts} workouts · ${r.prCount} PRs${r.gains[0] ? ` · ${esc(r.gains[0].name)} +${r.gains[0].gain} lb` : ''}</span></a>`;
  }

  // ---------- render ----------
  function render() {
    for (const a of document.querySelectorAll('.tabbar a')) a.classList.toggle('on', a.dataset.tab === route || (route === 'edit' && a.dataset.tab === 'settings') || (route === 'review' && a.dataset.tab === 'progress'));
    const sub = BY_WEEKDAY[new Date().getDay()];
    $('sub').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) + (sub ? ` · ${SPLIT()[sub].name} day` : ' · Rest day');
    $('topbar').hidden = route !== 'today';
    renderChips();
    if (route === 'progress') renderProgress();
    else if (route === 'history') renderHistory();
    else if (route === 'settings') renderSettings();
    else if (route === 'edit') renderEdit();
    else if (route === 'review') renderReview();
    else renderToday();
  }

  // ---------- events ----------
  document.addEventListener('click', (e) => {
    const dayBtn = e.target.closest('[data-day]');
    if (dayBtn) { day = dayBtn.dataset.day; openEk = undefined; editI = null; if (route !== 'today') location.hash = '#/today'; else { render(); scrollTo(0, 0); } return; }
    const mb = e.target.closest('[data-metric]');
    if (mb) { metric = mb.dataset.metric; render(); return; }
    const cn = e.target.closest('[data-calnav]');
    if (cn) { calOffset = Math.min(0, calOffset + +cn.dataset.calnav); calPick = null; render(); return; }
    const rv = e.target.closest('[data-rev]');
    if (rv) { const [yy, mm] = reviewYm.split('-').map(Number); reviewYm = ymOf(new Date(yy, mm - 1 + +rv.dataset.rev, 1)); render(); return; }
    const cd = e.target.closest('[data-cal]');
    if (cd) { calPick = calPick === cd.dataset.cal ? null : cd.dataset.cal; render(); return; }
    const eb = e.target.closest('button[data-e]');
    if (eb) { editClick(eb); return; }
    if (e.target.id === 'backup') return backup();
    if (e.target.id === 'restoreBtn') return $('restoreFile').click();
    if (e.target.id === 'signIn') { window.liftsSync.signIn().catch((err) => toast(signInMsg(err))); return; }
    if (e.target.id === 'signOut') { window.liftsSync.signOut(); return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'del') {
      if (b.dataset.sure) { delete sessions[b.dataset.k]; changed(b.dataset.k); render(); toast('Workout deleted'); }
      else { b.dataset.sure = '1'; b.textContent = 'Tap again to delete'; }
      return;
    }
    const card = b.closest('.lift'); if (!card) return;
    const ek = card.dataset.ex, sess = sessionFor(day), k = keyFor(day), n = SPLIT()[day].ex.find((x) => x[0] === ek)[2];
    const sets = (sess.ex[ek] = sess.ex[ek] || []), d = drafts[ek];
    if (act === 'open') { editI = null; openEk = openEk === ek ? null : ek; render(); showOpen(); return; }
    if (act === 'hist') { openHist.has(ek) ? openHist.delete(ek) : openHist.add(ek); render(); return; }
    if (act === 'note') { if (openNote.has(ek)) openNote.delete(ek); else openNote.add(ek); render(); const t = document.querySelector('.noteedit textarea'); if (t) t.focus(); return; }
    if (act === 'minus' || act === 'plus') {
      const f = b.dataset.f, dir = act === 'plus' ? 1 : -1, v = Math.max(f === 'r' ? 1 : 0, Math.round((d[f] + dir * stepOf(f, d[f], dir)) * 100) / 100);
      d[f] = v; $('num-' + f).value = v; saveDrafts(); return;
    }
    if (act === 'tile') { const i = +b.dataset.i; editI = editI === i ? null : i; delete drafts[ek]; render(); return; }
    if (act === 'cancel') { editI = null; delete drafts[ek]; render(); return; }
    if (act === 'log') {
      if (Date.now() - lastTap < 450) return; // a double tap logs one set
      lastTap = Date.now();
      for (const inp of document.querySelectorAll('[data-num]')) {
        const v = num(inp.value), f = inp.dataset.num;
        if (v == null || v < (f === 'r' ? 1 : 0) || v > (f === 'r' ? 200 : 1500)) { toast(f === 'r' ? 'Check the reps, then log it' : 'Check the weight, then log it'); inp.focus(); lastTap = 0; return; }
        d[f] = f === 'r' ? Math.round(v) : v;
      }
      const i = d.i, fresh = editI == null;
      while (sets.length < i) sets.push({ w: '', r: '' });
      sets[i] = { w: d.w || '', r: d.r, d: true };
      const saved = changed(k); editI = null; delete drafts[ek]; saveDrafts();
      if (fresh) startTimer();
      const pr = ((computePRs()[k] || {})[ek] || [])[i];
      if (fresh && nextSet(ek, n) < 0) openEk = nextLift(ek);
      render(); showOpen();
      if (!openEk) scrollTo(0, 0);
      if (fresh && pr && saved) toast(`${pr}! ${pick(NOTES) || ''}`, 4500);
      return;
    }
    if (act === 'unset') {
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again to delete'; return; }
      sets.splice(editI, 1); editI = null; delete drafts[ek];
    } else if (act === 'add') { const c = planSets(ek, n); while (sets.length <= c) sets.push({ w: '', r: '' }); }
    else if (act === 'remove') { if (sets.length > n) sets.length -= 1; }
    changed(k); render(); showOpen();
  });

  let noteT = null;
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'restIn') { const v = num(t.value); if (v && v >= 10) { profile.rest = v; profileChanged(); } return; }
    if (t.id === 'pickEx' || t.id === 'bodyIn') return;
    if (t.dataset.note) {
      const ek = t.dataset.note, v = t.value;
      profile.notes = profile.notes || {};
      if (v.trim()) profile.notes[ek] = v; else delete profile.notes[ek];
      clearTimeout(noteT); noteT = setTimeout(profileChanged, 500);
      return;
    }
    if (t.dataset.e) { editInput(t, false); return; }
    if (t.dataset.num) { const d = drafts[openEk], v = num(t.value); if (d && v != null && v >= 0) { d[t.dataset.num] = v; saveDrafts(); } }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'pickEx') { progEx = t.value; render(); }
    if (t.id === 'restoreFile') restore(t.files[0]);
    if (t.dataset.e === 'name') { editInput(t, true); }
    if (t.id === 'bodyIn') {
      const v = num(t.value);
      profile.body = profile.body || {};
      if (v && v > 50 && v < 600) profile.body[today()] = v; else if (!t.value) delete profile.body[today()]; else { toast('That weight looks off'); return; }
      profileChanged(); render(); toast('Weight saved');
    }
  });

  // ---------- backup ----------
  async function backup() {
    const data = JSON.stringify({ app: 'kaitlyn-lifts', version: 2, saved: new Date().toISOString(), sessions, profile }, null, 1);
    const name = `lifts-backup-${today()}.json`;
    const file = new File([data], name, { type: 'application/json' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); toast('Backup ready'); return; }
    } catch (err) { if (err && err.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    toast('Backup saved');
  }
  function restore(f) {
    if (!f) return;
    f.text().then((t) => {
      const d = JSON.parse(t);
      if (!d || d.app !== 'kaitlyn-lifts' || typeof d.sessions !== 'object') throw new Error('bad');
      let added = 0;
      for (const [k, s] of Object.entries(d.sessions)) {
        if (!s || typeof s.date !== 'string' || typeof s.ex !== 'object') continue;
        if (!sessions[k] || (s.updated || 0) > (sessions[k].updated || 0)) { sessions[k] = { ...s, synced: false, updated: Date.now() }; added++; if (window.liftsSync) window.liftsSync.push(k); }
      }
      if (d.profile && typeof d.profile === 'object') { profile = { ...profile, ...d.profile }; profileChanged(); }
      save(); render(); toast(`Restored ${added} workout${added === 1 ? '' : 's'}`);
    }).catch(() => toast("That file isn't a Lifts backup"));
  }

  // ---------- rest timer ----------
  let tEnd = 0, tTick = null;
  function run() { clearInterval(tTick); tTick = setInterval(tick, 250); }
  function startTimer() { tEnd = Date.now() + (profile.rest || 90) * 1000; $('timer').classList.add('show'); tick(); run(); }
  function tick() {
    const left = Math.max(0, Math.round((tEnd - Date.now()) / 1000));
    $('tLeft').textContent = `${Math.floor(left / 60)}:${pad(left % 60)}`;
    if (!left) {
      clearInterval(tTick); tTick = null; $('tLeft').textContent = 'Go!';
      try { navigator.vibrate && navigator.vibrate(300); } catch {}
      setTimeout(() => { if (!tTick) $('timer').classList.remove('show'); }, 3000);
    }
  }
  $('tPlus').onclick = () => { tEnd = Math.max(tEnd, Date.now()) + 15000; run(); tick(); };
  $('tMinus').onclick = () => { tEnd -= 15000; tick(); };
  $('tSkip').onclick = () => { clearInterval(tTick); tTick = null; $('timer').classList.remove('show'); };

  let toastT = null;
  function toast(msg, ms = 2200) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms); }

  // A new day while the app sits open: jump to that day's workout.
  let lastDate = today();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && today() !== lastDate) { lastDate = today(); day = BY_WEEKDAY[new Date().getDay()] || 'rest'; openEk = undefined; editI = null; render(); }
  });

  // ---------- bridge for sync.js ----------
  const sync = { loaded: false, failed: false, user: null };
  const signInMsg = (e) => {
    const c = (e && e.code) || '';
    if (c === 'auth/unauthorized-domain') return "Sign-in isn't set up for this web address yet";
    if (c === 'auth/network-request-failed') return 'No connection. Try again with signal';
    return "Sign-in didn't work. Try again";
  };
  function syncCard() {
    if (!sync.loaded) return `<section class="card"><h3>Sync</h3><p class="muted">${sync.failed ? "Sync couldn't load. Check the connection and reopen the app." : 'Loading sync…'}</p></section>`;
    if (!sync.user) return `<section class="card"><h3>Sync</h3><p class="muted">Sign in with Google to save every workout to your account. They'll be safe if the phone is lost, and they show up on any device you sign in on.</p>
      <div class="tools"><button type="button" class="btn main" id="signIn">Sign in with Google</button></div></section>`;
    return `<section class="card"><h3>Sync</h3><div class="kv"><span>Signed in as <b>${esc(sync.user.name)}</b></span></div>
      <p class="muted">${sync.user.confirmed ? (sync.user.pending ? 'Saving…' : 'Everything is synced.') : 'Connecting…'} Workouts logged with no signal sync when you're back online.</p>
      <div class="tools"><button type="button" class="btn" id="signOut">Sign out</button></div></section>`;
  }
  function syncLine() {
    if (!sync.loaded || route !== 'today') return '';
    if (!sync.user) return '<a class="syncline" href="#/settings">Saved on this phone only. Sign in to sync</a>';
    return `<span class="syncline ok">${sync.user.confirmed && !sync.user.pending ? 'Synced' : 'Saving…'}</span>`;
  }
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'); };
  window.liftsApp = {
    get: (k) => sessions[k],
    hasData,
    getProfile: () => profile,
    syncReady() { sync.loaded = true; if (route === 'settings') render(); },
    syncError(e) { if (e && e.code === 'permission-denied') toast("Sync isn't allowed for this account"); },
    syncState(u) {
      if (!u && sync.user) { for (const s of Object.values(sessions)) delete s.synced; save(); }
      sync.user = u;
      const el = document.querySelector('.syncline');
      if (route === 'settings' || (route === 'today' && !typing())) render();
      else if (el) el.outerHTML = syncLine();
    },
    // Cloud profile arrives. Newest edit wins. Returns true if ours is newer and should be uploaded.
    applyProfile(remote) {
      if (!remote) return (profile.updated || 0) > 0;
      if ((remote.updated || 0) > (profile.updated || 0)) {
        profile = { rest: 90, notes: {}, names: {}, body: {}, split: null, ...remote };
        try { localStorage.setItem(LS_PROFILE, JSON.stringify(profile)); } catch {}
        if (!typing()) render();
        return false;
      }
      return (profile.updated || 0) > (remote.updated || 0);
    },
    // Merge the cloud copy in. Newest edit wins. Returns keys that should be uploaded.
    applyRemote(remote, confirmed) {
      const push = [], busy = (k) => window.liftsSync && window.liftsSync.busy(k);
      let dirty = false;
      for (const [k, r] of Object.entries(remote)) {
        if (busy(k) || !r || typeof r.date !== 'string' || typeof r.ex !== 'object') continue;
        const l = sessions[k];
        if (!l || (r.updated || 0) > (l.updated || 0)) { sessions[k] = { ...r, synced: true }; dirty = true; }
        else if ((l.updated || 0) > (r.updated || 0)) push.push(k);
        else if (!l.synced) { l.synced = true; dirty = true; }
      }
      if (confirmed) {
        for (const [k, l] of Object.entries(sessions)) {
          if (k in remote || busy(k)) continue;
          if (l.synced) { delete sessions[k]; dirty = true; } // deleted on another device
          else if (hasData(l)) push.push(k);
        }
      }
      if (dirty) { save(); if (!typing()) render(); }
      return push;
    },
  };
  setTimeout(() => { if (!sync.loaded) { sync.failed = true; if (route === 'settings') render(); } }, 15000);

  readHash(); render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
