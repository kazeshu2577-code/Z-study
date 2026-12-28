(async()=>{
 const wait=(ms=300)=>new Promise(r=>setTimeout(r,ms));
 const until=async(fn,timeout=12000)=>{const t=Date.now();while(Date.now()-t<timeout){const v=fn();if(v)return v;await wait(250);}throw Error('timeout');};
 [...document.querySelectorAll('.nav-item')].find(b=>b.innerText.trim().includes('试卷')).click(); await wait(700);
 [...document.querySelectorAll('.paper-card button')].find(b=>b.innerText.includes('编辑')).click();
 await until(()=>document.querySelector('.modal .paper-edit'));
 return JSON.stringify({rows:document.querySelectorAll('.modal .paper-q-edit').length,title:document.querySelector('.modal .paper-edit-meta input')?.value||''});
})()
