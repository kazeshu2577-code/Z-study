(async()=>{
 const wait=(ms=300)=>new Promise(r=>setTimeout(r,ms));
 const nav=[...document.querySelectorAll('.nav-item')].find(b=>b.innerText.trim().includes('试卷')); nav.click(); await wait(700);
 const list=document.querySelectorAll('.paper-card').length;
 const body=document.querySelector('.papers-page')?.innerText.slice(0,500)||'';
 const edit=[...document.querySelectorAll('.paper-card button')].find(b=>b.innerText.includes('编辑'));
 edit?.click(); await wait(500);
 const editOpen=!!document.querySelector('.modal .paper-edit');
 if(editOpen){ const close=[...document.querySelectorAll('.modal button')].find(b=>b.getAttribute('aria-label')==='关闭'||b.innerText.trim()==='取消'); close?.click(); await wait(300); }
 return JSON.stringify({list,editOpen,body:body.slice(0,180)});
})()
