'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),ts=require('typescript');
const fs=require('node:fs'),path=require('node:path');
const {merge}=require('../electron/archive.cjs');
const {scope}=require('../electron/syncAssets511.cjs');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {learningSignals}=require('../src/lib/studySignals.ts');
const q={id:'q',type:'single',stem:'2 + 2',score:10,answer:'A',origin:{topic:'加法',label:'例题',text:'x'}};
const paper={id:'p',title:'数学',questions:[q]};
const attempt=(n,score)=>({id:'a'+n,paperId:'p',submittedAt:n,answers:{q:score?'A':'B'},scores:{q:score},totalScore:score,maxScore:10});
function signals(attempts,flashcards=[]){
  return learningSignals({papers:[paper],paperAttempts:attempts,flashcards},12)[0];
}
test('同题后续答对降权，连续两次退出补弱，再失分重新进入',()=>{
 const first=attempt(1,0),second=attempt(2,10),third=attempt(3,10);
 const once=signals([second,first]);
 a.ok(once.score<signals([first]).score);a.equal(once.last,2);a.ok(once.actionable);
 a.ok(signals([first,second,second]).actionable);
 const twice=signals([third,first,second]);
 a.equal(twice.state,'较稳定');a.equal(twice.last,3);a.equal(twice.actionable,false);
 const five=signals([first,...[2,3,4,5,6].map(n=>attempt(n,10))]);
 a.equal(five.last,6);a.equal(five.actionable,false);
 a.equal(signals([first,second,third,attempt(4,0)]).actionable,true);
});
test('同知识点的另一道题不能抵消原错题或到期卡片',()=>{
 const attempts=[attempt(1,0),attempt(2,10),attempt(3,10)];
 const other={...paper,questions:[{...q,stem:'5 + 5'}]};
 a.ok(signals(attempts.map((r,i)=>i?{...r,snapshot:other}:r)).actionable);
 a.ok(signals(attempts,[{id:'c',source:q.origin,dueAt:1,lapses:3,reps:4,updatedAt:2}]).actionable);
 attempts[0].variants={q:[{at:5,correct:false,stem:'6 + 6'}]};
 a.ok(signals(attempts).actionable);
});
const sample=()=>({notes:[{id:'n',title:'N',content:'sample'}],books:[],assets:{
  photo:{id:'photo',fileName:'photo.jpg'},wall:{id:'wall',fileName:'wall.mp4'}
},settings:{background:{kind:'video',assetId:'wall'}}});
test('同步基线区分新增与删除，两端引用始终优先',()=>{
 const base=sample(),empty=sample();delete empty.assets.photo;
 a.ok(!merge(empty,base,base).result.assets.photo);
 a.ok(!merge(base,empty,base).result.assets.photo);
 a.ok(merge(empty,base,{}).result.assets.photo);
 a.ok(!merge(empty,base,{},new Map([['photo','photo.jpg']])).result.assets.photo);
 const live=sample();live.notes[0].content='![](qj://media/assets/photo.jpg)';
 a.ok(merge(empty,live,base).result.assets.photo);
 live.flashcards=[{id:'card',archived:true,figureId:'photo'}];live.notes=[];
 a.ok(merge(empty,live,base).result.assets.photo);
});
test('壁纸范围按设备保留，学习附件即使兼作壁纸也可同步',()=>{
 const a1=sample(),a2=sample();a1.assets.wall.fileName='local.mp4';
 const s=scope(a1,a2,a2,false);
 a.equal(s.local.assets.wall,undefined);a.equal(s.remote.assets.wall,undefined);
 a.equal(s.remoteCopy(s.local).assets.wall.fileName,'wall.mp4');
 a.equal(s.localCopy(s.remote).assets.wall.fileName,'local.mp4');
 a2.notes[0].content='[video](qj://media/assets/wall.mp4)';
 a.ok(scope(sample(),a2,{},false).local.assets.wall);
});
test('实际文件夹同步往返：保留上一版和壁纸，暂存不回流，恢复后可再同步',async t=>{
 const root=fs.mkdtempSync(path.join(__dirname,'../build/sync511-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const folder=path.join(root,'remote'),dir=path.join(root,'data');
 for(const d of [folder,path.join(dir,'assets'),path.join(dir,'books')])fs.mkdirSync(d,{recursive:true});
 let local=sample();
 for(const f of ['photo.jpg','wall.mp4'])fs.writeFileSync(path.join(dir,'assets',f),f);
 const config={syncFolder:folder,syncWallpapers:true};
 const readJsonSync=(f,d)=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):d;
 const writeJsonSync=(f,d)=>fs.writeFileSync(f,JSON.stringify(d));
 const electron=require.resolve('electron'),before=require.cache[electron];
 require.cache[electron]={loaded:true,exports:{app:{getPath:()=>root},dialog:{}}};
 const backups=require('../electron/backups.cjs');
 if(before)require.cache[electron]=before;else delete require.cache[electron];
 const svc=backups({USERDATA:root,DATA_DIR:dir,readDataFileSafe:()=>structuredClone(local),ensureDirs:()=>{},
   backupsDir:()=>path.join(root,'backups'),config,saveConfig:()=>{},writeDataAtomic:d=>{local=d},
   readJsonSync,writeJsonSync,merge,generation:()=>0,getWindow:()=>null});
 const send=async()=>{const r=await svc.syncNow();a.notEqual(r.action,'error',r.detail)};
 const remote=()=>readJsonSync(path.join(folder,'data.json'));
 await send();const old=remote();a.ok(old.assets.wall);
 config.syncWallpapers=false;local.notes[0].content+=' revised';await send();
 a.deepEqual(readJsonSync(path.join(folder,'previous.json')),old);
 a.ok(remote().assets.wall);a.deepEqual(remote().settings.background,old.settings.background);
 const photo=path.join(dir,'assets','photo.jpg'),hold=path.join(dir,'.trash51',require('node:crypto').randomUUID());
 fs.mkdirSync(hold,{recursive:true});writeJsonSync(path.join(hold,'record.json'),{name:'photo.jpg',id:'photo'});
 fs.renameSync(photo,path.join(hold,'content'));delete local.assets.photo;
 await send();await send();
 a.equal(local.assets.photo,undefined);a.equal(remote().assets.photo,undefined);
 a.equal(fs.existsSync(photo),false);a.ok(fs.existsSync(path.join(folder,'assets','photo.jpg')));
 fs.renameSync(path.join(hold,'content'),photo);local.assets.photo=sample().assets.photo;
 await send();a.ok(remote().assets.photo);a.ok(remote().assets.wall);
 config.syncWallpapers=true;await send();a.ok(local.assets.wall);
});
