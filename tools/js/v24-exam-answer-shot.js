(async()=>{
 const wait=(ms=300)=>new Promise(r=>setTimeout(r,ms));
 const until=async(fn,timeout=10000)=>{const t=Date.now();while(Date.now()-t<timeout){const v=fn();if(v)return v;await wait(250);}throw Error('timeout');};
 [...document.querySelectorAll('.nav-item')].find(b=>b.innerText.trim().includes('试卷')).click(); await wait(700);
 [...document.querySelectorAll('.paper-card button')].find(b=>b.innerText.includes('进入试卷')).click();
 await until(()=>document.querySelector('.paper-detail-hero'));
 [...document.querySelectorAll('.paper-detail-hero button')].find(b=>b.innerText.includes('开始答题')||b.innerText.includes('重新作答')).click();
 await until(()=>document.querySelector('.paper-answer-sheet'));
 return JSON.stringify({q:document.querySelectorAll('.paper-question').length});
})()
