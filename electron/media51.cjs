'use strict'
const fs=require('node:fs'),{Readable}=require('node:stream')
module.exports=function media(request,file,type,size,cors,cache='no-cache'){
 const range=request.headers.get('range');
 let start=0,end=size-1
 const headers={...cors,'Content-Type':type,'Accept-Ranges':'bytes','Cache-Control':cache}
 if(range){
  const m=/^bytes=(\d*)-(\d*)$/i.exec(range.trim())
  const invalid=()=>new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+size}})
  if(!m||(!m[1]&&!m[2]))return invalid()
  if(m[1]){start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]))}
  else start=Math.max(0,size-Number(m[2]))
  if(start>end||!Number.isSafeInteger(start))return invalid()
  headers['Content-Range']='bytes '+start+'-'+end+'/'+size
 }
 headers['Content-Length']=String(size?end-start+1:0)
 const body=size&&request.method!=='HEAD'?Readable.toWeb(fs.createReadStream(file,{start,end,highWaterMark:65536}),{strategy:{highWaterMark:4}}):null
 return new Response(body,{status:range?206:200,headers})
}