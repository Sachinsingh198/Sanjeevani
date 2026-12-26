import * as T from 'three'

const TAU=Math.PI*2
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
function clear(group) {
  group.traverse(o=>{
    o.geometry?.dispose()
    o.material?.map?.dispose()
    o.material?.dispose()
  })
  group.clear()
}

function mesh(group,geometry,color,x,y,z,id) {
  const m=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.7}))
  m.position.set(x,y,z)
  m.userData={id,color}
  group.add(m)
  return m
}

function oval(group,id,x,y,z,w,h,d,color) {
  const m=mesh(group,new T.SphereGeometry(1,20,16),color,x,y,z,id)
  m.scale.set(w,h,d)
  return m
}

function body(group) {
  // Keep the schematic organ layer separate from symptom registration.
  for(const sign of [-1,1]){
    oval(group,21,sign*.17,1,.03,.119,.228,.125,'#ef9592').rotation.z=-sign*.13
    oval(group,22,sign*.134,.635,-.07,.071,.118,.064,'#ac4e7d').rotation.z=sign*.24
  }
  oval(group,20,.055,.95,.142,.094,.124,.068,'#d3414a').rotation.z=.4
  const shape=(id,x,y,z,w,h,d,angle=0)=>{
    const m=oval(group,id,x,y,z,w,h,d,id%2?'#94cfc6':'#b1dbca')
    m.rotation.z=angle
    return m
  }
  shape(0,0,1.67,0,.22,.29,.24)
  shape(0,0,1.56,.06,.178,.19,.195)
  shape(0,0,1.61,.247,.033,.052,.04)
  shape(1,0,1.34,0,.123,.195,.125)
  shape(2,0,.99,0,.421,.38,.24)
  shape(3,0,.54,0,.324,.395,.212)
  shape(4,0,.195,0,.358,.25,.237)
  for(const side of [-1,1]) {
    const id=side<0?5:8
    shape(0,.212*side,1.62,0,.034,.07,.036)
    shape(id,.382*side,1.143,0,.15,.154,.165)
    shape(id,.482*side,.919,0,.119,.34,.126,.32*side)
    shape(id,.661*side,.373,.025,.089,.311,.091,.318*side)
    shape(id,.78*side,.01,.066,.079,.165,.062,.24*side)
    shape(id,.708*side,.03,.11,.026,.089,.028,.3*side)
    shape(id+1,.19*side,-.306,0,.172,.554,.189,-.035*side)
    shape(id+1,.206*side,-.794,.029,.128,.156,.141)
    shape(id+2,.213*side,-1.136,-.04,.127,.36,.146)
    shape(id+2,.22*side,-1.484,0,.084,.318,.098)
    shape(id+2,.225*side,-1.786,.107,.116,.104,.238)
  }
}

function garden(group,growth) {
  oval(group,-1,0,-.51,0,2.2,.5,1.62,'#5d8b52')
  oval(group,-1,0,-.66,0,2.08,.59,1.52,'#755638')
  for(let i=0;i<6;i++){
    const x=(i%3-1)*1.15,z=i<3?-.61:.56
    const h=(i<3?.92:.56)+(i===1?.5:0)+Math.min(growth,18)*.018
    const green=['#477543','#89ad53','#2f7050','#649b53','#297858','#639955'][i]
    mesh(group,new T.CylinderGeometry(.022,.048,h+.25,8),'#466044',x,h/2-.12,z,i)
    for(let j=0;j<5+Math.min(growth,12);j++){
      const angle=j*2.39
      const m=oval(group,i,x+Math.sin(angle)*.178,h*(.12+.74*j/(5+Math.min(growth,12))),z+Math.cos(angle)*.178,.109,.06,.232,green)
      m.rotation.order='YXZ'
      m.rotation.y=angle
      m.rotation.x=-.49
    }
    const flower=['#c6a6d6','#fff4e3','#ffd876','#ff6264','#ffd45e','#bc9de6'][i]
    for(let j=0;j<(growth>i?7:4);j++){
      const open=growth>i
      const a=j*TAU/(open?7:4),rad=open?.128:.067
      const petal=oval(group,i,x+rad*Math.cos(a),h+.025*Math.sin(a*2),z+rad*Math.sin(a),open?.124:.066,open?.055:.105,.073,flower)
      petal.rotation.y=-a
    }
    oval(group,i,x,h+.05,z,.09,.087,.09,'#efb657')
  }
  if(growth) for(const side of [-1,1]){
    const wing=oval(group,-2,.48+side*.12,1.29,.84,.14,.035,.105,'#ffc57a')
    wing.rotation.z=side*.65
  }
}

