import { useEffect, useRef, useState } from 'react'
import { Leaf } from 'lucide-react'
import './presence.css'

function Orb({level,state}) {
  const canvas=useRef(null)
  const phase=useRef(state)
  const [failed,fail]=useState(false)
  useEffect(()=>{phase.current=state},[state])
  useEffect(()=>{
    const node=canvas.current
    let closed=false,frame,renderer,geometry,material
    import('three').then(T=>{
      if(closed)return
      renderer=new T.WebGLRenderer({canvas:node,alpha:true,antialias:true})
      renderer.setSize(400,400,false)
      const scene=new T.Scene(), camera=new T.PerspectiveCamera(43,1,.1,10)
      camera.position.z=3.8
      const points=[]
      for(let i=0;i<4900;i++){
        const y=1-2*i/4900, r=Math.sqrt(1-y*y), a=i*2.399963
        points.push(Math.cos(a)*r,y,Math.sin(a)*r)
      }
      geometry=new T.BufferGeometry()
      geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
      const uniforms={t:{value:0},voice:{value:0},spin:{value:0},color:{value:new T.Color('#98ffde')}}
      material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        vertexShader:`
          uniform float t,voice,spin; varying float f;
          void main(){
            vec3 p=position;
            float a=spin*2.6*p.y+sin(t*.6+p.y*6.)*.2;
            p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
            p*=.94+.04*sin(t*1.4)+(.07+voice*.24)*sin(7.*p.y+t*3.+p.z*3.)-.15*spin;
            vec4 view=modelViewMatrix*vec4(p,1.);
            f=clamp(.78+(view.z+3.8)*.51,.08,1.);
            gl_Position=projectionMatrix*view;
            gl_PointSize=(1.4+2.1*f+voice*1.3);
          }`,
        fragmentShader:`
          uniform vec3 color; varying float f;
          void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(color,(1.-smoothstep(.1,.5,d))*f);}
        `})
      const sphere=new T.Points(geometry,material)
      scene.add(sphere)
      let last=0
      const tick=time=>{
        if(closed)return
        frame=requestAnimationFrame(tick)
        if(document.hidden || time-last<32)return
        last=time
        const mode=phase.current
        uniforms.t.value=time/1000
        uniforms.spin.value+=((mode==='thinking'?1:0)-uniforms.spin.value)*.11
        uniforms.voice.value+=(level.current-uniforms.voice.value)*.35
        uniforms.color.value.set(mode==='disconnected'?'#ffb463':mode==='speaking'?'#8eeaff':mode==='thinking'?'#c0aaff':'#70ffd5')
        sphere.rotation.y+=.008+.016*uniforms.spin.value
        renderer.render(scene,camera)
      }
      frame=requestAnimationFrame(tick)
    }).catch(()=>{if(!closed) fail(true)})
    return ()=>{closed=true;cancelAnimationFrame(frame);geometry?.dispose();material?.dispose();renderer?.dispose()}
  },[level])
  return failed?<Leaf size={62}/>:<canvas className="sj-orb" ref={canvas}/>
}

function Guide({state}) {
  return <svg viewBox="0 0 180 176" className="sj-guide" aria-hidden="true">
    <circle cx="90" cy="86" r="79" fill="#459d89" opacity=".22"/>
    <path d="M28 171Q30 127 72 118H108Q151 124 154 171" fill="#fbeaca"/>
    <path d="M45 173L63 122L90 144L117 122L139 173" fill="#107f68"/>
    <path d="M73 102V126L90 144L107 126V102" fill="#c2845f"/>
    <path d="M46 99Q32 46 63 29Q90 14 117 29Q148 40 134 100Z" fill="#202937"/>
    <ellipse cx="90" cy="79" rx="42" ry="46" fill="#e8ad81"/>
    <path d="M47 75Q56 30 87 31Q128 29 133 75Q119 75 101 52Q88 70 47 75" fill="#212831"/>
    <path d="M42 47L51 17L126 11L138 45L123 53Q76 43 42 54Z" fill="#f3ebcd"/>
    <path d="M45 40Q87 27 136 35" fill="none" stroke="#0e7967" strokeWidth="13"/>
    <path d="M68 41l7-8 8 6 9-8 9 6 8-7" stroke="#ffd681" fill="none" strokeWidth="3"/>
    <path d={state==='listening'?'M65 72Q73 64 81 72 M99 72Q107 64 115 72':state==='thinking'?'M65 73L81 76 M99 73L115 70':'M65 74Q73 70 81 74 M99 74Q107 70 115 74'} fill="none" stroke="#51342a" strokeWidth="2" strokeLinecap="round"/>
    <g className="sj-eyes" fill="#202332"><ellipse cx={state==='thinking'?76:73} cy="83" rx="4" ry="5"/><ellipse cx={state==='thinking'?110:107} cy="83" rx="4" ry="5"/></g>
    <path d="M81 102Q90 110 99 102" fill="none" stroke="#8c4434" strokeWidth="2.6" strokeLinecap="round"/>
    {state==='speaking' && <g className="sj-mouth">
      <ellipse cx="90" cy="105" rx="8" ry="5" fill="#783529"/>
      <path d="M84 104 Q90 101 96 104 Q90 106 84 104" fill="#fff4db"/>
      <path d="M85 108 Q90 104 95 108 Q90 111 85 108" fill="#da866f"/>
    </g>}
    <g className="sj-hand"><path d="M131 173L147 137" stroke="#efdfbd" strokeWidth="18"/><path d="M146 144Q134 123 139 117L146 124L151 104Q156 99 156 115Q173 106 162 133L155 144" fill="#e8ad81"/></g>
  </svg>
}

export default function Presence({mode,state,level,busy}) {
  return <span aria-hidden="true" className={'sj-presence '+(busy?'sj-searching':'')}>
    {mode==='guide'?<Guide state={state}/>:<Orb state={state} level={level}/>}
  </span>
}
