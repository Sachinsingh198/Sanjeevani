import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Camera, CameraOff, Volume2, ArrowLeft, ArrowRight, Pause, Play, CheckCircle2, Circle } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'
import { initPoseLandmarker } from '../../lib/mediapipePoseClient'
import { YOGA_ASANAS, evaluatePosture, drawSkeletonOnCanvas, detectPoseFromVideo, resetPoseSmoothing, trackHold } from '../../lib/poseDetection'
import Instructor from './Instructor'
import { speakText } from '../../api/voiceClient'

// Head, neck, hips, then two arm and leg paths in a common illustration space.
const figures = {
  tadasana:[[140,35],[140,59],[140,122],'121,61 116,95 113,128','159,61 164,95 167,128','130,122 129,165 128,206 117,207','150,122 151,165 152,206 163,207'],
  vrikshasana:[[140,35],[140,59],[140,122],'121,61 111,97 138,78','159,61 169,97 142,78','130,122 128,165 127,206 116,207','150,122 185,152 141,143 139,131'],
  virabhadrasana:[[136,47],[140,71],[140,133],'122,73 78,73 32,73','158,73 202,73 248,73','130,133 65,141 65,205 42,206','150,133 189,168 225,205 239,206'],
  utkatasana:[[163,66],[150,87],[119,140],'145,89 161,53 181,20','155,89 177,57 199,24','113,140 166,151 147,205 169,206','123,140 177,151 158,205 180,206'],
  bhujangasana:[[231,108],[216,132],[154,187],'211,135 193,171 217,204','221,137 212,174 234,204','152,186 95,191 34,201 17,201','154,193 99,197 42,206 24,206'],
}

const focusPoints = {
  tadasana:[[127,205],[152,205],[158,62],[166,123]],
  vrikshasana:[[142,141],[185,152],[140,78],[140,36]],
  virabhadrasana:[[226,205],[62,205],[65,141],[248,73]],
  utkatasana:[[198,24],[119,140],[175,150],[149,87]],
  bhujangasana:[[42,206],[232,204],[209,132],[213,175]],
}

export function YogaFigure({pose='vrikshasana',step}) {
  const [[x,y],[sx,sy],[hx,hy],arm,otherArm,leg,otherLeg]=figures[pose]
  return <svg className="pose-art" viewBox="0 0 280 230" aria-hidden="true">
    <circle cx="140" cy="105" r="94" fill="#ffffff60"/>
    <ellipse cx="140" cy="211" rx="120" ry="7" fill="#24685a" opacity=".18"/>
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <polyline points={leg} stroke="#203b55" strokeWidth="15"/>
      <polyline points={otherLeg} stroke="#315976" strokeWidth="15"/>
      <path d={`M${x} ${y}L${sx} ${sy}`} stroke="#c78256" strokeWidth="13"/>
      <path d={`M${sx} ${sy+7}L${hx} ${hy-6}`} stroke="#197967" strokeWidth="35"/>
      <polyline points={arm} stroke="#ae6745" strokeWidth="11"/>
      <polyline points={otherArm} stroke="#d79464" strokeWidth="11"/>
    </g>
    <circle cx={x-3} cy={y-4} r="17" fill="#233642"/>
    <circle cx={x} cy={y+2} r="14" fill="#dd9c6e"/>
    <path d={`M${x-16} ${y}q15 -3 18 -11q6 9 13 9q-4 -26 -31 -9`} fill="#233642"/>
    {step!==undefined && <g transform={'translate('+focusPoints[pose][step].join(' ')+')'}>
      <circle r="13" stroke="white" strokeWidth="2" fill="#d2692044"/>
      <circle r="5" fill="#e07421" stroke="white" strokeWidth="2"/>
    </g>}
  </svg>
}

const hindiSteps = {
  tadasana:['पैरों को पास या थोड़ा अलग रखकर खड़े हों।','दोनों पैरों पर बराबर भार रखें।','पीठ लंबी और कंधे सहज रखें।','हाथ बगल में या ऊपर रखें और सहज श्वास लें।'],
  vrikshasana:['एक पैर पर भार रखें। दूसरे तलवे को पिंडली या जाँघ के अंदर रखें, घुटने पर नहीं।','मुड़ा घुटना आराम से बाहर रखें।','हथेलियाँ छाती के पास जोड़ें।','एक बिंदु पर देखें और सामान्य श्वास लें।'],
  virabhadrasana:['पैरों के बीच आरामदायक दूरी रखें।','आगे के पैर को बाहर और पीछे वाले को थोड़ा अंदर मोड़ें।','आगे का घुटना टखने के ऊपर आराम से मोड़ें।','हाथ कंधों की ऊँचाई पर फैलाएँ और आगे देखें।'],
  utkatasana:['खड़े होकर साँस लेते हुए हाथ ऊपर उठाएँ।','साँस छोड़ते हुए कूल्हे पीछे करें।','जितना सहज हो उतना ही घुटने मोड़ें।','पीठ लंबी रखें और सहज श्वास लें।'],
  bhujangasana:['पेट के बल लेटें। पैर चटाई पर रखें।','हथेलियाँ कंधों के पास रखें।','धीरे से सिर और छाती को जितना सहज हो उठाएँ।','कोहनियाँ थोड़ी मुड़ी और कंधे सहज रखें।'],
}

