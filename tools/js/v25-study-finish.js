(async()=>{
 const wait=(ms=300)=>new Promise(r=>setTimeout(r,ms));
 const t0=Date.now(); let modal=null;
 while(Date.now()-t0<40000){ modal=document.querySelector('.modal'); if(modal && /学习任务时间到/.test(modal.innerText)) break; await wait(300); }
 if(!modal) throw Error('finish modal did not appear');
 const head=modal.querySelector('h3')?.innerText||''; const text=modal.innerText;
 const buttons=[...modal.querySelectorAll('button')].map(b=>b.innerText.trim());
 const okBtn=[...modal.querySelectorAll('button')].find(b=>b.innerText.includes('知道了')); if(okBtn){okBtn.click(); await wait(500);} 
 await wait(1000);
 const loaded=await window.qj.loadData(); const s=(loaded.data?.studySessions||[]).find(x=>x.id==='s_test_notify')||{};
 let notif;
 try{notif=await window.qj.showNotification('Z-study · 通知测试','学习任务到点系统通知链路测试');}catch(e){notif='ERR '+e.message;}
 return JSON.stringify({head,text:text.slice(0,360),buttons,closed:!document.querySelector('.modal'),endedAt:s.endedAt||0,completed:s.completed,actual:s.actualMinutes,notif});
})()
