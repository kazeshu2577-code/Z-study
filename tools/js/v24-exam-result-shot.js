(async()=>{
 const wait=(ms=300)=>new Promise(r=>setTimeout(r,ms));
 const until=async(fn,timeout=10000)=>{const t=Date.now();while(Date.now()-t<timeout){const v=fn();if(v)return v;await wait(250);}throw Error('timeout');};
 [...document.querySelectorAll('.nav-item')].find(b=>b.innerText.trim().includes('试卷')).click(); await wait(700);
 [...document.querySelectorAll('.paper-card button')].find(b=>b.innerText.includes('进入试卷')).click();
 await until(()=>document.querySelector('.paper-detail-hero'));
 await until(()=>document.querySelector('.paper-history-row button'));
 [...document.querySelectorAll('.paper-history-row button')].find(b=>b.innerText.includes('查看结果')).click();
 await until(()=>document.querySelector('.paper-result-hero'));
 return JSON.stringify({qs:document.querySelectorAll('.paper-result-q').length,score:document.querySelector('.paper-score-big')?.innerText||''});
})()
