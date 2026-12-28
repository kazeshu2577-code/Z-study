(async()=>{
 const wait=(ms=300)=>new Promise(r=>setTimeout(r,ms));
 const until=async(fn,label,timeout=20000)=>{const t=Date.now();while(Date.now()-t<timeout){try{const v=fn();if(v)return v;}catch{}await wait(250);}throw Error('timeout '+label);};
 [...document.querySelectorAll('.nav-item')].find(b=>b.innerText.includes('电子书')).click(); await wait(800);
 window.dispatchEvent(new CustomEvent('qj:open-book',{detail:{id:'b_test_txt24'}}));
 await until(()=>document.querySelector('.qj-reader'),'reader');
 const btn=await until(()=>[...document.querySelectorAll('.qj-rtop button')].find(b=>b.innerText.includes('AI 出卷')),'txt AI exam btn');
 btn.click(); await until(()=>document.querySelector('.modal .paper-gen'),'dialog');
 const mat=document.querySelector('.modal textarea.paper-material')?.value||'';
 return JSON.stringify({btnText:btn.innerText,label:document.querySelector('.modal .paper-source-title')?.innerText||'',materialLen:mat.length,hasMarkov:mat.includes('马尔可夫')});
})()
