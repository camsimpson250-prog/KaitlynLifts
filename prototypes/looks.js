// The four looks. Each has its own way to picture the workout's sets filling in, and a number control.
{
const bow = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="var(--bowLine)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">
  <path d="M-3 4C-9 16-19 25-25 37l9-2 5 8C-6 30 0 18 2 6zM3 4C9 16 19 25 25 37l-9-2-5 8C6 30 0 18-2 6z" fill="var(--bow2)"/>
  <path d="M-4 0C-14-17-33-20-38-12c-5 9-3 23 5 26C-22 17-12 9-4 3z" fill="var(--bow)"/><path d="M4 0C14-17 33-20 38-12c5 9 3 23-5 26C22 17 12 9 4 3z" fill="var(--bow)"/>
  <path d="M-7 0c-9-5-16-7-22-5M-7 3c-8 1-14 4-18 7M7 0c9-5 16-7 22-5M7 3c8 1 14 4 18 7" fill="none"/>
  <rect x="-6.5" y="-6" width="13" height="14" rx="5" fill="var(--bow)"/></g>`;
const petals = (n, r, w, h, f) => Array.from({ length: n }, (_, i) => `<ellipse cy="${-r}" rx="${w}" ry="${h}" fill="${f}" transform="rotate(${i * 360 / n})"/>`).join('');
const flowers = [
  () => petals(9, 7.5, 3.1, 5.6, 'var(--f1)') + '<circle r="4.4" fill="var(--f2)"/>',
  () => petals(5, 6, 5.6, 6.4, 'var(--f3)') + '<circle r="3.6" fill="var(--f2)"/>',
  () => '<path d="M-9-9C-5-6-3-9 0-13 3-9 5-6 9-9 11 2 7 9 0 9S-11 2-9-9z" fill="var(--f4)"/><path d="M0-13C-5-6-5 3 0 9 5 3 5-6 0-13z" fill="var(--f5)"/>',
];
window.LOOKS = {
  raspberry: { name: 'Raspberry', control: 'wheel',
    about: "Her current colors and lettering, cleaned up. Closest to ProgOVLD: one list, and the open lift is the only raspberry block on screen.", 
    prog: (d, t) => `<div class="segs">${Array.from({ length: t }, (_, i) => `<i${i < d ? ' class="on"' : ''}></i>`).join('')}</div>` },
  coquette: { name: 'Coquette', control: 'step',
    about: 'Ballet pink and cherry, with a bow and a string of pearls. Each set turns a pearl cherry, and the open lift is a lace-edged card.',
    prog(d, t) {
      const W = 360, half = Math.ceil(t / 2);
      const pts = Array.from({ length: t }, (_, i) => {
        const left = i < half, n = left ? half : t - half, u = ((left ? i : i - half) + .5) / n;
        return [left ? 2 + u * 142 : 216 + u * 142, 20 + 34 * 4 * u * (1 - u)];
      });
      return `<svg class="pic" viewBox="0 0 ${W} 72" aria-hidden="true"><path d="M2 20Q73 88 144 20M216 20Q287 88 358 20" fill="none" stroke="var(--bowLine)" stroke-width="1"/>
        ${pts.map(([x, y], i) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" class="${i < d ? 'on' : ''}"><circle r="8" fill="${i < d ? 'var(--bow)' : 'var(--pearl)'}" stroke="var(--bowLine)" stroke-width=".8"/><circle cx="-2.6" cy="-2.8" r="2.1" fill="#fff" opacity="${i < d ? .75 : 1}"/></g>`).join('')}
        ${bow(180, 23, .96)}</svg>`;
    } },
  gloss: { name: 'Lip gloss', control: 'wheel',
    about: 'Loud bubblegum and hot pink with big rounded shapes. A lip gloss tube fills up as the workout gets done.',
    prog: (d, t) => `<div class="tube"><span class="glass"><i style="width:${t ? d / t * 100 : 0}%"></i></span><span class="neck"></span><span class="cap"></span></div>` },
  bloom: { name: 'Bloom', control: 'step',
    about: 'Lilac, butter yellow and pink. There is one bud per set, and each set logged opens a flower, so a finished workout is a full garden.',
    prog(d, t) {
      const W = 360, H = 92, gap = W / t;
      return `<svg class="pic" viewBox="0 0 ${W} ${H}" aria-hidden="true">${Array.from({ length: t }, (_, i) => {
        const x = gap * (i + .5), y = [34, 54, 24, 46, 62, 30, 50][i % 7], lean = [5, -4, 3, -6, 4, -3, 6][i % 7], on = i < d;
        return `<path d="M${x + lean} ${H}Q${x + lean} ${(y + H) / 2} ${x} ${y}" stroke="var(--stem)" stroke-width="2.4" fill="none"/>
          <path d="M${x + lean} ${H - 6}q${lean > 0 ? -12 : 12}-3 ${lean > 0 ? -12 : 12}-15q${lean > 0 ? 11 : -11} 2 ${lean > 0 ? 12 : -12} 15z" fill="var(--stem)"/>
          <g transform="translate(${x} ${y})">${on ? `<g class="${i === d - 1 ? 'pop' : ''}"><g transform="scale(${Math.min(1.2, gap / 24).toFixed(2)})">${flowers[i % 3]()}</g></g>` : '<path d="M0-8C5-3 5 4 0 6-5 4-5-3 0-8z" fill="var(--stem)"/><path d="M0-8C2.500-5 2.500-2 0 0-2.500-2-2.500-5 0-8z" fill="var(--f3)"/>'}</g>`;
      }).join('')}</svg>`;
    } },
};

// Made-up workouts so the prototypes open mid-workout with something on every screen.
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const base = { 'incline-db-press': 25, 'chest-flies': 40, ohp: 20, 'tri-pushdown': 30, 'cable-tri-ext': 20, 'hip-thrust': 115, 'leg-ext': 70, rdl: 75, 'hip-abd-out': 90, 'lat-pulldown': 65, 'seated-row': 60, bulgarian: 15, 'back-ext': 25, 'leg-press': 140, 'ham-curl': 50, 'glute-kickback': 40, 'wide-row': 55, 'pull-ups': 0, 'bicep-curl': 12.5, 'face-pulls': 30, 'hammer-curl': 15, 'hip-abd-in': 80, 'cable-kickback': 15 };
const keys = Object.keys(base), sessions = {}, body = {}, now = new Date();
const wt = (ek, wk) => base[ek] ? base[ek] + Math.floor((wk + keys.indexOf(ek) % 2) / 2) * (base[ek] < 30 ? 2.5 : 5) : '';
for (let a = 62; a > 0; a--) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - a), day = BY_WEEKDAY[d.getDay()], wk = 8 - Math.floor((a - 1) / 7);
  if (d.getDay() === 1) body[iso(d)] = Math.round((138 - wk * .3 + (wk % 3) * .4) * 10) / 10;
  if (!day || a % 17 === 5) continue;
  const ex = {};
  for (const [ek, , n] of SPLIT[day].ex) ex[ek] = Array.from({ length: n }, (_, i) => ({ w: wt(ek, wk), r: ek === 'pull-ups' ? 3 + Math.floor(wk / 2) : 8 + (wk + keys.indexOf(ek)) % 2 * 2 + (i ? 0 : keys.indexOf(ek) % 3 ? 1 : 0), d: true }));
  sessions[`${iso(d)}_${day}`] = { date: iso(d), day, ex, updated: d.getTime() };
}
const tday = BY_WEEKDAY[now.getDay()] || 'mon', [e0, e1] = SPLIT[tday].ex;
sessions[`${iso(now)}_${tday}`] = { date: iso(now), day: tday, updated: now.getTime(), ex: {
  [e0[0]]: Array.from({ length: e0[2] }, () => ({ w: wt(e0[0], 8) + (base[e0[0]] < 30 ? 2.5 : 5), r: 10, d: true })),
  [e1[0]]: [{ w: wt(e1[0], 8), r: 10, d: true }] } };
window.SAMPLE = { day: tday, sessions, profile: { rest: 90, notes: { [e1[0]]: 'Seat 4, feet wide' }, names: {}, body, split: null, updated: 1 } };
}
