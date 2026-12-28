'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const fs=require('node:fs'),path=require('node:path');
const {lightData}=require('./transfer51.cjs');
const {refs}=require('./storage51.cjs');

// Only records in the common sync scope participate in deletion detection.
// Files outside that scope and the user's per-device settings stay on their own side.
function scope(local, remote, baseline, includeWallpaper) {
  const a=lightData(local,includeWallpaper);
  const b=remote ? lightData(remote,includeWallpaper) : null;
  const hidden=new Set();
  for(const [original,projected] of [[local,a],[remote,b]]){
    for(const id of Object.keys(original?.assets||{}))
      if(!Object.hasOwn(projected.assets,id))hidden.add(id);
  }
  if(hidden.size) {
    // A video used in a note is study material even if it is also a wallpaper.
    const catalog={...remote?.assets,...local.assets};
    for(const view of [a,b]){
      if(!view)continue;
      const used=references({...view,assets:catalog});
      for(const id of hidden)if(used(catalog[id].fileName).reason)hidden.delete(id);
    }
  }
  function filter(d,keep){
    return Object.fromEntries(Object.entries(d?.assets||{}).filter(([id])=>hidden.has(id)===keep));
  }
  a.assets=filter(local,false);
  if(b)b.assets=filter(remote,false);
  return {
    local:a,remote:b,base:{...baseline,assets:filter(baseline,false)},
    localCopy: result=>({...result,settings:local.settings,assets:{...filter(local,true),...result.assets}}),
    remoteCopy: result=>{
      const settings={...result.settings,sync:{auto:false,folder:'',lastSyncAt:null}};
      if(!includeWallpaper && remote?.settings?.background)settings.background=remote.settings.background;
      return {...result,settings,assets:{...filter(remote,true),...result.assets}};
    }
  };
}

function references(data) {
  return refs(null,{load:()=>data,historyRefs:()=>[]});
}

function inTrash(dir) {
  const rows=new Map(),trash=path.join(dir,'.trash51');
  if(!fs.existsSync(trash))return rows;
  for(const token of fs.readdirSync(trash)){
    if(!/^[a-f0-9-]{36}$/.test(token))continue;
    const folder=path.join(trash,token);
    if(!fs.existsSync(path.join(folder,'content')))continue;
    const row=JSON.parse(fs.readFileSync(path.join(folder,'record.json'),'utf8'));
    if(row.id)rows.set(row.id,row.name);
  }
  return rows;
}

function mergeAssets(local,remote,base,result,trash=new Map()){
  const assets={...remote.assets,...local.assets};
  const candidates=[];
  for(const [id,item] of Object.entries(assets)){
    const x=local.assets?.[id],y=remote.assets?.[id],z=base.assets?.[id];
    if(x && y){
      if(x.fileName!==y.fileName)throw Error('素材编号冲突，已停止同步，双方原件已保留');
      if(equal(x,z))assets[id]=y;
    }else if((z && equal(x||y,z)) || (!x && trash.get(id)===item.fileName)){
      candidates.push(id);
    }
  }
  if(candidates.length){
    const used=references({...result,assets});
    const remoteSettings=references({settings:remote.settings,assets});
    for(const id of candidates){
      const name=assets[id].fileName;
      if(!used(name).reason && !remoteSettings(name).reason)delete assets[id];
    }
  }
  // Never unlink a physical file during sync. Versions and other devices may need it.
  return assets;
}
module.exports={scope,mergeAssets,inTrash};
