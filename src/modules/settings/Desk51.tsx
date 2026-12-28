import { useState } from 'react'
import {deskKeys, useHiddenTools, setHiddenTools, resumeEnabled, setResume, type Tool} from '../../lib/desk51'
export default function Desk51({pro}:{pro:boolean}){
 const [enabled,change]=useState(resumeEnabled)
 const hidden=useHiddenTools().split(' ').filter(Boolean)
 return <div className="desk51">
 <label><input type="checkbox" checked={enabled} onChange={e=>{setResume(e.target.checked);change(e.target.checked)}}/>重新打开时恢复学习现场</label>
 <small>在本机记住页面、标签与分屏，回到上次打开的书、笔记或试卷。只有在 AI 助手里同意保留问答后，才会记住对话和输入草稿。不会自动发送。</small>
 {pro&&<details><summary>自定义顶部工具栏</summary><div className="desk51-grid">
 {(Object.keys(deskKeys) as Tool[]).map(key=><label key={key}><input type="checkbox" checked={!hidden.includes(key)} onChange={e=>setHiddenTools(e.target.checked?hidden.filter(x=>x!==key):hidden.concat(key))}/>{deskKeys[key]}</label>)}
 </div><div className="row-between"><small>隐藏按钮后仍可使用快捷键。导航项可在侧栏调整。</small><button className="btn sm" onClick={()=>setHiddenTools([])}>恢复默认</button></div></details>}
 </div>
}