import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const base=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const markers=[]
const handler=async(req,res)=>{
 let text=''
 for await (const chunk of req)text+=chunk
 const request=JSON.parse(text)
 if(/(FIRST|SECOND)_SYNTHETIC_QUESTION/.test(text))markers.push(text.includes('SYNTHETIC_SOURCE_423'))
 const variant=JSON.stringify({stem:'掷均匀骰子，点数大于四的概率是多少？',options:['六分之一','三分之一','二分之一','五分之二'],answer:'B',explanation:'大于四的只有五和六，故有两个结果。'})
 const content=text.includes('只有一个选项正确')?variant:text.includes('自然语言')&&!text.includes('LaTeX 公式')?'结果为二分之一。':'观察所有等可能的结果。\n\n$P(A)=\\frac{3}{6}=\\frac{1}{2}$\n\n讲解结束。'
 if(request.stream){
  res.writeHead(200,{'content-type':'text/event-stream'})
  for(const part of [content.slice(0,8),content.slice(8)])res.write('data: '+JSON.stringify({choices:[{delta:{content:part}}]})+'\n\n')
  res.end('data: [DONE]\n\n')
 }else{
  res.writeHead(200,{'content-type':'application/json'})
  res.end(JSON.stringify({choices:[{message:{content}}]}))
 }
}
const server=createServer(handler)
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(43891,'127.0.0.1',resolve)})
try{
 for(const key of process.argv.slice(2)){
  const code=await new Promise((resolve,reject)=>{
   const proc=spawn(process.execPath,['tools/smoke.mjs','--name',key,'--jsfile','test/'+key+'.js','--wait','1400'],{cwd:base,windowsHide:true,stdio:'inherit'})
   proc.on('error',reject);proc.on('close',resolve)
  })
  if(code!==0)process.exitCode=1
 }
 if(process.argv.includes('ai-privacy511') && JSON.stringify(markers)!=='[true,false]')throw Error('Wrong material on subsequent AI request: '+markers)
}finally{server.close()}
