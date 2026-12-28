(async()=>{const wait=()=>new Promise(r=>setTimeout(r,600)),click=async t=>{let b;for(let k=0;k<15&&!b;k++){b=[...document.querySelectorAll('button')].find(b=>b.innerText.includes(t));if(!b)await wait()}if(!b)throw Error(t+' '+document.body.innerText.slice(-90));b.click();await wait()}
await click('试卷');await click('进入试卷');await click('开始答题');document.querySelector('.paper-answer-options input')?.click();await wait()
const draft=JSON.parse(localStorage.getItem('z3.exam.practice')||'{}')
if(!draft.startedAt)throw Error('no draft')
await click('今日学习');await click('试卷');await click('进入试卷');await click('继续答题');await click('交卷')
document.querySelector('.modal .btn.primary')?.click();await wait()
if(!document.querySelector('.paper-result-list'))throw Error('no result')
await click('错题本');if(!document.querySelector('.note30 input'))throw Error('wrong list')
const field=document.querySelector('.note30 input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'B');field.dispatchEvent(new Event('input',{bubbles:true}));await wait();await click('核对答案');if(!document.body.innerText.includes('重练答对 1/1'))throw Error('retry result');await click('加入间隔复习');await click('间隔复习');return document.body.innerText.slice(-260)})()