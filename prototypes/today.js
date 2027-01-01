// Pieces that build.py puts into the prototype's app.js.
/*HEAD*/
  const mem = { 'kaitlyn-lifts-v1': JSON.stringify(window.SAMPLE.sessions), 'kaitlyn-lifts-profile': JSON.stringify(window.SAMPLE.profile) };
  const localStorage = { getItem: (k) => mem[k] || null, setItem: (k, v) => { mem[k] = v; } };
  window.liftsSync = { push() {}, pushProfile() {}, busy: () => false, signOut() { toast('Signing out works in the real app, not in this prototype'); } };
  let hash = '#/today', look = 'raspberry';
  function go(h) { hash = h; if (h !== '#/review') reviewYm = null; readHash(); render(); $('scroller').scrollTop = 0; if (route === 'today') showOpen(); }
/*END*/
/*TODAY*/
  // ---------- one lift open at a time ----------
  let openEk, editI = null, lastTap = 0;
  const drafts = {};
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
    const before = sets.slice(0, i).filter((s) => s && s.d).pop(), l = last && (last.sets[i] || last.sets[last.sets.length - 1]);
    return { w: before ? num(before.w) || 0 : sug ? sug.to : l ? num(l.w) || 0 : 0, r: (l && num(l.r)) || (before && num(before.r)) || goal };
  }
  const stepOf = (f, v, dir) => f === 'r' ? 1 : (dir < 0 ? v <= 30 : v < 30) ? 2.5 : 5;
  const wheelVals = {};
  function control(f, v, label) {
    const unit = f === 'w' ? 'lb' : 'reps';
    if (window.LOOKS[look].control === 'step') return `<div class="num"><span class="lab" id="lab-${f}">${label}</span><div class="step">
      <button type="button" data-act="minus" data-f="${f}" aria-label="Less ${label.toLowerCase()}">−</button>
      <input id="num-${f}" data-num="${f}" inputmode="${f === 'w' ? 'decimal' : 'numeric'}" aria-labelledby="lab-${f}" value="${v}" autocomplete="off">
      <button type="button" data-act="plus" data-f="${f}" aria-label="More ${label.toLowerCase()}">+</button></div></div>`;
    const vals = f === 'w' ? Array.from({ length: 201 }, (_, i) => i * 2.5) : Array.from({ length: 50 }, (_, i) => i + 1);
    if (!vals.includes(v)) { vals.push(v); vals.sort((a, b) => a - b); }
    wheelVals[f] = vals;
    return `<div class="num"><span class="lab">${label}</span><div class="wheelbox"><div class="wheel" data-wheel="${f}" tabindex="0" role="spinbutton" aria-label="${label}" aria-valuenow="${v}" aria-valuetext="${v} ${unit}">${vals.map((x) => `<div${x === v ? ' class="cur"' : ''}>${x}</div>`).join('')}</div></div></div>`;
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
        <p class="last">${last ? `Last time ${esc(fmtSets(last.sets))}, ${esc(short(last.date))}${sug && !logged.length ? `. You hit ${goal} on every set, so <b>try ${sug.to} lb</b>.` : ''}` : 'First time logging this one. Pick a weight that feels solid.'}</p>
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
    $('view').innerHTML = `<div class="prog">${window.LOOKS[look].prog(done, total)}<p>${done} of ${total} sets done${prCount ? `, ${prCount} PR${prCount > 1 ? 's' : ''} today` : ''}</p></div>
      ${fin ? `<div class="yay"><b>All sets done!</b>${sess.note ? `<p>${esc(sess.note)}</p><span>Cam</span>` : ''}</div>` : ''}
      <div class="lifts">${lifts}</div>${reviewBanner()}`;
    for (const w of document.querySelectorAll('.wheel')) {
      const f = w.dataset.wheel, ek = openEk, d = drafts[ek], sync = () => {
        const j = Math.max(0, Math.min(wheelVals[f].length - 1, Math.round(w.scrollTop / 44))), v = wheelVals[f][j];
        if (d[f] === v && w.children[j].className) return;
        d[f] = v; w.querySelector('.cur')?.classList.remove('cur'); w.children[j].className = 'cur';
        w.setAttribute('aria-valuenow', v); w.setAttribute('aria-valuetext', `${v} ${f === 'w' ? 'lb' : 'reps'}`);
      };
      w.scrollTop = wheelVals[f].indexOf(d[f]) * 44;
      w.addEventListener('scroll', sync, { passive: true });
      w.syncNow = sync;
      w.addEventListener('click', (e) => { const j = [...w.children].indexOf(e.target); if (j >= 0) w.scrollTo({ top: j * 44, behavior: 'smooth' }); });
      w.addEventListener('keydown', (e) => { const m = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (m) { e.preventDefault(); w.scrollTop += m * 44; } });
    }
  }
  // Keep the open lift's tiles, numbers and Log button in view together.
  function showOpen() {
    const el = document.querySelector('.lift.open'), sc = $('scroller'); if (!el) return;
    const a = el.getBoundingClientRect(), b = sc.getBoundingClientRect(), btn = el.querySelector('.log');
    const low = (btn || el).getBoundingClientRect().bottom + 16 - b.bottom;
    if (a.top < b.top + 8) sc.scrollTop += a.top - b.top - 12;
    else if (low > 0) sc.scrollTop += Math.min(low, a.top - b.top - 12);
  }

  // ---------- prototype bar ----------
  function setup() {
    const L = window.LOOKS, dark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
    let mode = null;
    const paint = () => {
      const isDark = mode ? mode === 'dark' : dark();
      $('app').dataset.look = look; $('app').style.colorScheme = isDark ? 'dark' : 'light';
      $('mode').textContent = isDark ? 'Light' : 'Dark';
      $('looks').innerHTML = Object.entries(L).map(([id, x]) => `<button type="button" data-look-btn="${id}" aria-pressed="${id === look}">${x.name}</button>`).join('');
      $('about').innerHTML = `<h2>${L[look].name}</h2><p>${L[look].about}</p><p>Weight and reps use ${L[look].control === 'step' ? 'plus and minus buttons, or tap the number to type' : 'scroll wheels, like ProgOVLD'}. Either control can go with any look.</p><p class="fine">The workouts are made up, and nothing here saves.</p>`;
    };
    const fromHash = () => { const h = location['hash'].slice(1); if (L[h]) look = h; };
    fromHash(); paint();
    addEventListener('hashchange', () => { fromHash(); paint(); render(); });
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-look-btn]'), a = e.target.closest('a[href^="#/"]');
      if (a) { e.preventDefault(); go(a.getAttribute('href')); }
      if (b) { look = b.dataset.lookBtn; try { history.replaceState(null, '', '#' + look); } catch {} paint(); render(); $('looks').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); }
      if (e.target.id === 'mode') { mode = (mode ? mode === 'dark' : dark()) ? 'light' : 'dark'; paint(); }
    });
    new MutationObserver(paint).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  }
