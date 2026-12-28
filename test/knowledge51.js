(async()=>{
 const wait=n=>new Promise(r=>setTimeout(r,n)),q=s=>document.querySelector(s),btn=t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t)
 const check=(x,msg)=>{if(!x)throw Error(msg+' '+document.body.innerText.slice(-420))}
 check(q('[aria-label="今日补弱"]')?.innerText.includes('等可能事件'),'suggestion')
 const nav=q('[data-nav=review]')||btn('间隔复习');check(nav,'review');nav.click();await wait(640)
 check(btn('掌握情况'),'dashboard');btn('掌握情况').click();await wait(430)
 q('.kb-item51 summary').click();await wait(450)
 const text=q('.kb51').innerText
 for(const t of ['查看原题','等可能事件','失分 1 次','遗忘 2 次','教材','笔记','复习卡','查看反思','练习这个知识点'])check(text.includes(t),t)
 return text
})()