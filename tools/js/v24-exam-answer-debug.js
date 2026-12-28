(async()=>{
 const wait=(ms=300)=>new Promise(r=>setTimeout(r,ms));
 const nav=[...document.querySelectorAll('.nav-item')].find(b=>b.innerText.trim().includes('试卷')); nav.click(); await wait(800);
 const out={cards:document.querySelectorAll('.paper-card').length, btns:[...document.querySelectorAll('.paper-card button')].map(b=>b.innerText)};
 const enter=[...document.querySelectorAll('.paper-card button')].find(b=>b.innerText.includes('进入试卷')); out.enter=!!enter; if(enter) enter.click();
 for(let i=0;i<20;i++){ await wait(300); if(document.querySelector('.paper-detail-hero')) break; }
 out.hero=!!document.querySelector('.paper-detail-hero'); out.body=document.querySelector('.content')?.innerText.slice(0,500)||'';
 out.detailBtns=[...document.querySelectorAll('.paper-detail-hero button, .paper-detail-head button')].map(b=>b.innerText);
 return JSON.stringify(out);
})()
