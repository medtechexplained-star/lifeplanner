import {importedBook,scheduleBook,mappingBatch,combineStudyBooks,PRAYERS,SPEEDS} from './study-import.mjs';
let dbPromise,enginePromise;
const DB='lifeplanner-private-study-v1';
function openDB(){return dbPromise??=new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{r.result.createObjectStore('books',{keyPath:'id'});r.result.createObjectStore('pages',{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function op(store,mode,fn){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction(store,mode),r=fn(tx.objectStore(store));let result;r.onsuccess=()=>{result=r.result};tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
export const listResources=()=>op('books','readonly',s=>s.getAll());
export const getResource=id=>op('books','readonly',s=>s.get(id));
export const getMappedPage=id=>op('pages','readonly',s=>s.get(id));
const saveResource=b=>op('books','readwrite',s=>s.put(b));
const savePage=p=>op('pages','readwrite',s=>s.put(p));
async function pdfEngine(){return enginePromise??=import('../vendor/pdfjs/pdf.min.mjs').then(m=>{m.GlobalWorkerOptions.workerSrc=new URL('../vendor/pdfjs/pdf.worker.min.mjs',import.meta.url).href;return m;});}
async function openPdf(blob){const pdf=await pdfEngine();return pdf.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false,useSystemFonts:true,disableFontFace:false,wasmUrl:undefined,useWasm:false}).promise;}
// Produce page image plus normalized word boxes. Fragment widths within a PDF text item
// are estimated by measured glyph widths; rotated or unusual scripts are flagged.
export async function mapPdfPage(doc,viewer,printed,id){
 const page=await doc.getPage(viewer),viewport=page.getViewport({scale:1.75});
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
 const ctx=canvas.getContext('2d',{alpha:false});await page.render({canvasContext:ctx,viewport,canvas}).promise;
 const content=await page.getTextContent(),words=[];let text='',approximate=false;
 const pdf=await pdfEngine(),measure=document.createElement('canvas').getContext('2d');
 for(const item of content.items){if(typeof item.str!=='string'||!item.str.trim())continue;
  const t=pdf.Util.transform(viewport.transform,item.transform),height=Math.hypot(t[2],t[3]),width=item.width*viewport.scale;
  if(!height||!width)continue;const angle=Math.atan2(t[1],t[0]),rotated=Math.abs(angle)>.01||item.dir==='rtl';
  const style=content.styles[item.fontName]||{};measure.font=height+'px '+(style.fontFamily||'sans-serif');
  const total=measure.measureText(item.str).width||1,ascent=Number.isFinite(style.ascent)?style.ascent:0.8;
  if(text&&!/\s$/.test(text))text+=' ';const start=text.length;text+=item.str;
  for(const match of item.str.matchAll(/\S+/g)){
   const s=start+match.index,e=s+match[0].length;
   if(rotated){approximate=true;continue;}
   const x=(t[4]+width*measure.measureText(item.str.slice(0,match.index)).width/total)/viewport.width;
   const w=width*measure.measureText(match[0]).width/total/viewport.width;
   const y=(t[5]-height*ascent)/viewport.height,h=height/viewport.height;
   if(x>=0&&y>=0&&w>0&&h>0&&x+w<=1.002&&y+h<=1.002)words.push({s,e,x,y,w,h});else approximate=true;
  }
  if(item.hasEOL)text+='\n';approximate=true;
 }
 const image=canvas.toDataURL('image/jpeg',.84);canvas.width=1;canvas.height=1;page.cleanup();
 return {id,viewer,printed,text,words,image,approximate,scan:words.length===0};
}
export function resourceSchedule(b){return scheduleBook(b.book);}
export function assignmentsForDay(books,date){return combineStudyBooks(books.filter(b=>b.active).map(b=>({book:b.book,active:true}))).filter(s=>s.date===date).map(s=>({...s,assignments:s.assignments.map(a=>({...a,pages:a.pages.map(p=>({...p,done:books.find(b=>b.id===a.bookId)?.completed.includes(p.id),mapped:books.find(b=>b.id===a.bookId)?.mapped.includes(p.id)}))}))}));}
export async function importResource(file,{title=file.name.replace(/\.pdf$/i,''),firstViewerPage=1,firstPrintedPage=1,startDate,startPrayer,speed=1}){
 if(!file||file.size<1||file.size>150*1024*1024)throw Error('Choose a PDF up to 150 MB.');
 const doc=await openPdf(file);
 try{const id=crypto.randomUUID?.()||'book-'+Date.now()+'-'+Math.random().toString(36).slice(2);
  const book=importedBook({id,title,pageCount:doc.numPages,firstViewerPage,firstPrintedPage,startDate,startPrayer,speed});
  let b={id,book,pdf:file,active:false,activated:false,completed:[],mapped:[]};await saveResource(b);
  b=await mapResourceDay(id,1,doc);return b;
 }finally{await doc.destroy();}
}
export async function mapResourceDay(id,day,existingDoc=null){
 let b=await getResource(id);if(!b)throw Error('Source missing from this device');
 const batch=mappingBatch(resourceSchedule(b),day,b.mapped);if(!batch.length)return b;
 const doc=existingDoc||await openPdf(b.pdf);
 try{for(const p of batch){const mapped=await mapPdfPage(doc,p.viewer,p.printed,p.id);await savePage(mapped);b=await getResource(id);b.mapped=[...new Set([...b.mapped,p.id])];await saveResource(b);}return b;}
 finally{if(!existingDoc)await doc.destroy();}
}
export async function setResourceActive(id,active,date,prayer){
 const b=await getResource(id);if(!b)throw Error('Book missing');if(active&&!b.activated){b.book={...b.book,startDate:date,startPrayer:prayer};b.activated=true;}b.active=active;await saveResource(b);return active?await mapResourceDay(id,1):b;
}
export async function setResourceSpeed(id,speed,day=1){if(!SPEEDS.includes(speed))throw Error('Unsupported speed');const b=await getResource(id);b.book.speed=speed;await saveResource(b);return mapResourceDay(id,day);}
export async function setResourceDone(id,pageId,done){const b=await getResource(id);if(!pageId.startsWith(id+':')||!resourceSchedule(b).some(s=>s.pages.some(p=>p.id===pageId)))throw Error('Unknown page');const set=new Set(b.completed);if(done)set.add(pageId);else set.delete(pageId);b.completed=[...set];await saveResource(b);return b;}
export {PRAYERS,SPEEDS};
export async function setResourceSide(id,viewer,side){
 const b=await getResource(id);if(!b||!Number.isInteger(viewer)||viewer<b.book.firstViewerPage||viewer>b.book.pageCount||!['left','right','auto'].includes(side))throw Error('Invalid page orientation');
 b.sideOverrides={...(b.sideOverrides||{})};if(side==='auto')delete b.sideOverrides[viewer];else b.sideOverrides[viewer]=side;await saveResource(b);return b;
}
