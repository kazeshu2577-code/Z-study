(async()=>{
 const wait=(ms=300)=>new Promise(r=>setTimeout(r,ms));
 const until=async(fn,t=15000)=>{const s=Date.now();while(Date.now()-s<t){try{const v=fn();if(v)return v;}catch{}await wait(250);}throw Error('timeout');};
 const setVal=(el,val)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,val);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};
 [...document.querySelectorAll('.nav-item')].find(b=>b.innerText.trim().includes('试卷')).click(); await wait(700);
 [...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='AI 生成试卷').click();
 await until(()=>document.querySelector('.modal select[aria-label="选择出题材料"]'));
 const sel=document.querySelector('.modal select[aria-label="选择出题材料"]');
 const opt=[...sel.options].find(o=>o.value.startsWith('book:')&&o.textContent.includes('概率论基础'));
 Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(sel,opt.value); sel.dispatchEvent(new Event('change',{bubbles:true}));
 await until(()=>document.querySelector('.modal .paper-book-range'));
 let range=document.querySelector('.modal .paper-book-range'); let nums=[...range.querySelectorAll('input[type=number]')];
 setVal(nums[0],'1'); setVal(nums[1],'999'); await wait(500);
 const out={vals:[nums[0].value,nums[1].value]};
 const btn=[...range.querySelectorAll('button')].find(b=>b.innerText.includes('读取所选页')); out.btn=btn.innerText; btn.click();
 await wait(2000);
 range=document.querySelector('.modal .paper-book-range'); out.after=range?range.innerText.slice(-400):'no range'; out.mat=(document.querySelector('.modal textarea.paper-material')?.value||'').length;
 return JSON.stringify(out);
})()
