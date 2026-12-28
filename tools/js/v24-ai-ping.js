(async()=>{
  const base='https://api.deepseek.com/v1';
  let out={};
  try{out.key=await window.qj.keyStatus(base,null);}catch(e){out.keyErr=String(e)}
  const t=Date.now();
  try{
    const r=await window.qj.aiChat({baseUrl:base,model:'deepseek-chat',apiKey:'',messages:[{role:'user',content:'只回复 OK 两个字'}]});
    out.elapsed=Date.now()-t; out.ok=r.ok; out.err=r.error||''; out.text=(r.text||'').slice(0,200);
  }catch(e){out.err=String(e);out.elapsed=Date.now()-t}
  return JSON.stringify(out);
})()
