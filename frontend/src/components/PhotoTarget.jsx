import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../context/LanguageContext'

export function FramingArt({type}) {
  return <svg aria-hidden="true" className="studio-art" viewBox="0 0 300 168">
    <ellipse cx="150" cy="143" rx="90" ry="9" fill="#154347" opacity=".09"/>
    <circle cx="150" cy="77" r="68" fill="#ffffff80"/>
    <path d="M55 51V30Q55 16 70 16H95M205 16H230Q245 16 245 30V51M245 110V128Q245 142 230 142H205M95 142H70Q55 142 55 128V110" stroke="#327f75" strokeWidth="4" strokeLinecap="round" fill="none"/>
    {type==='SKIN' ? <g>
      <rect x="90" y="42" width="120" height="76" rx="25" fill="#e9b18b"/>
      <path d="M126 83Q110 57 141 60T174 79T144 96Z" fill="#aa6150"/>
      <circle cx="151" cy="76" r="22" fill="none" stroke="white" strokeWidth="3"/>
    </g> : type==='ORAL' ? <g>
      <path fill="#ac524f" d="M75 77Q124 32 150 50Q176 32 225 77Q155 165 75 77"/>
      <path fill="#5d343a" d="M83 77Q150 51 217 77Q150 147 83 77"/>
      <path fill="#ffb2a4" d="M116 101Q150 80 184 101Q150 120 116 101"/>
      <path fill="white" d="M96 74Q150 57 204 74Q150 93 96 74"/>
    </g> : <g>
      <path d="M71 79Q150 -9 229 79Q150 162 71 79" fill="white" stroke="#2b605d" strokeWidth="3"/>
      <circle cx="150" cy="78" r="33" fill="#3a8d89"/><circle cx="150" cy="78" r="21" fill="#123b48"/>
      <circle cx="161" cy="65" r="7" fill="white"/>
      <path d={type==='ANEMIA'?'M92 110Q150 147 208 110':'M84 79L110 68V91Z'} fill="none" stroke={type==='ANEMIA'?'#b7635f':'#247264'} strokeWidth="5" strokeLinecap="round"/>
    </g>}
  </svg>
}

// Match the server's grayscale Laplacian variance check with reflected edges.
function checkDetail(gray, edge) {
  let sum=0, squares=0
  for(let row=0; row<edge; row++){
    for(let col=0; col<edge; col++){
      const i=row*edge+col
      const lap=gray[col ? i-1 : i+1]+gray[col<edge-1 ? i+1 : i-1]
        +gray[row ? i-edge : i+edge]+gray[row<edge-1 ? i+edge : i-edge]-4*gray[i]
      sum+=lap
      squares+=lap*lap
    }
  }
  return squares/gray.length-(sum/gray.length)**2 >= 40
}

export default function PhotoTarget({src, center, onChange, onQuality, disabled}) {
  const {l}=useLanguage()
  const [dims,setDims]=useState(null)
  const image=useRef(null)
  const preview=useRef(null)
  const {x,y,size}=center
  const edge=dims ? Math.round(Math.min(...dims)*(size/100)) : 0
  const dx=dims ? edge*50/dims[0] : 0
  const dy=dims ? edge*50/dims[1] : 0
  useEffect(()=>{
    if(!dims || !preview.current) return
    const left=Math.round((x/100)*dims[0]-edge/2)
    const top=Math.round((y/100)*dims[1]-edge/2)
    const canvas=preview.current
    if(edge<12 || Math.min(...dims)<120) {
      canvas.width=canvas.height=1
      onQuality({status:'small'})
      return
    }
    canvas.width=canvas.height=edge
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    if(!ctx || ctx.isContextLost?.()) {
      onQuality({status:'invalid'})
      return
    }
    ctx.drawImage(image.current,left,top,edge,edge,0,0,edge,edge)
    const pixels=ctx.getImageData(0,0,edge,edge).data
    const gray=new Uint8Array(edge*edge)
    let clipped=0, total=0
    for(let i=0;i<pixels.length;i+=4){
      const val=Math.round(pixels[i]*.299+pixels[i+1]*.587+pixels[i+2]*.114)
      gray[i/4]=val
      if(val>=250 || val<=5) clipped++
      total+=val
    }
    const mean=total/(edge*edge)
    const status=mean<40?'dark':mean>225?'bright':clipped>edge*edge*.1?'glare':
      checkDetail(gray,edge)?'ready':'blur'
    onQuality({status,brightness:Math.round(mean),clipping:Math.round(1000*clipped/(edge*edge))/10,
      pixels:{x:left,y:top,width:edge,height:edge}})
  },[x,y,edge,dims,onQuality])
  const move=(cx,cy,s=size)=>{
    if(!dims || disabled) return
    const radius=Math.round(Math.min(...dims)*(s/100))/2
    const clamp=(v,n)=>Math.max(100*radius/n,Math.min(100-100*radius/n,v))
    onChange({x:clamp(cx,dims[0]),y:clamp(cy,dims[1]),size:s})
  }
  return <>
    <div className="photo-stage">
      <div className="photo-source" onClick={e=>{
        const r=image.current.getBoundingClientRect()
        move(100*(e.clientX-r.left)/r.width,100*(e.clientY-r.top)/r.height)
      }}>
        <img ref={image} src={src} alt={l('तस्वीर','Your photo')} onLoad={e=>setDims([e.target.naturalWidth,e.target.naturalHeight])} onError={()=>onQuality({status:'invalid'})}/>
        {dims && <i style={{left:x-dx+'%',top:y-dy+'%',width:dx*2+'%',height:dy*2+'%'}}/>}
      </div>
    </div>
    <div className="photo-adjust">
      <canvas ref={preview} aria-label={l('चुना भाग','Selected area magnified')}/>
      <fieldset disabled={disabled || !dims}>
        {[[l('आकार','Size'),size,1,40,v=>move(x,y,v)],[l('दाएँ बाएँ','Across'),x,dx,100-dx,v=>move(v,y)],[l('ऊपर नीचे','Down'),y,dy,100-dy,v=>move(x,v)]].map(([label,value,min,max,set])=>
          <label key={label}>{label}<input type="range" min={min} max={max} step=".1" value={value} onChange={e=>set(+e.target.value)}/></label>)}
      </fieldset>
    </div>
  </>
}
