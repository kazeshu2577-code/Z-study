(async()=>{
 const wait=(ms=300)=>new Promise(r=>setTimeout(r,ms));
 const until=async(fn,timeout=12000)=>{const t=Date.now();while(Date.now()-t<timeout){const v=fn();if(v)return v;await wait(250);}throw Error('timeout');};
 [...document.querySelectorAll('.nav-item')].find(b=>b.innerText.trim().includes('试卷')).click(); await wait(700);
 [...document.querySelectorAll('.button,button')].find(b=>b.innerText.trim().includes('AI 生成试卷')).click();
 await until(()=>document.querySelector('.modal select[aria-label="选择出题材料"]'));
 const sel=document.querySelector('.modal select[aria-label="选择出题材料"]');
 const vals=[...sel.options].map(o=>o.value).filter(Boolean);
 const book=V=>V.startsWith('book:');
 const val=vals.find(book); if(!val) throw Error('no book options: '+JSON.stringify(vals.slice(0,5)));
 const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set; set.call(sel,val); sel.dispatchEvent(new Event('change',{bubbles:true}));
 await wait(500);
 const mat=document.querySelector('.modal textarea.paper-material')?.value||'';
 const label=document.querySelector('.modal .paper-source-title')?.innerText||'';
 return JSON.stringify({vals:vals.filter(book).length,label,materialLen:mat.length,excerpt:mat.slice(0,60)});
})()
