(async()=>{
 const wait=(ms=300)=>new Promise(r=>setTimeout(r,ms));
 const until=async(fn,label,timeout=180000)=>{const t=Date.now();while(Date.now()-t<timeout){try{const v=fn();if(v)return v;}catch{}await wait(300);}throw Error('timeout '+label);};
 [...document.querySelectorAll('.nav-item')].find(b=>b.innerText.includes('电子书')).click(); await wait(700);
 window.dispatchEvent(new CustomEvent('qj:open-book',{detail:{id:'b_2778a3537b58'}}));
 await until(()=>document.querySelector('.qj-reader'),'reader',15000);
 const rb=await until(()=>[...document.querySelectorAll('.z-pdf button')].find(b=>b.innerText.includes('范围出卷')),'range button',30000);
 rb.click();
 const modal=await until(()=>document.querySelector('.modal'),'range modal',4000);
 const nums=[...document.querySelectorAll('.modal input[type=number]')];
 const defaults=nums.map(n=>n.value);
 const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
 set.call(nums[0],'148'); nums[0].dispatchEvent(new Event('input',{bubbles:true})); nums[0].dispatchEvent(new Event('change',{bubbles:true}));
 set.call(nums[1],'148'); nums[1].dispatchEvent(new Event('input',{bubbles:true})); nums[1].dispatchEvent(new Event('change',{bubbles:true}));
 await wait(200);
 [...document.querySelectorAll('.modal button')].find(b=>b.innerText.includes('收集并出卷')).click();
 await until(()=>document.querySelector('.modal .paper-gen') && (document.querySelector('.modal textarea.paper-material')?.value||'').length>50,'range exam dialog',180000);
 const mat=document.querySelector('.modal textarea.paper-material').value;
 return JSON.stringify({defaults,label:document.querySelector('.modal .paper-source-title')?.innerText||'',materialLen:mat.length,preview:mat.slice(0,70)});
})()
