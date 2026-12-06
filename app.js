// Kaitlyn's Lifts: today's workout, set logging, progress charts, history, backups.
// All data stays on this phone (localStorage). Settings has backup and restore.
(() => {
  const SPLIT = window.SPLIT, ORDER = window.ORDER, BY_WEEKDAY = window.BY_WEEKDAY;
  const LS = 'kaitlyn-lifts-v1', LS_SET = 'kaitlyn-lifts-settings';
  const NAMES = {};
  for (const d of ORDER) for (const e of SPLIT[d].ex) NAMES[e[0]] = NAMES[e[0]] || e[1];

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const nice = (iso) => parse(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const short = (iso) => parse(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const num = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);

  // ---------- data ----------
  let sessions = {};
  try { sessions = JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch { sessions = {}; }
  let settings = { rest: 90 };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(LS_SET) || '{}')); } catch {}
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(sessions)); } catch { toast("Couldn't save. Is storage full?"); } };
  // Every local change to one workout goes through here so it also syncs when signed in.
  function changed(k) {
    if (sessions[k]) sessions[k].updated = Date.now();
    save();
    if (window.liftsSync) window.liftsSync.push(k);
  }
  const saveSettings = () => { try { localStorage.setItem(LS_SET, JSON.stringify(settings)); } catch {} };
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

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
  const fmtSet = (s) => `${num(s.w) != null ? s.w : 'BW'}×${num(s.r) != null ? s.r : '–'}`;
  // Estimated one-rep max (Epley), the same measure ProgOVLD charts.
  const e1rm = (s) => { const w = num(s.w), r = num(s.r); return w == null || r == null || r < 1 ? 0 : r === 1 ? w : w * (1 + Math.min(r, 15) / 30); };

  // PRs: a set beats every earlier set of that exercise on weight, or on reps at that weight or heavier.
  function computePRs() {
    const prior = {}, out = {};
    for (const [k, s] of chrono()) {
      for (const [ek, sets] of Object.entries(s.ex)) {
        const p = prior[ek] = prior[ek] || [];
        const marks = (out[k] = out[k] || {})[ek] = [];
        sets.forEach((set, i) => {
          const w = num(set.w) ?? 0, r = num(set.r);
          if (!filled(set) || r == null || r < 1) return;
          if (p.length) {
            const heaviest = Math.max(...p.map((x) => x.w));
            const best = Math.max(0, ...p.filter((x) => x.w >= w).map((x) => x.r));
            if (w > heaviest && w > 0) marks[i] = 'Weight PR';
            else if (r > best) marks[i] = 'Rep PR';
          }
          p.push({ w, r });
        });
      }
    }
    return out;
  }

  // ---------- routing ----------
  let route = 'today', day = BY_WEEKDAY[new Date().getDay()] || 'rest';
  const openHist = new Set();
  function readHash() {
    const h = location.hash.replace(/^#\/?/, '');
    route = ['today', 'progress', 'history', 'settings'].includes(h) ? h : 'today';
  }
  window.addEventListener('hashchange', () => { readHash(); render(); scrollTo(0, 0); });

  // ---------- views ----------
  function renderChips() {
    const c = $('chips');
    if (route !== 'today') { c.innerHTML = ''; return; }
    c.innerHTML = ORDER.map((d) => `<button type="button" data-day="${d}" aria-pressed="${day === d}">${esc(SPLIT[d].name)}${SPLIT[d].tag ? `<span class="tag">${esc(SPLIT[d].tag)}</span>` : ''}</button>`).join('');
    const on = c.querySelector('[aria-pressed=true]');
    // Bring the chosen day into view only if it's cut off, measured against the chip row itself.
    if (on) {
      const cr = c.getBoundingClientRect(), r = on.getBoundingClientRect();
      if (r.left < cr.left || r.right > cr.right) c.scrollLeft += r.left - cr.left - (cr.width - r.width) / 2;
    }
  }

  function renderToday() {
    if (day === 'rest') return renderRest();
    const plan = SPLIT[day], sess = sessionFor(day), k = keyFor(day);
    const prs = (computePRs()[k]) || {};
    let total = 0, done = 0;
    const cards = plan.ex.map(([ek, name, n, focus]) => {
      const sets = sess.ex[ek] || [];
      const count = Math.max(n, sets.length);
      const hist = past(ek, k), last = hist[0];
      let rows = '';
      for (let i = 0; i < count; i++) {
        const s = sets[i] || {};
        const l = (last && (last.sets[i] || last.sets[last.sets.length - 1])) || {};
        total++; if (s.d) done++;
        const pr = prs[ek] && prs[ek][i];
        rows += `<div class="row${s.d ? ' on' : ''}" data-ex="${ek}" data-i="${i}">
          ${pr ? `<span class="pr">${pr}</span>` : ''}
          <span class="n">${i + 1}</span>
          <label><input inputmode="decimal" data-f="w" aria-label="${esc(name)} set ${i + 1} weight" placeholder="${esc(l.w ?? '')}" value="${esc(s.w ?? '')}"><span>lb</span></label>
          <label><input inputmode="numeric" data-f="r" aria-label="${esc(name)} set ${i + 1} reps" placeholder="${esc(l.r ?? '')}" value="${esc(s.r ?? '')}"><span>reps</span></label>
          <button type="button" class="chk" data-act="done" aria-label="Set ${i + 1} done" aria-pressed="${!!s.d}"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>
        </div>`;
      }
      const histHtml = openHist.has(ek) ? `<div class="hist">${hist.length ? hist.slice(0, 6).map((h) => `<div><span>${esc(nice(h.date))}</span><span>${esc(h.sets.map(fmtSet).join(', '))}</span></div>`).join('') : '<div><span>No history yet. It fills in as you log.</span></div>'}</div>` : '';
      return `<section class="card" data-ex="${ek}">
        <h3>${esc(name)}</h3><div class="focus">${esc(focus)} · ${n} ${n === 1 ? 'set' : 'sets'}</div>
        <div class="last">${last ? `Last time (${esc(nice(last.date))}): <b>${esc(last.sets.map(fmtSet).join(', '))}</b>` : 'First time logging this one. Pick a weight that feels solid.'}</div>
        ${rows}
        <div class="tools">
          ${last ? '<button type="button" data-act="copy">Use last time</button>' : ''}
          <button type="button" data-act="add">+ Set</button>
          ${count > n ? '<button type="button" data-act="remove">− Set</button>' : ''}
          <button type="button" data-act="hist" aria-expanded="${openHist.has(ek)}">${openHist.has(ek) ? 'Hide history' : 'History'}</button>
        </div>${histHtml}
      </section>`;
    }).join('');
    const pct = total ? Math.round((done / total) * 100) : 0;
    const prCount = Object.values(prs).flat().filter(Boolean).length;
    $('view').innerHTML = `<div class="head"><h2>${esc(plan.name)}</h2><div class="muted">${plan.alt ? 'Alternate upper body day' : esc(nice(today()))}${plan.tag ? ` · ${esc(plan.tag)}` : ''} · ${plan.ex.length} exercises</div>
      <div class="meter"><i style="width:${pct}%"></i></div><div class="muted">${done} of ${total} sets done${prCount ? ` · ${prCount} PR${prCount > 1 ? 's' : ''} today` : ''}</div>${syncLine()}</div>
      ${done && done === total ? '<div class="yay">All sets done. Great work, Kaitlyn!</div>' : ''}
      ${cards}`;
  }

  function renderRest() {
    const wd = new Date().getDay();
    const next = [1, 2, 3, 4, 5, 6].map((o) => BY_WEEKDAY[(wd + o) % 7]).find(Boolean);
    $('view').innerHTML = `<div class="rest"><h2>Rest day</h2><p class="muted">Recovery is where the gains happen. Next up: ${esc(SPLIT[next].name)} on ${SPLIT[next].when}.</p>
      <p>Want to train anyway? Pick a workout above, or try the alternate day.</p><button type="button" class="btn main" data-day="upper">Start Upper</button></div>`;
  }

  // Progress
  let progEx = null, metric = 'e1rm';
  function weekStart(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function renderProgress() {
    const list = chrono();
    const counts = {};
    for (const [, s] of list) for (const [ek, a] of Object.entries(s.ex)) if (a.some(filled)) counts[ek] = (counts[ek] || 0) + 1;
    const exs = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    const ws = weekStart(new Date()).getTime();
    const thisWeek = new Set(list.filter(([, s]) => parse(s.date) >= ws).map(([, s]) => s.date + s.day)).size;
    const monthKey = today().slice(0, 7);
    const thisMonth = list.filter(([, s]) => s.date.startsWith(monthKey)).length;
    const totalSets = list.reduce((n, [, s]) => n + Object.values(s.ex).reduce((m, a) => m + a.filter(filled).length, 0), 0);
    // Weeks in a row with at least one workout, counting back from this week (or last week if none yet).
    const weeks = new Set(list.map(([, s]) => weekStart(parse(s.date)).getTime()));
    let streak = 0, w = new Date(ws);
    if (!weeks.has(w.getTime())) w.setDate(w.getDate() - 7);
    while (weeks.has(w.getTime())) { streak++; w.setDate(w.getDate() - 7); }

    const prs = computePRs();
    const recent = [];
    for (const [k, s] of list.slice().reverse()) {
      for (const [ek, marks] of Object.entries(prs[k] || {})) marks.forEach((m, i) => { if (m) recent.push({ date: s.date, ek, m, set: s.ex[ek][i] }); });
      if (recent.length >= 6) break;
    }

    if (!exs.includes(progEx)) progEx = exs[0] || null;
    const stats = `<div class="stats">
      <div class="stat"><b>${thisWeek}</b><span>workouts this week</span></div>
      <div class="stat"><b>${streak}</b><span>${streak === 1 ? 'week' : 'weeks'} in a row</span></div>
      <div class="stat"><b>${thisMonth}</b><span>workouts this month</span></div>
      <div class="stat"><b>${totalSets}</b><span>sets logged, all time</span></div></div>`;
    if (!progEx) {
      $('view').innerHTML = `<div class="head"><h2>Progress</h2></div>${stats}<p class="empty">Log a workout and your charts show up here.</p>`;
      return;
    }
    const bw = list.every(([, s]) => (s.ex[progEx] || []).every((x) => !num(x.w)));
    const m = bw ? 'reps' : metric;
    const pts = list.filter(([, s]) => (s.ex[progEx] || []).some(filled)).map(([, s]) => {
      const a = s.ex[progEx].filter(filled);
      const v = m === 'reps' ? Math.max(...a.map((x) => num(x.r) || 0)) : m === 'e1rm' ? Math.max(...a.map(e1rm)) : Math.max(...a.map((x) => num(x.w) || 0));
      return { date: s.date, v };
    }).filter((p) => p.v > 0);
    // one point per day: that day's best
    const byDay = new Map(); for (const p of pts) if (!byDay.has(p.date) || byDay.get(p.date).v < p.v) byDay.set(p.date, p);
    const series = [...byDay.values()];
    const first = series[0], last = series[series.length - 1];
    const unit = m === 'reps' ? 'reps' : 'lb';
    const delta = first && last && first !== last ? Math.round(last.v - first.v) : null;
    let bestSet = null;
    for (const [, s] of list) for (const x of (s.ex[progEx] || []).filter(filled)) if (!bestSet || e1rm(x) > e1rm(bestSet.x) || (bw && (num(x.r) || 0) > (num(bestSet.x.r) || 0))) bestSet = { x, date: s.date };
    const label = { e1rm: 'Estimated 1-rep max', top: 'Heaviest set', reps: 'Most reps in a set' }[m];

    $('view').innerHTML = `<div class="head"><h2>Progress</h2></div>${stats}
      <section class="card">
        <div class="pick"><select id="pickEx" aria-label="Exercise to chart">${exs.map((e) => `<option value="${e}"${e === progEx ? ' selected' : ''}>${esc(NAMES[e] || e)} (${counts[e]})</option>`).join('')}</select>
        ${bw ? '' : `<div class="seg" role="group" aria-label="What to chart"><button type="button" data-metric="e1rm" aria-pressed="${m === 'e1rm'}">Strength</button><button type="button" data-metric="top" aria-pressed="${m === 'top'}">Heaviest set</button></div>`}</div>
        <div class="muted">${label}</div>
        <div class="big">${last ? Math.round(last.v) : '–'} <small>${unit}</small></div>
        ${delta != null ? `<div class="${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '+' : '−'}${Math.abs(delta)} ${unit} since ${esc(short(first.date))}</div>` : '<div class="muted">Log it again to see the trend.</div>'}
        <div class="chart" id="chart"></div>
        ${bestSet ? `<div class="kv muted"><span>Best set ever</span><span>${esc(fmtSet(bestSet.x))} on ${esc(short(bestSet.date))}</span></div>` : ''}
        ${m === 'e1rm' ? '<p class="muted">Strength is an estimate of the most she could lift once, worked out from weight and reps, so heavier sets and extra reps both count.</p>' : ''}
      </section>
      <section class="card"><h3>Recent PRs</h3>
        ${recent.length ? recent.slice(0, 6).map((r) => `<div class="kv"><span>${esc(NAMES[r.ek] || r.ek)} · ${esc(fmtSet(r.set))}</span><span class="muted">${r.m}, ${esc(short(r.date))}</span></div>`).join('') : '<p class="muted">PRs show up here as soon as she beats an earlier set.</p>'}
      </section>`;
    drawChart(series, unit);
  }

  let chartRO = null;
  function drawChart(series, unit) {
    const el = $('chart'); if (!el) return;
    if (chartRO) chartRO.disconnect();
    const draw = () => {
      const W = el.clientWidth, H = el.clientHeight;
      if (!W) return;
      if (!series.length) { el.innerHTML = ''; return; }
      const m = { l: 40, r: 12, t: 12, b: 24 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
      let t0 = parse(series[0].date).getTime(), t1 = parse(series[series.length - 1].date).getTime();
      if (t0 === t1) { t0 -= 3 * 864e5; t1 += 3 * 864e5; }
      let v0 = Math.min(...series.map((p) => p.v)), v1 = Math.max(...series.map((p) => p.v));
      const padV = Math.max(unit === 'reps' ? 2 : 5, (v1 - v0) * 0.15); v0 = Math.max(0, v0 - padV); v1 += padV;
      const x = (d) => m.l + ((parse(d).getTime() - t0) / (t1 - t0)) * iw;
      const y = (v) => m.t + ih - ((v - v0) / (v1 - v0)) * ih;
      const ticks = [0, 1, 2, 3].map((i) => v0 + ((v1 - v0) * i) / 3);
      const xl = series.length > 1 ? [series[0], series[series.length - 1]] : [series[0]];
      const path = series.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
      const area = `${path}L${x(series[series.length - 1].date).toFixed(1)},${m.t + ih}L${x(series[0].date).toFixed(1)},${m.t + ih}Z`;
      el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Progress chart">
        <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--acc)" stop-opacity=".25"/><stop offset="1" stop-color="var(--acc)" stop-opacity="0"/></linearGradient></defs>
        ${ticks.map((v) => `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`).join('')}
        ${xl.map((p, i) => `<text x="${x(p.date)}" y="${H - 6}" text-anchor="${series.length > 1 ? (i ? 'end' : 'start') : 'middle'}">${esc(short(p.date))}</text>`).join('')}
        ${series.length > 1 ? `<path d="${area}" fill="url(#g)"/><path d="${path}" fill="none" stroke="var(--acc)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
        ${series.map((p) => `<circle cx="${x(p.date)}" cy="${y(p.v)}" r="4.5" fill="var(--card)" stroke="var(--acc)" stroke-width="2.5"><title>${esc(short(p.date))}: ${Math.round(p.v)} ${unit}</title></circle>`).join('')}
      </svg>`;
    };
    chartRO = new ResizeObserver(draw); chartRO.observe(el);
  }

  function renderHistory() {
    const list = chrono().reverse();
    const prs = computePRs();
    $('view').innerHTML = '<div class="head"><h2>History</h2></div>' + (list.length ? list.map(([k, s]) => {
      const items = Object.entries(s.ex).filter(([, a]) => a.some(filled));
      const n = Object.values(prs[k] || {}).flat().filter(Boolean).length;
      return `<article class="card session"><div class="top"><h3>${esc(SPLIT[s.day] ? SPLIT[s.day].name : s.day)}</h3><span class="muted">${esc(nice(s.date))}</span></div>
        ${n ? `<div class="muted">${n} PR${n > 1 ? 's' : ''}</div>` : ''}
        <ul>${items.map(([ek, a]) => `<li><span>${esc(NAMES[ek] || ek)}</span><span>${esc(a.filter(filled).map(fmtSet).join(', '))}</span></li>`).join('')}</ul>
        <div class="tools"><button type="button" data-act="del" data-k="${esc(k)}">Delete</button></div></article>`;
    }).join('') : '<p class="empty">No workouts logged yet. Your sessions show up here.</p>');
  }

  function renderSettings() {
    const n = chrono().length;
    $('view').innerHTML = `<div class="head"><h2>Settings</h2></div>
      <section class="card"><div class="field"><label for="restIn"><b>Rest timer</b><br><span class="muted">Seconds after each checked set</span></label>
        <input id="restIn" type="number" inputmode="numeric" min="15" max="600" step="15" value="${settings.rest}"></div></section>
      ${syncCard()}
      <section class="card"><h3>Backup</h3>
        <p class="muted">${sync.user ? `Workouts sync to ${esc(sync.user.name)} (${n} so far). A file backup is still a nice extra.` : `Workouts are saved on this phone only (${n} so far).`} Save a backup now and then, for example to Files or iCloud Drive, so nothing is lost if the phone is replaced.</p>
        <div class="tools"><button type="button" class="btn main" id="backup">Save a backup</button><button type="button" class="btn" id="restoreBtn">Restore a backup</button></div>
        <input type="file" id="restoreFile" accept="application/json,.json" hidden></section>
      <section class="card"><h3>Add to home screen</h3>
        <p class="muted">iPhone: open this page in Safari, tap Share, then "Add to Home Screen". Android: open it in Chrome, tap the ⋮ menu, then "Install app" or "Add to Home screen".</p></section>`;
  }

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

  function render() {
    for (const a of document.querySelectorAll('.tabbar a')) a.classList.toggle('on', a.dataset.tab === route);
    const sub = BY_WEEKDAY[new Date().getDay()];
    $('sub').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) + (sub ? ` · ${SPLIT[sub].name} day` : ' · Rest day');
    renderChips();
    if (route === 'progress') renderProgress();
    else if (route === 'history') renderHistory();
    else if (route === 'settings') renderSettings();
    else renderToday();
  }

  // ---------- events ----------
  document.addEventListener('click', (e) => {
    const dayBtn = e.target.closest('[data-day]');
    if (dayBtn) { day = dayBtn.dataset.day; if (route !== 'today') location.hash = '#/today'; else { render(); scrollTo(0, 0); } return; }
    const mb = e.target.closest('[data-metric]');
    if (mb) { metric = mb.dataset.metric; render(); return; }
    if (e.target.id === 'backup') return backup();
    if (e.target.id === 'signIn') { window.liftsSync.signIn().catch((err) => toast(signInMsg(err))); return; }
    if (e.target.id === 'signOut') { window.liftsSync.signOut(); return; }
    if (e.target.id === 'restoreBtn') return $('restoreFile').click();
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'del') {
      if (b.dataset.sure) { delete sessions[b.dataset.k]; changed(b.dataset.k); render(); toast('Workout deleted'); }
      else { b.dataset.sure = '1'; b.textContent = 'Tap again to delete'; }
      return;
    }
    const card = b.closest('.card[data-ex]'); if (!card) return;
    const ek = card.dataset.ex, sess = sessionFor(day), k = keyFor(day);
    const n = SPLIT[day].ex.find((x) => x[0] === ek)[2];
    const sets = (sess.ex[ek] = sess.ex[ek] || []);
    if (act === 'done') {
      const row = b.closest('.row'), i = +row.dataset.i;
      while (sets.length <= i) sets.push({ w: '', r: '' });
      for (const inp of row.querySelectorAll('input')) if (!inp.value && inp.placeholder) sets[i][inp.dataset.f] = inp.placeholder;
      sets[i].d = !sets[i].d;
      if (sets[i].d) startTimer();
    } else if (act === 'copy') {
      past(ek, k)[0].sets.forEach((s, i) => { sets[i] = { ...(sets[i] || {}), w: s.w ?? '', r: s.r ?? '' }; });
    } else if (act === 'add') {
      const c = Math.max(n, sets.length);
      while (sets.length < c) sets.push({ w: '', r: '' });
      sets.push({ w: sets[c - 1].w ?? '', r: '' });
    } else if (act === 'remove') {
      if (sets.length > n) sets.length -= 1;
    } else if (act === 'hist') {
      openHist.has(ek) ? openHist.delete(ek) : openHist.add(ek); render(); return;
    }
    changed(k); render();
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'restIn') { const v = num(e.target.value); if (v && v >= 10) { settings.rest = v; saveSettings(); } return; }
    if (e.target.id === 'pickEx') return;
    const inp = e.target.closest('.row input'); if (!inp) return;
    const row = inp.closest('.row'), ek = row.dataset.ex, i = +row.dataset.i;
    const sess = sessionFor(day), sets = (sess.ex[ek] = sess.ex[ek] || []);
    while (sets.length <= i) sets.push({ w: '', r: '' });
    sets[i][inp.dataset.f] = inp.value.trim();
    changed(keyFor(day));
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'pickEx') { progEx = e.target.value; render(); }
    if (e.target.id === 'restoreFile') restore(e.target.files[0]);
  });

  // ---------- backup ----------
  async function backup() {
    const data = JSON.stringify({ app: 'kaitlyn-lifts', version: 1, saved: new Date().toISOString(), sessions, settings }, null, 1);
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
      save(); render(); toast(`Restored ${added} workout${added === 1 ? '' : 's'}`);
    }).catch(() => toast("That file isn't a Lifts backup"));
  }

  // ---------- rest timer ----------
  let tEnd = 0, tTick = null;
  function run() { clearInterval(tTick); tTick = setInterval(tick, 250); }
  function startTimer() { tEnd = Date.now() + settings.rest * 1000; $('timer').classList.add('show'); tick(); run(); }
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
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2200); }

  // A new day while the app sits open: jump to that day's workout.
  let lastDate = today();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && today() !== lastDate) { lastDate = today(); day = BY_WEEKDAY[new Date().getDay()] || 'rest'; render(); }
  });

  // ---------- bridge for sync.js ----------
  const sync = { loaded: false, failed: false, user: null };
  const signInMsg = (e) => {
    const c = (e && e.code) || '';
    if (c === 'auth/unauthorized-domain') return "Sign-in isn't set up for this web address yet";
    if (c === 'auth/network-request-failed') return 'No connection. Try again with signal';
    return "Sign-in didn't work. Try again";
  };
  const typing = () => { const a = document.activeElement; return a && a.tagName === 'INPUT'; };
  window.liftsApp = {
    get: (k) => sessions[k],
    hasData,
    syncReady() { sync.loaded = true; if (route === 'settings') render(); },
    syncError(e) { if (e && e.code === 'permission-denied') toast("Sync isn't allowed for this account"); },
    syncState(u) {
      if (!u && sync.user) { for (const s of Object.values(sessions)) delete s.synced; save(); }
      sync.user = u;
      const el = document.querySelector('.syncline');
      if (route === 'settings' || (route === 'today' && !typing())) render();
      else if (el) el.outerHTML = syncLine();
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
