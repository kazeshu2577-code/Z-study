import {useEffect,useState} from 'react'
import {Archive,Database,FolderOpen,ShieldCheck,HardDrive} from 'lucide-react'
import {flushPendingSave,useApp} from '../../state/store'
import {api,assetUrl} from '../../lib/api'
import {formatBytes,fmtFullDateTime} from './helpers'
import {ToggleRow} from './controls'
import {usePro} from '../../Mode'
import './storage51.css'

type Entry={name:string;id:string;title:string;size:number;mtime:number;reason:string;duplicate?:string;at:number;token:string}
type Report={base:string;db:string;backup:string;pending:boolean;sync:boolean;trash:Entry[]}
type Pulse={phase:string;done:number;total:number;available?:number;eta?:number}
type Model={path:string;name:string;size:number}
type Bridge={storage51<T>(op:string,payload?:unknown):Promise<T>;transfer51(cb:(p:Pulse|null)=>void):()=>void}
const bridge=()=>api() as unknown as Bridge
const size=(entries:Entry[])=>formatBytes(entries.reduce((n,r)=>n+r.size,0))
function preview(r:Entry){
 if(/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(r.name))return <img loading="lazy" alt="" src={assetUrl(r.name)}/>
 if(/\.(mp4|m4v|mov|webm)$/i.test(r.name))return <video preload="metadata" src={assetUrl(r.name)+'#t=0.2'} muted playsInline/>
 return <Archive size={24}/>
}
export default function Storage51({externalBusy}:{externalBusy:boolean}){
 const [state,setState]=useState<Report>(),[status,setStatus]=useState<Pulse|null>(),[working,setWorking]=useState(''),[msg,info]=useState(''),[error,warn]=useState(''),[rows,save]=useState<Entry[]>(),[models,items]=useState<Model[]>(),[marked,check]=useState<string[]>([]),[more,limit]=useState(30);
 const pro=usePro();
 const busy=!!working||externalBusy||!!status;
 const refresh=()=>bridge().storage51<Report>('state').then(setState)
 useEffect(()=>{void refresh().catch(e=>warn(String(e)));return bridge().transfer51(setStatus)},[])
 const select=rows?.filter(x=>!x.reason&&marked.includes(x.name))||[],redundant=rows?.filter(x=>x.duplicate)||[]
 async function act(op:string,payload?:unknown){
 if(busy)return
 if(op==='trash'&&!confirm('将 '+select.length+' 项未使用素材移入暂存区？七天内不能彻底删除，随时可恢复。'))return
 if(op==='merge'&&!confirm('将内容完全相同的副本合并为共享文件。原文件名和所有引用保留。合并后，请在应用中更换素材，不要在外部直接改写文件。'))return
 if(op==='move'&&!confirm('将电子书与素材复制至新目录。下次启动前会校验文件，保留原文件用于回退。请在复制完后退出托盘并重启。'))return
 if(op==='purge'&&!confirm('永久删除这项暂存素材？此操作无法撤销。'))return
 setWorking(op);info('');warn('');
 try{
 flushPendingSave();
 const result=await bridge().storage51<any>(op,payload)
 if(op==='scan'){save(result);check([]);limit(30)}
 if(op==='models')items(result)
 if((op==='light'||op==='delta')&&result)info('已写入 '+formatBytes(result.size)+' · '+result.path)
 if(op==='move'&&result)info('已校验。请退出托盘并重启，启用 '+result)
 if(op==='merge')info('已合并 '+formatBytes(result)+' 的重复内容。原有链接继续有效。')
 if(op==='trash'||op==='restore'){
 const store=useApp.getState()
 store.updateData(d=>{if(op==='trash'){for(const id of result)delete d.assets[id]}else if(result.meta)d.assets[result.id]=result.meta})
 flushPendingSave();info(op==='trash'?'已暂存 '+result.length+' 项':'素材已恢复')
 }
 if(['trash','restore','purge','merge'].includes(op)){save(await bridge().storage51<Entry[]>('scan'));check([])}
 await refresh()
 }catch(e){warn(String((e as Error)?.message||e).replace(/^Error invoking remote method.*?Error: /,''))}
 finally{setWorking('');setStatus(null)}
 }
 return <div className="shelf51">
 <div className="s51-db"><Database size={15}/><div>实时学习库 <small>{state?.db}</small></div></div>
 <div className="s51-tools">
 <button className="btn sm" disabled={busy} onClick={()=>act('scan')}><HardDrive size={15}/>扫描素材</button>
 <button className="btn sm" disabled={busy} onClick={()=>act('light')}>轻量备份</button>
 <button className="btn sm" disabled={busy} onClick={()=>act('delta')}>增量备份</button>
 </div>
 <small>轻量包保留教材和学习附件，跳过仅作装饰的壁纸。增量备份写入备份目录的 incremental51 文件夹，迁移时请连同 blobs 一起复制。下方可导出完整包。</small>
 {(status||working)&&<div className="s51-progress" role="status"><b>{status?.phase||(working==='models'?'统计模型占用':'正在处理')}</b>
 <progress value={status?.done} max={status?.total||1}/>{status?.total?<span>{Math.min(100,Math.floor(status.done/status.total*100))}%</span>:null}
 {status?.eta!=null&&status.eta>0&&<small>约剩 {status.eta>60?Math.ceil(status.eta/60)+' 分钟':status.eta+' 秒'}</small>}
 {status?.available!=null&&<small>目标盘可用 {formatBytes(status.available)}</small>}</div>}
 {msg&&<div className="s51-msg" role="status">{msg}</div>}{error&&<div className="s51-msg" role="alert">{error}</div>}
 {rows&&<div className="s51-scan">
 <div className="row-between"><b>{rows.length} 项素材 · 逻辑大小 {size(rows)}</b>
 <button className="btn sm" disabled={busy||!redundant.length} onClick={()=>act('merge')}>合并重复 · {size(redundant)}</button></div>
 <small>同盘相同内容共享存储，保留旧链接。正在使用、历史引用及新导入的文件受保护。</small>
 <div className="s51-scroll">
 {rows.slice(0,more).map(r=><label key={r.name} title={r.name}>
 <input type="checkbox" aria-label={'选择 '+r.title} checked={marked.includes(r.name)} disabled={!!r.reason||busy} onChange={e=>check(e.target.checked?[...marked,r.name]:marked.filter(n=>n!==r.name))}/>
 {preview(r)}<div><b>{r.title}</b><small>{r.reason||'未使用'}{r.duplicate?' · 内容重复':''} · {fmtFullDateTime(r.mtime)}</small></div><small>{formatBytes(r.size)}</small>
 </label>)}
 {more<rows.length&&<button className="btn sm" onClick={()=>limit(v=>v+40)}>显示更多</button>}
 </div>
 <div className="row-between"><button className="btn sm ghost" disabled={busy} onClick={()=>check(marked.length?[]:rows.filter(r=>!r.reason).map(r=>r.name))}>{marked.length?'取消选择':'选择所有未使用项'}</button><button className="btn sm" disabled={busy||!select.length} onClick={()=>act('trash',marked)}>移入暂存区 · {size(select)}</button></div>
 </div>}
 {!!state?.trash.length&&<details><summary>暂存区 · {state.trash.length} 项</summary><small>七天内可恢复，之后可手动彻底删除。暂存内容不随备份导出。</small>
 {state.trash.map(r=><div className="row-between" key={r.token}><span>{r.title} · {formatBytes(r.size)}</span><button className="btn sm" disabled={busy} onClick={()=>act('restore',r.token)}>恢复</button><button className="btn sm danger" disabled={busy||Date.now()-r.at<604800000} onClick={()=>act('purge',r.token)}>彻底删除</button></div>)}</details>}
 <details><summary>资料库位置与同步范围</summary>
 <ToggleRow label="同步壁纸" desc="默认只同步学习资料，保留网盘中已有的壁纸和登记。" checked={!!state?.sync} onChange={v=>act('preferences',v)}/>
 <div className="s51-tools"><button className="btn sm" onClick={()=>act('move')} disabled={busy||state?.pending}>{state?.pending?'重启后校验资料库':'迁移教材与素材'}</button>
 {pro&&<button className="btn sm" disabled={busy} onClick={()=>act('models')}>检查语音与模型存储</button>}</div>
 <small>迁移时保留原目录，实时学习库仍保存在本机。独立备份语音环境和声纹。</small>
 {models&&<div className="s51-models"><b><ShieldCheck size={15}/> 模型与原声 · 单独保存</b>
 {models.map(m=><div className="row-between" key={m.path}><span>{m.name} · {formatBytes(m.size)}</span><button className="btn sm ghost" onClick={()=>api().openFolder(m.path)}><FolderOpen size={13}/>打开</button></div>)}
 {!models.length&&<small>尚未安装本地模型。</small>}</div>}
 </details>
 </div>
}