/*END*/
/*CLICK*/
    const card = b.closest('.lift'); if (!card) return;
    const ek = card.dataset.ex, sess = sessionFor(day), k = keyFor(day), n = SPLIT()[day].ex.find((x) => x[0] === ek)[2];
    const sets = (sess.ex[ek] = sess.ex[ek] || []), d = drafts[ek];
    if (act === 'open') { editI = null; openEk = openEk === ek ? null : ek; render(); showOpen(); return; }
    if (act === 'hist') { openHist.has(ek) ? openHist.delete(ek) : openHist.add(ek); render(); return; }
    if (act === 'note') { if (openNote.has(ek)) openNote.delete(ek); else openNote.add(ek); render(); const t = document.querySelector('.noteedit textarea'); if (t) t.focus(); return; }
    if (act === 'minus' || act === 'plus') {
      const f = b.dataset.f, dir = act === 'plus' ? 1 : -1, v = Math.max(f === 'r' ? 1 : 0, Math.round((d[f] + dir * stepOf(f, d[f], dir)) * 100) / 100);
      d[f] = v; $('num-' + f).value = v; return;
    }
    if (act === 'tile') { const i = +b.dataset.i; editI = editI === i ? null : i; delete drafts[ek]; render(); return; }
    if (act === 'cancel') { editI = null; delete drafts[ek]; render(); return; }
    if (act === 'log') {
      if (Date.now() - lastTap < 450) return; // a double tap logs one set
      lastTap = Date.now();
      for (const w of document.querySelectorAll('.wheel')) w.syncNow(); // mid-spin: log the number showing
      for (const inp of document.querySelectorAll('[data-num]')) {
        const v = num(inp.value), f = inp.dataset.num;
        if (v == null || v < (f === 'r' ? 1 : 0) || v > (f === 'r' ? 200 : 1500)) { toast(f === 'r' ? 'Check the reps, then log it' : 'Check the weight, then log it'); inp.focus(); lastTap = 0; return; }
        d[f] = f === 'r' ? Math.round(v) : v;
      }
      const i = d.i, fresh = editI == null;
      while (sets.length < i) sets.push({ w: '', r: '' });
      sets[i] = { w: d.w || '', r: d.r, d: true };
      changed(k); editI = null; delete drafts[ek];
      if (fresh) startTimer();
      const pr = ((computePRs()[k] || {})[ek] || [])[i];
      if (fresh && nextSet(ek, n) < 0) openEk = nextLift(ek);
      render(); showOpen();
      if (!openEk) $('scroller').scrollTop = 0;
      if (fresh && pr) toast(`${pr}! ${pick(NOTES) || ''}`, 4500);
      return;
    }
    if (act === 'unset') {
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Tap again to delete'; return; }
      sets.splice(editI, 1); editI = null; delete drafts[ek];
    } else if (act === 'add') { const c = planSets(ek, n); while (sets.length <= c) sets.push({ w: '', r: '' }); }
    else if (act === 'remove') { if (sets.length > n) sets.length -= 1; }
    changed(k); render(); showOpen();
/*END*/
