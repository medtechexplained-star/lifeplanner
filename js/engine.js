// LifePlanner engine: rota + prayers (MWL, Europe/London) + commitments + targets -> day timeline.
// Ported from app/src/main/assets/diary/index.html (planDay, prayerTimes with the 13 Dec UK-time fix).
// Input S = {settings:{wake,sleep,travel,prayerBuf,cap,capWork,lat,lng,week:{0..6:{on,start,end,label,wake?,sleep?}}},
//            fixed:[{id,title,days[],start,end}], targets:[{id,title,dom,quota,session,pref,pri,daily,on}]}
export const pad = n => String(n).padStart(2, '0');
export const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const hm = m => pad(Math.floor(m / 60) % 24) + ':' + pad(Math.round(m % 60));
export const toMin = s => { if (!s) return 0; const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
export const weekStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); const w = (x.getDay() + 6) % 7; return addDays(x, -w); }; // Monday

// ---- Prayer times (PrayTimes-style, MWL: Fajr 18, Isha 17, standard Asr, angle-based high-latitude rule)
const rad = x => x * Math.PI / 180, deg = x => x * 180 / Math.PI, fixH = h => ((h % 24) + 24) % 24;
function julian(y, m, d) { if (m <= 2) { y -= 1; m += 12; } const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4); return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5; }
function sun(jd) {
  const D = jd - 2451545, g = rad(357.529 + 0.98560028 * D), L0 = 280.459 + 0.98564736 * D;
  const L = rad(L0 + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)), e = rad(23.439 - 0.00000036 * D);
  const RA = deg(Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L))) / 15; const decl = Math.asin(Math.sin(e) * Math.sin(L));
  const eqt = L0 / 15 - fixH(RA); return { decl, eqt: ((eqt + 12) % 24 + 24) % 24 - 12 };
}
export function londonOffset(y, m, d) { // hours ahead of UTC in the UK on that date
  try { return +new Date(Date.UTC(y, m - 1, d, 12)).toLocaleString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hour12: false }) - 12; }
  catch (e) { return -new Date(y, m - 1, d, 12).getTimezoneOffset() / 60; }
}
export function prayerTimes(date, lat, lng, fajrA = 18, ishaA = 17) {
  const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
  const tz = londonOffset(y, m, d); // always UK time, whatever the computer is set to
  const jd = julian(y, m, d) - lng / 360; const s = sun(jd + 0.5); const la = rad(lat);
  const noon = 12 + tz - lng / 15 - s.eqt;
  const T = a => deg(Math.acos((-Math.sin(rad(a)) - Math.sin(s.decl) * Math.sin(la)) / (Math.cos(s.decl) * Math.cos(la)))) / 15;
  const asrAng = -deg(Math.atan(1 / (1 + Math.tan(Math.abs(la - s.decl)))));
  const sunrise = noon - T(0.833), sunset = noon + T(0.833), night = 24 - (sunset - sunrise);
  let fajr = noon - T(fajrA), isha = noon + T(ishaA); const fp = fajrA / 60 * night, ip = ishaA / 60 * night;
  if (isNaN(fajr) || sunrise - fajr > fp) fajr = sunrise - fp;
  if (isNaN(isha) || isha - sunset > ip) isha = sunset + ip;
  const out = { Fajr: fajr, Sunrise: sunrise, Dhuhr: noon + 1 / 60, Asr: noon + T(asrAng), Maghrib: sunset, Isha: isha };
  for (const k in out) out[k] = Math.round(out[k] * 60);
  return out;
}

// ---- Blocks for a day: sleep, work (+travel), prayer, fixed
export function dayBlocks(date, S) {
  const b = [], dow = date.getDay(), st = S.settings, wd = st.week[dow] || {};
  const wake = toMin(wd.wake || st.wake), sleep = toMin(wd.sleep || st.sleep);
  b.push({ s: 0, e: wake, kind: 'sleep', title: 'Sleep' });
  b.push({ s: sleep, e: 1440, kind: 'sleep', title: 'Sleep' });
  if (wd.on) {
    const s = toMin(wd.start), e = (wd.end === '00:00' || !wd.end) ? 1440 : toMin(wd.end), t = +st.travel || 0;
    const br = /^(\d\d:\d\d)-(\d\d:\d\d)$/.exec(wd.brk || ''), b0 = br && toMin(br[1]), b1 = br && toMin(br[2]);
    if (br && b0 > s && b1 < e && b1 > b0) { // list day in two sessions with a break between (lunch / Dhuhr)
      b.push({ s: Math.max(0, s - t), e: b0, kind: 'work', title: (wd.label || 'Hospital') + ' · morning', core: [s, b0] });
      b.push({ s: b1, e: Math.min(1440, e + t), kind: 'work', title: (wd.label || 'Hospital') + ' · afternoon', core: [b1, e] });
    } else b.push({ s: Math.max(0, s - t), e: Math.min(1440, e + t), kind: 'work', title: wd.label || 'Hospital', core: [s, e] });
  }
  const p = prayerTimes(date, +st.lat, +st.lng), buf = +st.prayerBuf || 0;
  for (const k of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']) {
    const t = p[k]; b.push({ s: Math.max(0, t - buf), e: Math.min(1440, t + buf), kind: 'prayer', title: k, at: t });
  }
  for (const f of S.fixed || []) if ((f.days || []).includes(dow)) b.push({ s: toMin(f.start), e: toMin(f.end), kind: 'fixed', title: f.title, id: f.id });
  return { blocks: b, prayers: p };
}
export function freeWindows(blocks, min = 15) {
  const bl = blocks.map(x => [x.s, x.e]).sort((a, b) => a[0] - b[0]); const m = [];
  for (const r of bl) { if (m.length && r[0] <= m[m.length - 1][1]) m[m.length - 1][1] = Math.max(m[m.length - 1][1], r[1]); else m.push([...r]); }
  const f = []; let c = 0; for (const r of m) { if (r[0] - c >= min) f.push([c, r[0]]); c = Math.max(c, r[1]); }
  if (1440 - c >= min) f.push([c, 1440]); return f;
}

