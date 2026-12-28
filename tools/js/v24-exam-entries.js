(async()=>{
 const wait=(ms=300)=>new Promise(r=>setTimeout(r,ms));
 const until=async(fn,label,timeout=30000)=>{const t=Date.now();while(Date.now()-t<timeout){try{const v=fn();if(v)return v;}catch{}await wait(300);}throw Error('timeout '+label);};
 const click=(text,root=document)=>[...root.querySelectorAll('button')].find(b=>b.innerText.trim().includes(text))?.click();
 const out={};
 // Notes entry
 document.querySelector('.nav-item:nth-child(6)')?.click();
 const navNotes=[...document.querySelectorAll('.nav-item')].find(b=>b.innerText.includes('笔记'));
 if(navNotes) navNotes.click();
 await wait(900);
 const noteEl=document.querySelector('.qj-note-main');
 out.noteList=!!noteEl; if(noteEl){noteEl.click(); await wait(800);}
 const tools=[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='学习工具');
 out.toolsBtn=!!tools; if(tools){tools.click(); await wait(500);}
 out.hasExamButton=!![...document.querySelectorAll('.modal button')].find(b=>b.innerText.includes('AI 生成试卷'));
 const examBtn=[...document.querySelectorAll('.modal button')].find(b=>b.innerText.includes('AI 生成试卷'));
 if(examBtn){examBtn.click(); await wait(700);}
 out.noteDialog=!!document.querySelector('.modal .paper-gen'); out.noteMaterial=document.querySelector('.modal textarea.paper-material')?.value.length||0;
 out.noteSource=document.querySelector('.modal .paper-source-title')?.innerText||'';
 const cancel=[...document.querySelectorAll('.modal-foot button')].find(b=>b.innerText.trim()==='取消'); if(cancel){cancel.click(); await wait(400);}
 // AI assistant shortcut with selected note context
 const aiBtn=document.querySelector('.topbar button[aria-label="AI 学习助手"]'); out.aiBtn=!!aiBtn;
 if(aiBtn){aiBtn.click(); await wait(600); out.aiExamButton=!![...document.querySelectorAll('.modal button')].find(b=>b.innerText.includes('AI 出卷')); const ex=[...document.querySelectorAll('.modal button')].find(b=>b.innerText.includes('AI 出卷')); if(ex){ex.click(); await wait(700);} out.aiExamDialog=!!document.querySelector('.modal .paper-gen'); out.aiExamMaterial=document.querySelector('.modal textarea.paper-material')?.value.length||0; const cc=[...document.querySelectorAll('.modal-foot button')].find(b=>b.innerText.trim()==='取消'); if(cc){cc.click(); await wait(400);} }
 // PDF reader entry
 const navBooks=[...document.querySelectorAll('.nav-item')].find(b=>b.innerText.includes('电子书')); if(navBooks) navBooks.click();
 await wait(700);
 window.dispatchEvent(new CustomEvent('qj:open-book',{detail:{id:'b_2778a3537b58'}}));
 await until(()=>document.querySelector('.qj-reader'),'pdf reader',15000);
 const examPdf=await until(()=>[...document.querySelectorAll('.z-pdf button')].find(b=>b.innerText.includes('AI 出卷')),'pdf AI exam button',30000);
 out.pdfBtn=!!examPdf; examPdf.click();
 await until(()=>document.querySelector('.modal .paper-gen'),'pdf exam dialog',5000);
 out.pdfDialog=true; out.pdfMaterial=document.querySelector('.modal textarea.paper-material')?.value.length||0; out.pdfSource=document.querySelector('.modal .paper-source-title')?.innerText||'';
 return JSON.stringify(out);
})()
