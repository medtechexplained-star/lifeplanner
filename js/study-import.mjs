// V85 generic imported-book schedule and mapping batches.
// Pure functions; no book text, storage, network or account operations.
export const PRAYERS = ['Fajr','Dhuhr','Asr','Maghrib','Isha'];
export const SPEEDS = [0.5,1,1.5,2];
const datePlus=(date,n)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
export function prayerSlot(startDate,startPrayer,index){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(startDate)||!PRAYERS.includes(startPrayer)||!Number.isInteger(index)||index<0)throw Error('Invalid prayer slot');
 const absolute=PRAYERS.indexOf(startPrayer)+index;
 return {date:datePlus(startDate,Math.floor(absolute/5)),prayer:PRAYERS[absolute%5],studyDay:Math.floor(index/5)+1,slot:index};
}
export function importedBook({id,title,pageCount,firstViewerPage=1,firstPrintedPage=1,startDate,startPrayer,speed=1}){
 if(typeof id!=='string'||!id||typeof title!=='string'||!title||!Number.isInteger(pageCount)||pageCount<1||pageCount>10000||!Number.isInteger(firstViewerPage)||firstViewerPage<1||firstViewerPage>pageCount||!Number.isInteger(firstPrintedPage)||firstPrintedPage<1||!SPEEDS.includes(speed))throw Error('Invalid book metadata');
 prayerSlot(startDate,startPrayer,0);
 return {id,title,pageCount,firstViewerPage,firstPrintedPage,startDate,startPrayer,speed};
}
export function scheduleBook(book,{completed=[],fromSlot=0,speed=book.speed}={}){
 if(!SPEEDS.includes(speed)||!Number.isInteger(fromSlot)||fromSlot<0)throw Error('Invalid scheduling options');
 const done=new Set(completed),pages=[];
 for(let viewer=book.firstViewerPage;viewer<=book.pageCount;viewer++){
  const id=book.id+':'+viewer;
  if(!done.has(id))pages.push({id,viewer,printed:book.firstPrintedPage+viewer-book.firstViewerPage});
 }
 const sessions=[];let cursor=0;
 for(let s=0;cursor<pages.length;s++){
  const count=Math.floor((s+1)*speed)-Math.floor(s*speed);
  const batch=pages.slice(cursor,cursor+count);cursor+=batch.length;
  sessions.push({...prayerSlot(book.startDate,book.startPrayer,fromSlot+s),pages:batch});
 }
 return sessions;
}
export function mappingBatch(sessions,studyDay,mapped=[]){
 if(!Number.isInteger(studyDay)||studyDay<1)throw Error('Invalid study day');
 const done=new Set(mapped);
 return sessions.filter(s=>s.studyDay===studyDay).flatMap(s=>s.pages).filter(p=>!done.has(p.id));
}
export function spreadFor(printed){if(!Number.isInteger(printed)||printed<1)throw Error('Invalid page');const left=printed%2?printed-1:printed;return {left:left||null,right:left+1};}

// Combine active books by actual calendar prayer, preserving their independent pace and progress.
export function combineStudyBooks(entries){
 const groups=new Map();
 for(const entry of entries){
  if(entry.active===false)continue;
  const book=entry.book;
  for(const session of scheduleBook(book,entry.options||{})){
   if(!session.pages.length)continue;
   const key=session.date+':'+session.prayer;
   if(!groups.has(key))groups.set(key,{date:session.date,prayer:session.prayer,assignments:[]});
   groups.get(key).assignments.push({bookId:book.id,title:book.title,studyDay:session.studyDay,pages:session.pages});
  }
 }
 return [...groups.values()].sort((a,b)=>a.date.localeCompare(b.date)||PRAYERS.indexOf(a.prayer)-PRAYERS.indexOf(b.prayer));
}

// A correction changes parity from the chosen viewer page onward, until another correction.
export function pageSide(book,viewer,overrides={}){
 if(!Number.isInteger(viewer)||viewer<book.firstViewerPage||viewer>book.pageCount)throw Error('Page outside source');
 const candidates=Object.entries(overrides).map(([v,side])=>[Number(v),side]).filter(([v,side])=>Number.isInteger(v)&&v>=book.firstViewerPage&&v<=viewer&&['left','right'].includes(side)).sort((a,b)=>b[0]-a[0]);
 if(candidates.length){const [from,side]=candidates[0];return (viewer-from)%2===0?side:side==='left'?'right':'left';}
 return (book.firstPrintedPage+viewer-book.firstViewerPage)%2===0?'left':'right';
}
export function correctedSpread(book,viewer,overrides={}){
 const side=pageSide(book,viewer,overrides);
 if(side==='left')return {left:viewer,right:viewer<book.pageCount&&pageSide(book,viewer+1,overrides)==='right'?viewer+1:null};
 return {left:viewer>book.firstViewerPage&&pageSide(book,viewer-1,overrides)==='left'?viewer-1:null,right:viewer};
}
