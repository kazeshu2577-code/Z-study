// Real Chromium IndexedDB, with deterministic PDF passages and vector cache.
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {app,BrowserWindow}=require('electron');
const root=fs.mkdtempSync(path.join(__dirname,'../build/index511-'));
app.setPath('userData',root);
async function cases(){
 const assert=(v,message)=>{if(!v)throw Error(message)};
 const vectorCache=new Set(),mods={},require=k=>mods[k];
 let offline=false,scans=0;
 const text=n=>'Chapter '+n+' Algebra\nunit'+n;
 mods['./api']={api:()=>({
   cachedPages:async(_,page)=>({pages:{[page]:text(page)}}),
   mentorVector:async r=>{
     if(offline)throw Error('offline');
     const size=vectorCache.size;
     if(r.build)r.texts.forEach(t=>vectorCache.add(t));
     return {added:vectorCache.size-size,scores:r.texts.map(t=>vectorCache.has(t)?0.8:null)};
   }
 })};
 mods['./pages4']={pages4:async(b,_step,consume)=>{
   scans++;
   for(let i=1;i<=3;i++)await consume({no:i,loc:String(i),text:b.ocrTexts?.[i]||text(i)});
 }};
 // LOAD_MODULES
 const lib=mods['./library4'],step=async()=>{};
 const b={id:'b',title:'example',fileName:'example.pdf',size:999,format:'pdf',addedAt:1};
 const data={books:[b],notes:[],papers:[],paperAttempts:[],flashcards:[]};
 const find=async q=>(await lib.findIndexedPages(data,q,()=>true)).map(x=>+x.location).sort().join(',');
 const prep=async(n,vectors=true)=>{
   const index=await lib.prepareIndex(b,step);
   for(let i=1;i<=n;i++)await index.push(i,b.ocrTexts?.[i]||text(i));
   await index.flush();
   const r=vectors?await index.vectors():{};
   return {...r,...index.summary()};
 };
 assert((await prep(3,false)).changed===3 && !vectorCache.size,'text only');
 assert(await find('Algebra')==='1,2,3','initial search');
 offline=true;
 assert(!(await prep(3)).ready,'failure must be visible');
 offline=false;
 const repeat=await prep(3);
 assert(repeat.changed===0 && repeat.added===3 && repeat.ready,'backfill when unchanged');
 assert((await prep(3)).added===0,'do not recompute cached embeddings');
 vectorCache.delete(text(2));
 assert((await prep(3)).added===1,'interrupted vector cache');
 b.ocrTexts={'1':'Chapter 1 Revised Algebra\ncorrected1 x=3+{'};
 assert(await find('Algebra')==='1,2,3' && await find('unit1')==='' && await find('corrected1')==='1','selective edits');
 const meta=await lib.preparedInfo(b);
 assert(meta.headings.length===3 && meta.headings[0].title.includes('Revised') && meta.warnings.includes(1),'TOC and warnings');
 assert((await prep(1)).added===1 && await find('unit2')==='2' && await find('unit3')==='3','reprocess page one only');
 delete b.ocrTexts[1];
 assert(await find('unit1')==='1' && await find('corrected1')==='','undo edit');
 await prep(1);
 await lib.clearBookIndex(b.id);
 await lib.index4(data,step);
 assert(await find('Algebra')==='1,2,3' && scans===1,'full index');
 b.ocrTexts[2]='Chapter 2 Algebra\nupdated2';
 assert(await find('updated2')==='2' && await find('unit2')==='' && await find('Algebra')==='1,2,3','legacy full edit');
 await lib.index4(data,step);
 assert(scans===1,'must not rescan whole file');
 await prep(1);
 assert(await find('updated2')==='2' && await find('unit3')==='3','partial plus full');
 b.fileName='replacement.pdf';b.ocrTexts={};
 assert(await find('Algebra')==='','different file');
 await prep(1);
 assert(await find('Algebra')==='1','stale rows removed');
 return {ok:true,backfilled:repeat.added,fullScans:scans};
}
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
 const file=path.join(root,'test.html');
 fs.writeFileSync(file,'<!doctype html><meta charset="utf-8">');
 await win.loadFile(file);
 const modules=['pdfQuality','hybrid','library4'].map(name=>{
   const code=fs.readFileSync(path.join(__dirname,'../src/lib',name+'.ts'),'utf8');
   const js=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
   return '(function(exports){'+js+'})(mods["./'+name+'"]={});\n';
 }).join('');
 const result=await win.webContents.executeJavaScript('('+cases.toString().replace('// LOAD_MODULES',()=>modules)+')()');
 console.log('SMOKE_RESULT:'+JSON.stringify(result));
 app.exit(result.ok?0:1);
}).catch(e=>{console.error(e.stack);app.exit(1)});