const project=(lat,lng)=>[(lng-79.3)*4.6/4.1,(30.05-lat)*4/3.3]
async function terrain(group,signal) {
  const response=await fetch('/uttarakhand-elevation.bin',{signal})
  const grid=new Int16Array(await response.arrayBuffer())
  if(grid.length!==129*109 || signal.aborted) throw new Error('Terrain unavailable')
  const geo=new T.PlaneGeometry(4.6,4,128,108)
  geo.rotateX(-Math.PI/2)
  const colors=[]
  for(let i=0;i<grid.length;i++){
    const h=grid[i]/6700
    geo.attributes.position.setY(i,h-.33)
    const color=new T.Color('#326b57').lerp(new T.Color('#c0c087'),Math.min(1,h*2))
      .lerp(new T.Color('#f1ffff'),clamp((h-.46)*2.6,0,1))
    colors.push(...color.toArray())
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  const land=mesh(group,geo,'white',0,0,0)
  land.material.vertexColors=true
  return (x,z)=>grid[clamp(Math.round((z/4+.5)*108),0,108)*129+clamp(Math.round((x/4.6+.5)*128),0,128)]/6700-.33
}

export function createScene(canvas,kind,signal) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(1.6,window.devicePixelRatio))
  const scene=new T.Scene(), group=new T.Group(), markers=new T.Group()
  const camera=new T.PerspectiveCamera(37,1,.05,50)
  const light=new T.DirectionalLight(0xfff4df,2.6)
  light.position.set(-3,6,4)
  scene.add(group,light,new T.HemisphereLight(0xeaffff,0x92ae9b,1.74))
  const isBody=kind==='body', isMap=kind==='terrain'
  let ground,rows=[],onPick,still,model={},angle=0,zoom=1,frame=0,lastBack=false
  let target=new T.Vector3(),focus=target.clone(),visible=true
  const ready=isMap?terrain(group,signal).then(sample=>{ground=sample;group.add(markers)}):Promise.resolve()
  if(isBody) body(group)
  let lastFrame=0
  function draw(time){
    frame=0
    if(signal.aborted || !visible || document.hidden) return
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w || !h) return
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    const pitch=isBody?0:isMap?.98:.41
    const distance=(isBody?6.6:isMap?9.3:7.5)/zoom*Math.max(1,(isBody?.48:1)/camera.aspect)
    const elapsed=lastFrame?Math.min(80,time-lastFrame):16
    lastFrame=time
    focus.lerp(target,still?1:1-Math.exp(-elapsed/85))
    camera.position.set(Math.sin(angle)*Math.cos(pitch),Math.sin(pitch),Math.cos(angle)*Math.cos(pitch)).multiplyScalar(distance).add(focus)
    camera.lookAt(focus)
    renderer.render(scene,camera)
    if(focus.distanceTo(target)>.002) render()
  }
  function render(){ if(!frame) frame=requestAnimationFrame(draw) }
  function resize(){
    renderer.setSize(canvas.clientWidth||1,canvas.clientHeight||1,false)
    render()
  }
  const ro=new ResizeObserver(resize)
  ro.observe(canvas)
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;render()})
  observer.observe(canvas)
  document.addEventListener('visibilitychange',render)
  const ray=new T.Raycaster()
  const back=()=>Math.cos(angle)<0
  function index(id){return back() && id>=5 ? (id>=8?id-3:id+3):id}
  function focusBody(ids) {
    const region=ids.at(-1)
    const picked=group.children.filter(o=>index(o.userData.id)===region)
    target.set(0,0,0)
    if(!picked.length) return
    for(const part of picked) target.add(part.position)
    target.multiplyScalar(clamp((zoom-1)*1.4,0,1)/picked.length)
    target.z=0
  }
  function move(turn,scale) {
    angle+=turn
    zoom=clamp(zoom*scale,.7,2.7)
    if(isBody) focusBody(model.ids || [])
    if(isBody && back()!==lastBack) {lastBack=back();onPick?.(-1,lastBack)}
    render()
  }
  let drag
  canvas.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,start:e.clientX};canvas.setPointerCapture(e.pointerId)}
  canvas.onpointermove=e=>{
    if(!drag)return
    move((drag.x-e.clientX)*.012,1)
    drag.x=e.clientX
  }
  canvas.onpointercancel=()=>{drag=null}
  canvas.onpointerup=e=>{
    const click=drag && Math.hypot(e.clientX-drag.start,e.clientY-drag.y)<6
    drag=null
    if(!click)return
    const r=canvas.getBoundingClientRect()
    ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},camera)
    const hit=ray.intersectObjects((isMap?markers:group).children).find(({object})=>
      object.visible && (!isBody || (object.userData.id>=20)===!!model.guide))?.object
    if(hit?.userData.id>=0) onPick?.(isBody&&hit.userData.id<20?index(hit.userData.id):hit.userData.id)
  }
  return {ready,move,update(next,activate,reduced) {
    onPick=activate
    still=reduced
    if(isBody) {
      if(lastBack!==next.back) {lastBack=next.back;angle=lastBack?Math.PI:0}
      group.children.forEach(o=>{
        const organ=o.userData.id>=20
        o.visible=!organ||!!next.guide
        o.material.transparent=!!next.guide&&!organ
        o.material.opacity=o.material.transparent ? .21 : 1
        o.material.depthWrite=!o.material.transparent
        if(organ){
          o.material.emissive.set(o.userData.id===next.guide?'#bb6423':'black')
          return
        }
        const selected=next.ids.includes(index(o.userData.id))
        o.material.color.set(selected?'#f37957':o.userData.color)
        o.material.emissive.set(selected?'#97371e':'black')
      })
      focusBody(next.ids)
    } else if(isMap) {
      if(next.rows!==rows){
        clear(markers)
        rows=next.rows
        rows.forEach((r,id)=>{
          const [x,z]=project(r.lat,r.lng)
          const y=ground(x,z)
          mesh(markers,new T.CylinderGeometry(.018,.018,.36,8),'white',x,y+.18,z,id)
          oval(markers,id,x,y+.36,z,.078,.078,.078,r.kind==='event'?'#bc7cff':'#ff8451')
        })
      }
      markers.children.forEach(m=>{
        const active=m.userData.id===next.selected
        m.material.emissive.set(active?'#d89315':'black')
        if(m.geometry.type==='SphereGeometry') m.scale.setScalar(active?.112:.078)
      })
      if(next.selected!==model.selected) {
        const marker=markers.children[next.selected*2+1]
        target=marker?marker.position.clone():new T.Vector3()
        zoom=marker?1.85:1
      }
    } else {
      if(model.growth!==next.growth){clear(group);garden(group,next.growth)}
      group.children.forEach(o=>o.material.emissive.set(o.userData.id===next.selected?'#3e3906':'black'))
    }
    model=next
    render()
  },dispose(){
    cancelAnimationFrame(frame)
    document.removeEventListener('visibilitychange',render)
    observer.disconnect()
    ro.disconnect()
    canvas.onpointerup=canvas.onpointermove=canvas.onpointerdown=canvas.onpointercancel=null
    clear(group)
    renderer.dispose()
  }}
}
