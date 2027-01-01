import React,{useState,useEffect} from 'react'
import {analyzeSource} from './utils/analyzeSource.js'

export const pages=['Overview','Editor','Review','Tasks','Activity','Settings']
export function usePage(){
 const read=()=>pages.find(x=>x.toLowerCase()===location.hash.slice(2))||'Overview'
 const [page,set]=useState(read)
 useEffect(()=>{
  const go=()=>{set(read());window.scrollTo(0,0)}
  window.addEventListener('hashchange',go)
  return ()=>window.removeEventListener('hashchange',go)
 },[])
 useEffect(()=>{document.title=page+' · Catalyst IDE'},[page])
 return [page,target=>{location.hash='/'+target.toLowerCase()}]
}
export function Navigation({page}){
 return <nav aria-label="Workspace pages">{pages.map(label=><a key={label} aria-current={label===page?'page':undefined} href={'#/'+label.toLowerCase()}>{label}</a>)}</nav>
}
export function Heading({label,children}){
 return <div className="section-title"><div><small>CATALYST / WORKSPACE</small><h1>{label}</h1></div>{children}</div>
}
function Graphic(){
 return <svg viewBox="0 0 340 220" aria-hidden="true">
 <defs>
 <linearGradient id="layer" x2="1" y2="1"><stop stopColor="#3a99bb"/><stop offset="1" stopColor="#13505b"/></linearGradient>
 <pattern id="grid" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#98dbda" opacity=".4"/></pattern>
 </defs>
 <rect width="340" height="220" fill="url(#grid)"/>
 {[65,34,3].map((y,i)=><g key={y} transform={'translate(0 '+y+')'}><path d="M55 79 L162 21 Q171 16 180 21 L286 79 Q295 85 286 91 L180 149 Q171 154 162 149 L55 91 Q46 85 55 79Z" stroke="#65e6cb" fill={i===2?'url(#layer)':'#0a3041'} strokeWidth="1.6"/></g>)}
 <path d="M145 73 l-29 15 29 15 M197 73 l29 15 -29 15 M182 61 l-21 54" stroke="#b1ffe4" strokeWidth="6" strokeLinecap="round" fill="none"/>
 </svg>
}
export function Overview({state,go,open,choose,github}){
 const [q,query]=useState(''),[scan,setScan]=useState(null)
 const lines=state.files.reduce((n,f)=>n+(f.code?f.code.split('\n').length:0),0)
 const filtered=state.files.filter(f=>(f.fileName+' '+f.code).toLowerCase().includes(q.toLowerCase()))
 const complete=state.tasks.filter(t=>t.done).length
 return <div className="sheet">
 <Heading label="Project overview"><button onClick={()=>go('Settings')}>Restore backup</button></Heading>
 <section className="hero"><div><small>LOCAL WORKSPACE</small>
 <h2>{lines?'Continue your project':'Start with your code'}</h2>
 <p>{lines?state.active:'Open a local folder or select files from a public repository. Review every change before it reaches your project.'}</p>
 <div className="actions"><button className="primary" onClick={()=>go('Editor')}>Open editor</button><button onClick={github}>Import GitHub</button><button onClick={choose}>Open folder</button></div>
 </div><Graphic/></section>
 <div className="numbers">{[['Files',state.files.length],['Lines of code',lines.toLocaleString()],['Tasks complete',complete+' / '+state.tasks.length],['Project size',Math.ceil(state.files.reduce((n,f)=>n+new Blob([f.code]).size,0)/1024)+' KB']].map(([k,v])=><article key={k}><small>{k}</small><strong>{v}</strong></article>)}</div>
 <article className="surface"><div className="title"><h2>Project files</h2>
 <input type="search" aria-label="Search filenames and code" placeholder="Search filenames and code" value={q} onChange={e=>query(e.target.value)}/>
 <button onClick={()=>setScan(state.files.map(f=>analyzeSource(f.code,f.language)))}>Check all files</button></div>
 {filtered.map(f=><div className="file-row" key={f.fileName}><button onClick={()=>open(f.fileName)}>{f.fileName}</button><small>{f.language}</small><small>{scan?(f.language==='text'?'Text only':scan[state.files.indexOf(f)].ok?'Valid syntax':'Syntax error'):f.code.length+' chars'}</small></div>)}
 {!filtered.length&&<p>No files match your search.</p>}</article></div>
}
export function Board({state,update,log}){
 const [task,setTask]=useState('')
 const stages=['To do','In progress','Complete']
 function move(t,i){
  update({...state,tasks:state.tasks.map(x=>x===t?{...x,done:i===2,working:i===1}:x)})
  log(t.title+' · '+stages[i])
 }
 return <div className="sheet"><Heading label="Task board"><span>{state.tasks.length} / 80 tasks</span></Heading>
 <form className="actions add-task" onSubmit={e=>{
  e.preventDefault()
  if(task.trim()&&state.tasks.length<80){
   update({...state,tasks:[...state.tasks,{id:crypto.randomUUID(),title:task.trim(),done:false}]})
   log('Created task · '+task.trim());setTask('')
  }
 }}><input aria-label="Task title" placeholder="Add a development task" value={task} maxLength={160} onChange={e=>setTask(e.target.value)}/><button className="primary" disabled={!task.trim()||state.tasks.length>=80}>Add</button></form>
 <div className="board">{stages.map((stage,i)=>{
  const items=state.tasks.filter(t=>(t.done?2:t.working?1:0)===i)
  return <section key={stage} className="surface"><h2>{stage} · {items.length}</h2>
  {items.map(t=><article key={t.id}><strong>{t.title}</strong><div className="actions">
  <select aria-label={'Move '+t.title} value={i} onChange={e=>move(t,+e.target.value)}>{stages.map((s,n)=><option key={s} value={n}>{s}</option>)}</select>
  <button onClick={()=>{if(confirm('Delete task?')){update({...state,tasks:state.tasks.filter(x=>x!==t)});log('Deleted task')}}}>Delete</button>
  </div></article>)}{!items.length&&<p>{['Add a task above to start.','Move a task here when you start work.','Completed tasks appear here.'][i]}</p>}</section>
 })}</div></div>
}
export function Activity({events,clear,download}){
 const [q,filter]=useState('')
 const rows=events.filter(e=>e.text.toLowerCase().includes(q.toLowerCase()))
 return <div className="sheet"><Heading label="Activity"><div className="actions"><button disabled={!events.length} onClick={()=>download(JSON.stringify(rows,null,2),'session.json')}>Export log</button><button disabled={!events.length} onClick={clear}>Clear</button></div></Heading>
 <article className="surface"><div className="title"><h2>Current session · {rows.length} events</h2><input aria-label="Filter activity" placeholder="Filter activity" value={q} onChange={e=>filter(e.target.value)}/></div>
 <p>The latest 50 events stay in this tab until you reload.</p>
 {rows.map((e,i)=><div className="file-row" key={i}><small>{e.time}</small><span>{e.text}</span></div>)}
 {!rows.length&&<p>No matching events. Import a file, check syntax or update a task.</p>}</article></div>
}
