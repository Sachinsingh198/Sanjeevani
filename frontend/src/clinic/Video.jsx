import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Camera, Mic, PhoneOff, Video } from 'lucide-react'
import { staffGet, staffPost } from '../api/authClient'

function gather(pc) {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') return resolve()
    const finish = () => {
      clearTimeout(timeout)
      pc.onicegatheringstatechange = null
      resolve()
    }
    const timeout = setTimeout(finish, 6500)
    pc.onicegatheringstatechange = () => {
      if (pc.iceGatheringState === 'complete') finish()
    }
  })
}
function SoundCheck() {
  const active = useRef(null)
  const [state, set] = useState('')
  const [clip, play] = useState('')
  function clear() {
    const check = active.current
    active.current = null
    if (!check) return
    clearTimeout(check.timer)
    if (check.recorder?.state === 'recording') check.recorder.stop()
    check.stream?.getTracks().forEach((t) => t.stop())
    if (check.url) URL.revokeObjectURL(check.url)
  }
  function reset() {
    clear()
    set('')
    play('')
  }
  const onHide = useEffectEvent(reset)
  useEffect(() => {
    const leave = () => {
      if (document.hidden) onHide()
    }
    document.addEventListener('visibilitychange', leave)
    return () => {
      clear()
      document.removeEventListener('visibilitychange', leave)
    }
  }, [])
  async function test() {
    reset()
    const check = {}
    active.current = check
    const failed = () => {
      if (active.current !== check) return
      clear()
      set('Check microphone permission or try another browser.')
    }
    set('Waiting for microphone…')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (active.current !== check) return stream.getTracks().forEach((t) => t.stop())
      check.stream = stream
      const recorder = (check.recorder = new MediaRecorder(stream))
      const parts = []
      recorder.ondataavailable = (e) => parts.push(e.data)
      recorder.onerror = failed
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        if (active.current !== check) return
        const blob = new Blob(parts, { type: recorder.mimeType })
        if (!blob.size) return failed()
        check.url = URL.createObjectURL(blob)
        play(check.url)
        set('Play back to check the sound.')
      }
      recorder.start()
      set('Speak now · recording for 3 seconds')
      check.timer = setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop()
      }, 3000)
    } catch {
      failed()
    }
  }
  if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) return null
  return (
    <details
      className="care-inset"
      onToggle={(e) => {
        if (!e.currentTarget.open) reset()
      }}
    >
      <summary>Check microphone and speaker</summary>
      <p>Record three seconds on this device. The clip is discarded on close or when joining.</p>
      <button type="button" className="st-btn" onClick={test}>
        Record sound test
      </button>
      {!!state && <small role="status">{state}</small>}
      {clip && <audio style={{ width: '100%' }} controls controlsList="nodownload" src={clip} />}
      {!!state && (
        <button className="st-btn" onClick={reset}>
          Clear test
        </button>
      )}
    </details>
  )
}

