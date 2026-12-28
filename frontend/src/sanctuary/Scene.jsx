import { useEffect, useRef, useState } from 'react'
import { RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useTheme } from '../context/ThemeContext'
import './scene.css'

export default function Scene({kind,model,activate,still=false}) {
  const holder=useRef(null)
  const live=useRef(null)
  const [status,setStatus]=useState('loading')
  const {l}=useLanguage()
  const {reducedMotion,saveData}=useTheme()
  useEffect(()=>{
    if (saveData) return
    let active=true
    const node=holder.current
    const control=new AbortController()
    const lost=e=>{ e.preventDefault();setStatus('failed') }
    node.addEventListener('webglcontextlost',lost)
    import('./threeScene').then(async ({createScene})=>{
      if(!active) return
      const view=createScene(node,kind,control.signal)
      live.current=view
      await view.ready
      if(active) setStatus('ready')
    }).catch(()=>{ if(active) setStatus('failed') })
    return ()=>{
      active=false
      control.abort()
      node.removeEventListener('webglcontextlost',lost)
      live.current?.dispose()
      live.current=null
    }
  },[kind,saveData])
  useEffect(()=>{
    if(status==='ready') live.current?.update(model,activate,reducedMotion || still)
  },[status,model,activate,reducedMotion,still])
  const title=kind==='body'?l('शरीर','Body'):kind==='garden'?l('बगीचा','Garden'):l('पहाड़ी भूभाग','Terrain')
  if (saveData) return <p>{l('कम डेटा मोड में नीचे दिए विकल्प चुनें।','Low data mode is on. Use the choices below instead of 3D.')}</p>
  return <div className={'sj-view sj-'+kind}>
    <canvas ref={holder} aria-label={title+' · 3D'} hidden={status==='failed'}/>
    {status!=='ready' ? <p role="status">{status==='loading'?l('खुल रहा है…','Loading 3D…'):l('3D उपलब्ध नहीं। सूची से चुनें।','3D unavailable. Use the choices below.')}</p> :
    <div className="sj-view-tools">
      {[[RotateCcw,-.35,1,'Rotate left'],[RotateCw,.35,1,'Rotate right'],[ZoomOut,0,.8,'Zoom out'],[ZoomIn,0,1.25,'Zoom in']].map(([Icon,a,z,label])=>
        <button type="button" aria-label={label} key={label} onClick={()=>live.current?.move(a,z)}><Icon size={17}/></button>)}
    </div>}
  </div>
}
