import { useEffect, useRef, useState } from 'react'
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
export default function VideoVisit({ id, host }) {
  const [status, set] = useState(''),
    [running, start] = useState(false)
  const [muted, mute] = useState(false),
    [hidden, hide] = useState(false)
  const session = useRef(null),
    local = useRef(null),
    peer = useRef(null)
  const path = '/clinic/calls/' + id
  function stop(message = 'Call ended', send = true) {
    const s = session.current
    if (!s) return
    session.current = null
    clearTimeout(s.timer)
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
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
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
        if (pc.connectionState === 'connected') set('Connected')
        if (['failed', 'disconnected'].includes(pc.connectionState)) fail()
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
          if (pc.connectionState !== 'connected' && Date.now() > until) return fail()
          if (active()) s.timer = setTimeout(poll, pc.connectionState === 'connected' ? 6000 : 1800)
        } catch {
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
            <button className="st-btn" onClick={() => toggle('video', hidden, hide)}>
              <Camera />
              {hidden ? 'Show' : 'Hide'}
            </button>
            <button className="st-btn danger" onClick={() => stop()}>
              <PhoneOff />
              End call
            </button>
          </div>
        </>
      ) : (
        <button className="st-btn" onClick={connect}>
          <Video />
          {host ? 'Start' : 'Join'} video visit
        </button>
      )}
      <small role="status">{status || 'Uses your camera and microphone. Both people must join.'}</small>
    </div>
  )
}