export default function VideoVisit({ id, host }) {
  const [status, set] = useState(''),
    [running, start] = useState(false)
  const [muted, mute] = useState(false),
    [hidden, hide] = useState(false)
  const session = useRef(null),
    local = useRef(null),
    peer = useRef(null)
  const [audioOnly, setAudioOnly] = useState(
    () => localStorage.sjLite === '1' || !!navigator.connection?.saveData,
  )
  const [delay, measure] = useState(null)
  const path = '/clinic/calls/' + id
  function stop(message = 'Call ended', send = true) {
    const s = session.current
    if (!s) return
    session.current = null
    clearInterval(s.stats)
    measure(null)
    clearTimeout(s.timer)
    clearTimeout(s.grace)
    s.stream?.getTracks().forEach((t) => t.stop())
    s.pc?.close()
    if (send && s.call) staffPost(path, { kind: 'end', call: s.call }).catch(() => {})
    start(false)
    set(message)
  }
  useEffect(() => {
    const leave = () => stop()
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      leave()
    }
    // The visit row is keyed by appointment ID.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  async function connect() {
    const s = {}
    session.current = s
    const active = () => session.current === s
    const fail = () => {
      if (active()) stop('Could not connect. Check permissions and connectivity, then rejoin.')
    }
    start(true)
    set('Connecting…')
    mute(false)
    hide(false)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: audioOnly ? false : { width: { ideal: 640 }, frameRate: { ideal: 20 } },
        audio: true,
      })
      if (!active()) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      s.stream = stream
      local.current.srcObject = stream
      const { iceServers } = await staffGet(path)
      if (!active()) return
      const pc = (s.pc = new RTCPeerConnection({ iceServers }))
      pc.ontrack = (e) => {
        if (active()) peer.current.srcObject = e.streams[0]
      }
      pc.onconnectionstatechange = () => {
        if (!active()) return
        if (pc.connectionState === 'connected') {
          clearTimeout(s.grace)
          set('Connected')
          clearInterval(s.stats)
          if (pc.getStats)
            s.stats = setInterval(async () => {
              try {
                const stats = await pc.getStats()
                if (!active() || pc.connectionState !== 'connected') return
                const pairs = Array.from(stats.values())
                const selected = pairs.find((p) => p.type === 'transport' && p.selectedCandidatePairId)
                const pair = selected
                  ? stats.get(selected.selectedCandidatePairId)
                  : pairs.find((p) => p.type === 'candidate-pair' && p.nominated && p.state === 'succeeded')
                const seconds = pair?.currentRoundTripTime
                measure(Number.isFinite(seconds) ? Math.round(1000 * seconds) : null)
              } catch {
                if (active()) measure(null)
              }
            }, 5000)
        }
        if (pc.connectionState === 'disconnected') {
          clearInterval(s.stats)
          measure(null)
          set('Reconnecting…')
          clearTimeout(s.grace)
          s.grace = setTimeout(fail, 12000)
        }
        if (pc.connectionState === 'failed') fail()
      }
      stream.getTracks().forEach((t) => pc.addTrack(t, stream))
      async function publish(kind) {
        await pc.setLocalDescription()
        await gather(pc)
        if (active()) await staffPost(path, { kind, call: s.call, sdp: pc.localDescription.sdp })
      }
      if (host) {
        s.call = crypto.randomUUID()
        await publish('offer')
      }
      if (!active()) return
      set('Waiting for the other participant…')
      const until = Date.now() + 150000
      async function poll() {
        try {
          const { signal: m } = await staffGet(path)
          if (!active()) return
          if (m?.kind === 'end' && s.call === m.call) return stop('Call ended', false)
          if (!pc.remoteDescription && m) {
            if (!host && m.kind === 'offer') {
              s.call = m.call
              await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp })
              await publish('answer')
            } else if (host && m.kind === 'answer' && m.call === s.call)
              await pc.setRemoteDescription({ type: 'answer', sdp: m.sdp })
          }
          s.misses = 0
          if (!['connected', 'disconnected'].includes(pc.connectionState) && Date.now() > until) return fail()
          if (active()) s.timer = setTimeout(poll, pc.connectionState === 'connected' ? 6000 : 1800)
        } catch (error) {
          if (
            active() &&
            pc.connectionState === 'connected' &&
            (!error.response || error.response.status >= 500) &&
            (s.misses || 0) < 2
          ) {
            s.misses = (s.misses || 0) + 1
            s.timer = setTimeout(poll, 2500)
            return
          }
          fail()
        }
      }
      await poll()
    } catch {
      fail()
    }
  }
  function toggle(kind, value, update) {
    session.current?.stream
      ?.getTracks()
      .filter((t) => t.kind === kind)
      .forEach((t) => {
        t.enabled = value
      })
    update(!value)
  }
  return (
    <div className="cx-call">
      {running ? (
        <>
          <video autoPlay playsInline ref={peer} />
          <video autoPlay muted playsInline ref={local} />
          <div className="st-line">
            <button className="st-btn" onClick={() => toggle('audio', muted, mute)}>
              <Mic />
              {muted ? 'Unmute' : 'Mute'}
            </button>
            {!audioOnly && (
              <button className="st-btn" onClick={() => toggle('video', hidden, hide)}>
                <Camera />
                {hidden ? 'Show' : 'Hide'}
              </button>
            )}
            <button className="st-btn danger" onClick={() => stop()}>
              <PhoneOff />
              End call
            </button>
          </div>
        </>
      ) : (
        <>
          <label className="st-check">
            <input type="checkbox" checked={audioOnly} onChange={(e) => setAudioOnly(e.target.checked)} />
            Microphone only
          </label>
          <SoundCheck />
          <button className="st-btn" onClick={connect}>
            <Video />
            {host ? 'Start' : 'Join'} video visit
          </button>
        </>
      )}
      {delay != null && <small>Network round trip · {delay} ms</small>}
      <small role="status">
        {status ||
          (audioOnly
            ? 'Camera off. Both people must join.'
            : 'Uses your camera and microphone. Both people must join.')}
      </small>
    </div>
  )
}
