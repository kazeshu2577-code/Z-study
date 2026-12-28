const {spawn}=require('node:child_process')
const http=require('node:http')
const server=http.createServer((req,res)=>{
 let body=''
 req.on('data',d=>body+=d)
 req.on('end',()=>{
 if(req.url!='/v1/chat/completions'||!body.includes('JSON')){res.writeHead(400);res.end();return}
 res.setHeader('Content-Type','application/json')
 res.end(JSON.stringify({choices:[{message:{content:JSON.stringify([{q:'本机题目 '+Date.now(),a:'参考答案'},{q:'第二题',a:'答案二'}])}}]}))
 })
})
server.listen(0,'127.0.0.1',()=>{
 const test=`(async()=>{
 const wait=n=>new Promise(r=>setTimeout(r,n))
 const click=async text=>{
 const btn=[...document.querySelectorAll('button')].find(b=>b.innerText.trim()===text)
 if(!btn||btn.disabled)throw Error('Missing '+text+' '+document.body.innerText.slice(-180))
 btn.click();await wait(300)
 }
 localStorage.setItem('qj-ai-config',JSON.stringify({baseUrl:'http://127.0.0.1:${server.address().port}/v1',model:'mock'}))
 await click('间隔复习');await click('AI 自测')
 const before=(await window.qj.loadData()).data.flashcards.length
 await click('发送');await wait(500)
 if((await window.qj.loadData()).data.flashcards.length!==before)throw Error('added unconfirmed')
 await click('确认加入复习');await wait(550)
 const saved=(await window.qj.loadData()).data.flashcards
 if(saved.length!==before+1||saved[0].answer!=='参考答案')throw Error('card not saved')
 localStorage.removeItem('qj-ai-config')
 return 'local stub -> AI quiz preview -> confirm one card OK'
 })()`
 spawn(process.execPath,['tools/smoke.mjs','--name','ai','--js',test,'--wait','1600'],{stdio:'inherit'}).on('exit',()=>server.close())
})
