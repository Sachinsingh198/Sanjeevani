// Generated in the browser. Each screen owns its audio and releases it on exit.
export function soundscape(kind) {
  const Audio = window.AudioContext || window.webkitAudioContext
  if (!Audio) return null
  const ctx = new Audio()
  const volume = ctx.createGain()
  volume.gain.value = .14
  volume.connect(ctx.destination)
  function tone(hz, delay, length, level, end = hz) {
    const start = ctx.currentTime + delay
    const wave = ctx.createOscillator()
    const env = ctx.createGain()
    wave.frequency.setValueAtTime(hz,start)
    wave.frequency.exponentialRampToValueAtTime(end,start + length)
    env.gain.setValueAtTime(0,start)
    env.gain.linearRampToValueAtTime(level,start + length*.15)
    env.gain.exponentialRampToValueAtTime(.0001,start+length)
    wave.connect(env).connect(volume)
    wave.start(start)
    wave.stop(start+length)
  }
  if (kind === 'welcome') {
    ;[0,.21,.95,1.16].forEach(s => tone(89,s,.21,.9,45))
    ;[392,493.88,587.33,784].forEach((n,i) => tone(n,.32+i*.39,1.35,.32,n*1.01))
  } else {
    const noise = ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate)
    const values = noise.getChannelData(0)
    for(let i=0;i<values.length;i++) values[i] = Math.random()*2-1
    const source=ctx.createBufferSource(), filter=ctx.createBiquadFilter()
    source.buffer=noise
    source.loop=true
    filter.type='lowpass'
    filter.frequency.value=({river:1600,rain:2450,forest:650,night:230,snow:325})[kind] || 500
    source.connect(filter).connect(volume)
    source.start()
  }
  function birds() {
    if (['forest','dawn','day'].includes(kind)) {
      tone(1610,.2,.34,.16,2450)
      tone(2210,.55,.19,.12,1640)
    } else if(kind !== 'welcome') tone(kind === 'night'?220:392,0,4,.1)
  }
  birds()
  const timer = setInterval(birds,7600)
  const sync = () => document.hidden ? ctx.suspend() : ctx.resume()
  document.addEventListener('visibilitychange',sync)
  return () => {
    document.removeEventListener('visibilitychange',sync)
    clearInterval(timer)
    ctx.close().catch(()=>{})
  }
}

export function narrate(text,language) {
  const engine=window.speechSynthesis
  const voice=engine?.getVoices().find(v=>v.localService && v.lang.startsWith(language))
  if (!voice) return null
  const speech=new SpeechSynthesisUtterance(text)
  speech.voice=voice
  speech.lang=voice.lang
  engine.speak(speech)
  return () => engine.cancel()
}