// ---- Target allocation for one day. doneByTarget = minutes already done/planned earlier this week.
export function planDay(date, S, doneByTarget) {
  const { blocks, prayers } = dayBlocks(date, S); const free = freeWindows(blocks);
  const ws = weekStart(date), daysLeft = 7 - Math.round((date - ws) / 864e5);
  const items = []; let count = 0; const w0 = S.settings.week[date.getDay()], workDay = !!(w0 && w0.on);
  const cap = workDay ? (+S.settings.capWork || 4) : (+S.settings.cap || 8);
  const targets = [...S.targets].filter(t => t.on !== false).sort((a, b) => (a.pri || 3) - (b.pri || 3));
  const prefOk = (t, s) => ({ am: s < 720, pm: s >= 720, mid: s >= 720 && s < 1020, eve: s >= 1020 && s < 1200, late: s >= 1200 })[t.pref] ?? true;
  for (const t of targets) {
    if (t.days && !t.days.includes(date.getDay())) continue;
    const remaining = Math.max(0, t.quota - (doneByTarget[t.id] || 0)); if (!remaining) continue;
    let want = t.daily ? Math.min(t.session, remaining) : Math.ceil(remaining / Math.max(1, daysLeft) / t.session) * t.session;
    want = Math.min(want, remaining, t.session * (workDay ? 1 : 2));
    const shortSet = t.session <= 10 && t.daily; // daily exercise sets are never dropped by the session cap
    while (want > 0 && (shortSet || count < cap)) {
      const len = Math.min(t.session, want); let placed = false;
      for (const pass of [0, 1]) for (const w of free) {
        if (placed) break;
        if (w[1] - w[0] >= len && (pass || prefOk(t, w[0]))) { items.push({ s: w[0], e: w[0] + len, kind: 'target', title: t.title, tid: t.id, dom: t.dom }); w[0] += len + 5; placed = true; }
      }
      const short = t.session <= 10 && t.daily, W = { am: [360, 720], mid: [720, 1020], pm: [720, 1200], eve: [1020, 1200], late: [1200, 1380] }[t.pref] || [360, 1320];
      if (!placed && short) { items.push({ s: W[0], e: W[0] + len, kind: 'target', title: t.title, tid: t.id, dom: t.dom }); placed = true; } // exercise sets appear every day
      if (placed && short) items[items.length - 1].win = W;
      if (!placed) break; want -= len; if (t.session > 10) count++; // short exercise sets do not use up the daily cap
    }
  }
  const key = b => b.kind === 'sleep' && b.s === 0 ? b.e : b.kind === 'prayer' ? b.at : b.kind === 'work' ? b.core[0] : b.s;
  const all = [...blocks.filter(b => !(b.kind === 'sleep' && b.e - b.s < 1)), ...items].sort((a, b) => key(a) - key(b));
  return { all, items, prayers, free };
}

// ---- Week plan: Mon..Sun, carrying planned minutes forward so quotas spread. doneMap: {ymd:{tid:min}}
export function planWeek(anyDate, S, doneMap, todayKey = ymd(new Date())) {
  const ws = weekStart(anyDate), days = [], acc = {};
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i), k = ymd(d), p = planDay(d, S, { ...acc }), done = doneMap[k] || {};
    if (k < todayKey) { for (const t in done) acc[t] = (acc[t] || 0) + done[t]; }
    else {
      for (const it of p.items) acc[it.tid] = (acc[it.tid] || 0) + (it.e - it.s);
      if (k === todayKey) for (const t in done) { const pl = p.items.filter(x => x.tid === t).reduce((a, x) => a + x.e - x.s, 0); if (done[t] > pl) acc[t] = (acc[t] || 0) + done[t] - pl; }
    }
    days.push({ date: d, key: k, ...p });
  }
  return days;
}

// ---- SM-2 (got = interval x ease, partial = unchanged, missed = reset 1 d and ease -0.2, min 1.3, max 60 d)
export function sm2(card, grade, maxI = 60) {
  const c = { ...card }; c.ease = c.ease || 2.5; c.int = c.int || 0;
  if (grade === 'got') { c.int = c.int ? Math.min(maxI, Math.round(c.int * c.ease)) : 1; }
  else if (grade === 'part') { c.int = Math.max(1, c.int || 1); }
  else { c.int = 1; c.ease = Math.max(1.3, +(c.ease - 0.2).toFixed(2)); }
  c.due = ymd(addDays(new Date(), c.int)); return c;
}
