(async()=>{
 const api=window.qj
 const {data,generation,dataDir}=await api.loadData()
 if(!dataDir.includes('test-profile'))throw Error('test only')
 const book=data.books.find(x=>x.title==='probability51')
 if(!book)throw Error('run pdf51 first')
 const now=Date.now(),topic='等可能事件',subject='概率论'
 const origin={topic,subject,label:'概率入门 · 第 6 页',book:book.id,location:'6',text:'在等可能的结果里计算概率'}
 const exam={id:'practice',title:'概率论 · 自测',sourceKind:'book',sourceBookId:book.id,sourceLocation:'6',sourceLabel:'概率入门',subject,createdAt:now,updatedAt:now,durationMin:25,questions:[{id:'ex47',type:'single',stem:'掷一枚均匀的骰子，点数为偶数的概率是多少？',options:['三分之一','二分之一','三分之二','六分之一'],answer:'B',score:100,explanation:'6 种结果中，3 种是偶数。',origin}]}
 const attempt={id:'try51',paperId:exam.id,startedAt:now-150000,submittedAt:now,updatedAt:now,durationSec:150,answers:{ex47:'A'},scores:{ex47:0},totalScore:0,maxScore:100,topics:{ex47:topic},snapshot:exam,reflections:{ex47:['需要先画出完整的样本空间。']}}
 const src={...origin,questionId:'ex47',paperId:'practice',attemptId:'try51'}
 const flashcards=[{id:'card51',prompt:'掷出偶数的概率',answer:'$\\frac{1}{2}$',subject,source:src,sourceBookId:book.id,reps:4,ease:2.5,intervalDays:2,lapses:2,dueAt:now-90000000,createdAt:now-400000000,updatedAt:now}]
 const long=Array.from({length:168},(_,i)=>'## 第 '+(i+1)+' 节　概率练习\n\n> 设各个事件发生的机会相同。计算正面恰好出现 $k$ 次的概率。\n\n$$\nP(X=k)=\\binom{n}{k}p^k(1-p)^{n-k}\n$$\n\n| 结果 | 概率 |\n| --- | --- |\n|正面| $\\frac{1}{2}$ |\n\n').join('')
 const notes=Array.from({length:316},(_,i)=>({id:'n51-'+i,title:i===0?'概率论 · 学习笔记':'复习材料 '+i,folderId:null,createdAt:now-i*50,updatedAt:now-i*50,content:i===0?long:'第 '+i+' 篇笔记',tags:['数学'],...(i?{}:{studySources:[src]})}))
 const groups={}
 for(const [kind,put]of Object.entries({notes,papers:[exam],paperAttempts:[attempt],flashcards})){
  const ids=new Set(put.map(x=>x.id));groups[kind]={put,drop:[],order:[...ids,...data[kind].map(x=>x.id).filter(id=>!ids.has(id))]}
 }
 const r=await api.saveData({generation,groups,values:{meta:{put:{updatedAt:now},drop:[]}}})
 const after=(await api.loadData()).data
 if(after.notes.length<316||!after.paperAttempts.length)throw Error('patch failed')
 return [after.notes.length,after.paperAttempts.length,after.flashcards.length,r?.generation]
})()