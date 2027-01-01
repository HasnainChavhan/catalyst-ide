import React from 'react'
import Monaco from './Monaco'
export default function Workspace(){
 return <div style={{height:500}}><style>{'.monaco-host{height:500px}'}</style><Monaco file={{fileName:'file.js',language:'javascript',code:'const a = 3'}} edit={()=>true}/></div>
}