export default function YogaCoach({pose,choose,complete}) {
  const {l,lang,isHindi}=useLanguage()
  const [step,setStep]=useState(0)
  const saveData = localStorage.sjLite==='1' || navigator.connection?.saveData
  const [model,showModel]=useState(false)
  const [lesson,guide]=useState(false)
  const [status,setStatus]=useState('idle')
  const [armed,arm]=useState(false)
  const [seconds,setSeconds]=useState(pose.targetHoldsSec)
  const [assessment,report]=useState(null)
  const [voice,toggleVoice]=useState(false)
  const [ratio,setRatio]=useState(4/3)
  const video=useRef(null), overlay=useRef(null), cancelSpeech=useRef(null)
  const remaining=useRef(pose.targetHoldsSec*1000)
  const lastSpeech=useRef(0)
  const finish=useEffectEvent(complete)
  const tracking=status==='active'
  const camera=tracking || status==='starting'
  const side=['bhujangasana','utkatasana'].includes(pose.id)
  const steps=isHindi?hindiSteps[pose.id]:pose.steps
  useEffect(()=>{
    if(!lesson||camera)return
    const timer=setTimeout(()=>{
      if(step===steps.length-1)guide(false)
      else setStep(step+1)
    },6000)
    return ()=>clearTimeout(timer)
  },[step,steps.length,lesson,camera])
  const cues={
    signal:l('कैमरा स्थिर रखें और जोड़ों को साफ दिखाएँ।','Tracking is uncertain. Steady the camera and keep your joints visible.'),
    frame:l('सिर से पैर तक दिखें और रोशनी जाँचें।','Fit your full body in the frame with even lighting.'),
    distance:l('थोड़ा पास आएँ और पूरा शरीर दिखाएँ।','Move a little closer while keeping your whole body in view.'),
    feet:l('कैमरे में पैर भी दिखाएँ।','Move back until your ankles are visible.'),
    hands:l('कलाई और कोहनी दिखाएँ।','Keep wrists and elbows in view.'),
    front:l('कैमरे की ओर मुँह करें।','Face the camera so both shoulders are visible.'),
    side:l('कैमरा बगल में रखें।','Turn sideways so the camera sees your profile.'),
    upright:l('धड़ को आराम से सीधा रखें।','Keep your torso comfortably upright.'),
    legs:l('दोनों पैर सीधे रखें, घुटने न जकड़ें।','Stand tall without locking your knees.'),
    level:l('कंधे समान ऊँचाई पर रखें।','Relax your shoulders to the same height.'),
    support:l('सहारा देने वाले पैर को स्थिर रखें।','Keep your supporting leg steady.'),
    tree:l('उठाए हुए पैर को पिंडली या जाँघ के अंदर रखें।','Rest your lifted foot on the inner calf or thigh, away from the knee.'),
    handsTogether:l('हथेलियाँ छाती के पास जोड़ें।','Bring your palms together at your chest.'),
    lunge:l('आगे के घुटने और पैरों की दूरी को चित्र से मिलाएँ।','Compare your stance and front knee with the guide.'),
    arms:l('हाथ कंधे की ऊँचाई पर फैलाएँ।','Reach out to each side at shoulder height.'),
    chairKnees:l('कूल्हे पीछे रखें और घुटने सहज मोड़ें।','Move your hips back and bend your knees comfortably.'),
    chairArms:l('हाथ आराम से ऊपर उठाएँ।','Reach your arms up if comfortable.'),
    floor:l('पैर चटाई पर लंबे रखें।','Extend your legs along the mat.'),
    chest:l('छाती को धीरे से उठाएँ।','Lift your chest gently, within a comfortable range.'),
    elbows:l('कोहनियाँ थोड़ी मुड़ी रखें।','Keep a soft bend in the elbows.'),
    steady:l('स्थिर रहें।','Stay steady for a moment.'),
    ready:armed?l('सहज श्वास लें।','Keep breathing comfortably.'):l('तैयार हैं।','Ready to start the timer.'),
  }
  const cue=!tracking?steps[step]:cues[assessment?.reason || 'frame']
  useEffect(()=>{
    if(!voice) return
    const delay=tracking?Math.max(600,lastSpeech.current+4500-Date.now()):0
    const timeout=setTimeout(()=>{
      if(document.hidden) return
      lastSpeech.current=Date.now()
      cancelSpeech.current?.()
      cancelSpeech.current=speakText(cue,{language:lang==='en'?'en':'hi'})
    },delay)
    return ()=>{clearTimeout(timeout);cancelSpeech.current?.()}
  },[voice,cue,lang,tracking])

  // A practice owns its stream. A late permission grant must not restart a closed camera.
  useEffect(()=>{
    if(!camera) return
    const node=video.current
    let closed=false,stream
    const stop=()=>{if(!closed)setStatus('idle')}
    const hide=()=>{if(document.hidden)stop()}
    document.addEventListener('visibilitychange',hide)
    async function start(){
      try {
        await initPoseLandmarker()
        if(closed || document.hidden) return stop()
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:960},height:{ideal:720}},audio:false})
        if(closed){stream.getTracks().forEach(t=>t.stop());return}
        stream.getVideoTracks()[0]?.addEventListener('ended',stop,{once:true})
        node.srcObject=stream
        await node.play()
        if(!closed){setRatio(node.videoWidth/node.videoHeight);setStatus('active')}
      } catch { if(!closed)setStatus('failed') }
    }
    start()
    return ()=>{
      closed=true
      document.removeEventListener('visibilitychange',hide)
      stream?.getTracks().forEach(t=>t.stop())
      node.srcObject=null
      resetPoseSmoothing()
      arm(false)
      report(null)
      toggleVoice(false)
    }
  },[camera])

  useEffect(()=>{
    if(!tracking) return
    const node=video.current,canvas=overlay.current
    let last=-1,at=0,hold,frame
    function sample(now){
      if(!document.hidden && node.readyState>=2 && node.currentTime!==last && now-at>=85) {
        at=now
        last=node.currentTime
        if(canvas.width!==node.videoWidth || canvas.height!==node.videoHeight) {
          canvas.width=node.videoWidth
          canvas.height=node.videoHeight
          setRatio(canvas.width/canvas.height)
        }
        const points=detectPoseFromVideo(node)
        const result=evaluatePosture(points,pose.id,canvas.width/canvas.height)
        hold=trackHold(hold,result,now)
        report({...result,reason:result.isReady && !hold.steady?'steady':result.reason,steady:hold.steady})
        drawSkeletonOnCanvas(canvas,points,result.checks)
        if(armed && hold.elapsed){
          remaining.current=Math.max(0,remaining.current-hold.elapsed)
          setSeconds(Math.ceil(remaining.current/1000))
          if(!remaining.current){
            setStatus('idle')
            remaining.current=pose.targetHoldsSec*1000
            setSeconds(pose.targetHoldsSec)
            finish()
            return
          }
        }
      } else if(at && now-at>350){
        at=0
        hold=null
        report(null)
        drawSkeletonOnCanvas(canvas,null)
      }
      frame=requestAnimationFrame(sample)
    }
    frame=requestAnimationFrame(sample)
    return ()=>cancelAnimationFrame(frame)
  },[tracking,armed,pose])

  const name=item=>isHindi?item.hindiName:item.name
  return <section className="studio-stack yoga-coach">
    <div className="studio-row">
      <label className="studio-pick">{l('आसन','Pose')}
        <select value={pose.id} onChange={e=>choose(YOGA_ASANAS.find(p=>p.id===e.target.value))}>
          {YOGA_ASANAS.map(item=><option key={item.id} value={item.id}>{name(item)}</option>)}
        </select>
      </label>
      <button className="studio-btn" aria-pressed={voice} onClick={()=>toggleVoice(!voice)}><Volume2 size={17}/>{l('आवाज़ से सीखें','Spoken cues')}</button>
    </div>
    <div className="studio-split" data-tracking={tracking}>
      <div className="studio-card studio-stack">
        <div className="pose-surface" style={{aspectRatio:tracking?ratio:undefined}}>
          {!tracking && <YogaFigure pose={pose.id} step={step}/>}
          <video ref={video} muted playsInline hidden={!tracking}/>
          <canvas ref={overlay} hidden={!tracking} aria-hidden="true"/>
        </div>
        {tracking && <div className="studio-row">
          <strong>{seconds}s · {armed ? assessment?.steady?l('ठहराव','Holding'):l('रुका','Paused'):l('लक्ष्य','Goal')}</strong>
          <button className="studio-btn primary" onClick={()=>arm(!armed)}>
            {armed?<Pause size={16}/>:<Play size={16}/>}{armed?l('रोकें','Pause'):l('टाइमर शुरू करें','Start hold')}
          </button>
        </div>}
        {tracking && <div className="care-inset">
          <strong>{assessment?.jointsInView?l('शरीर दिख रहा है','Joints visible'):l('कैमरा जाँचें','Check framing')}</strong>
          <progress aria-label={l('स्थिर समय','Stable hold time')} max={pose.targetHoldsSec} value={pose.targetHoldsSec-seconds}/>
          <p role="status">{cue}</p>
          <small>{l('स्थिर और स्पष्ट फ़्रेम में ही समय गिना जाएगा।','Only steady, clearly tracked frames count. This is a two-dimensional camera estimate.')}</small>
        </div>}
        {saveData ? <p>{l('कम डेटा मोड में चित्रों से अभ्यास करें।','Low data mode uses illustrated steps. Camera and 3D downloads are off.')}</p> : <>
        <button className={'studio-btn '+(camera?'':'primary')} onClick={()=>setStatus(camera?'idle':'starting')}>
          {camera?<CameraOff size={18}/>:<Camera size={18}/>}
          {tracking?l('कैमरा बंद करें','Stop camera'):camera?l('खुल रहा है · रद्द करें','Starting · Cancel'):l('कैमरे के साथ अभ्यास','Practice with camera')}
        </button>
        <button className="studio-btn" aria-expanded={model} onClick={()=>showModel(!model)}>{model?l('3D बंद करें','Hide 3D instructor'):l('3D में देखें','Show 3D instructor')}</button>
        {model&&<Instructor key={pose.id} pose={pose.id}/>}
        </>}
        {status==='failed' && <p role="alert">{l('कैमरा या मॉडल उपलब्ध नहीं। नीचे के चरण आज़माएँ।','Camera or model unavailable. Check permissions or continue with the illustrated steps.')}</p>}
        <p className="studio-small">{side?cues.side:cues.front} {l('वीडियो इसी डिवाइस पर रहता है।','Video stays on this device.')}</p>
      </div>
      <div className="studio-card studio-stack">
        <div className="studio-row"><h2>{name(pose)}</h2><strong>{pose.targetHoldsSec}s</strong></div>
        {tracking && <div className="pose-reference"><YogaFigure pose={pose.id}/>
          <p>{l('स्थिरता पर टाइमर चलता है। आसन बदलने या दृश्य खोने पर रुकता है।','The timer runs after steady checks and pauses when a check or tracking is lost.')}</p></div>}
        {tracking && assessment?.checks?.length>0 && <progress aria-label="Visible pose checks passed" className="w-full" value={assessment.checks.filter(c=>c.passed).length} max={assessment.checks.length}/>}
        {tracking && assessment?.checks.map(c=><div className="pose-check" key={c.id} data-pass={c.passed}>
          {c.passed?<CheckCircle2 size={18}/>:<Circle size={18}/>}<span>{cues[c.id]}</span><b>{c.current}</b></div>)}
        <div className="studio-note studio-stack pose-lesson" aria-live="polite">
          <strong>{l('चरण','Step')} {step+1} / {steps.length}</strong>
          <p>{steps[step]}</p>
          {!camera&&<button className="studio-btn" onClick={()=>{if(!lesson)setStep(0);guide(!lesson)}}>{lesson?l('रुकें','Pause lesson'):l('चरण प्रदर्शन','Play step-by-step lesson')}</button>}
          <div className="studio-row">
            <button className="studio-btn" onClick={()=>setStep(step-1)} disabled={!step}><ArrowLeft size={16}/>{l('पीछे','Back')}</button>
            <button className="studio-btn" onClick={()=>setStep((step+1)%steps.length)}>{step+1===steps.length?l('फिर से','Repeat'):l('अगला','Next step')}<ArrowRight size={16}/></button>
          </div>
        </div>
        <p className="studio-small">{l('कैमरा केवल कुछ जोड़ों का अनुमान लगाता है। दर्द हो तो रुकें।','The camera estimates visible joint positions only. Stay within a comfortable range and stop if you feel pain.')}</p>
        <details><summary>{l('सावधानियाँ','Practice precautions')}</summary><p>{pose.precautions}</p>
          <a className="studio-text" href="https://www.nccih.nih.gov/health/yoga-effectiveness-and-safety" target="_blank" rel="noreferrer">NCCIH · Yoga safety ↗</a></details>
      </div>
    </div>
  </section>
}
