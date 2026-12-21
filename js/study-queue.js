// Pure rolling-queue calculations. Page identity never depends on pace or date.
export const ANCHORS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
export const SPEEDS = [0.5, 1, 1.5, 2];
export const plusDay = (key, n) => { const d = new Date(key + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a,b) => Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000);
export function studyConfig(pilot) {
  const sessions = pilot.queue.sessions.filter(s => s.kind === 'reading');
  if (!sessions.length || sessions.some(s=>!Number.isInteger(s.startPage)||!Number.isInteger(s.endPage)||s.startPage<1||s.endPage<s.startPage||!/^\d{4}-\d{2}-\d{2}$/.test(s.date))) throw Error('Invalid printed-page plan');
  return { ...pilot.book, start: sessions[0].date, first: Math.min(...sessions.map(s=>s.startPage)), last: Math.max(...sessions.map(s=>s.endPage)), reviewEvery: pilot.queue.reviewEvery || 7, basePages: pilot.queue.basePages || 5, horizonDays: pilot.queue.horizonDays || 30 };
}
export function studyPlan(book, settings, today) {
  const prefs = settings.studyPace?.[book.id] || {};
  const speed = SPEEDS.includes(prefs.speed) ? prefs.speed : 1;
  const active = prefs.active !== false;
  const done = settings.studyDone || {};
  const key = p => book.id + ':' + p;
  const pages = Array.from({length:book.last-book.first+1}, (_,i)=>book.first+i);
  const read = pages.filter(p=>!!done[key(p)]);
  const unread = pages.filter(p=>!done[key(p)]);
  const readToday = read.filter(p=>done[key(p)]===today).length;
  const slotCount = i => Math.floor((i+1)*book.basePages*speed/ANCHORS.length + 1e-9)-Math.floor(i*book.basePages*speed/ANCHORS.length + 1e-9);
  const review = day => (daysBetween(book.start,day)+1)%book.reviewEvery===0;
  const initialDate = today < book.start ? book.start : today;
  let cursor=0, ordinal=0, dailyTarget=0; const upcoming=[];
  // Keep a stable cadence through past reading days; the delay never creates a bigger daily quota.
  for (let d=book.start; d<initialDate; d=plusDay(d,1)) if(!review(d)) ordinal+=ANCHORS.length;
  const expected = Math.min(pages.length, Math.floor(ordinal*book.basePages*speed/ANCHORS.length+1e-9));
  for(let i=0;i<book.horizonDays;i++){
    const date=plusDay(initialDate,i);
    if (review(date)) { if (cursor<unread.length || (i===0 && read.length && !unread.length)) upcoming.push({date,anchor:'Revision',pages:[],review:true}); continue; }
    let spent=i===0?readToday:0;
    for(const anchor of ANCHORS){
      const count=slotCount(ordinal++);
      if(i===0 && today>=book.start) dailyTarget+=count;
      const skip=Math.min(count,spent);spent-=skip;
      const n=count-skip;
      const assigned=unread.slice(cursor,cursor+n);cursor+=assigned.length;
      if(assigned.length) upcoming.push({date,anchor,pages:assigned});
    }
  }
  return {active,speed,read,unread,readToday,dailyTarget,behind:Math.max(0, expected-read.length),upcoming,next:unread[0],finished:!unread.length,key};
}

// Page mapping is edition-specific; the user supplies the one-based viewer index of printed page 1.
export function printedToPdf(printedPage, pageOneIndex) {
  return Number.isInteger(printedPage) && printedPage>=1 && Number.isInteger(pageOneIndex) && pageOneIndex>=1 && pageOneIndex<=10000 ? pageOneIndex+printedPage-1 : null;
}
