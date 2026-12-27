import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '../../context/LanguageContext'

// Coordinates in centimetres. Front views face +Z, profile views face +X.
// Each chain starts at the hip or shoulder and ends at the toes or fingers.
function skeleton(pose) {
  const warrior = pose === 'virabhadrasana',
    chair = pose === 'utkatasana',
    cobra = pose === 'bhujangasana'
  const hip = cobra ? [7, 10, 0] : chair ? [-25, 60, 0] : warrior ? [0, 66, 0] : [0, 94, 0]
  const neck = cobra ? [49, 48, 0] : chair ? [4, 109, 0] : [0, hip[1] + 57, 0]
  const head = cobra ? [56, 67, 0] : chair ? [12, 128, 0] : [0, neck[1] + 21, 0]
  const limbs = [-1, 1].map((s) => {
    if (chair)
      return [
        [
          [-25, 60, 10 * s],
          [17, 49, 10 * s],
          [0, 7, 10 * s],
          [17, 4, 10 * s],
        ],
        [
          [4, 109, 17 * s],
          [20, 134, 17 * s],
          [34, 158, 16 * s],
          [41, 170, 16 * s],
        ],
      ]
    if (cobra)
      return [
        [
          [7, 10, 9 * s],
          [-36, 7, 9 * s],
          [-80, 5, 9 * s],
          [-97, 3, 9 * s],
        ],
        [
          [49, 47, 17 * s],
          [33, 22, 19 * s],
          [52, 4, 19 * s],
          [66, 3, 19 * s],
        ],
      ]
    if (warrior)
      return [
        s < 0
          ? [
              [-10, 66, 0],
              [-50, 50, 0],
              [-50, 7, 0],
              [-68, 4, 0],
            ]
          : [
              [10, 66, 0],
              [42, 37, 0],
              [74, 7, 0],
              [80, 4, 16],
            ],
        [
          [17 * s, 123, 0],
          [47 * s, 123, 0],
          [74 * s, 123, 0],
          [88 * s, 123, 0],
        ],
      ]
    if (pose === 'vrikshasana')
      return [
        s < 0
          ? [
              [-10, 94, 0],
              [-11, 51, 0],
              [-12, 7, 0],
              [-12, 4, 17],
            ]
          : [
              [10, 94, 0],
              [41, 66, 9],
              [-1, 78, 1],
              [-2, 61, 1],
            ],
        [
          [17 * s, 151, 0],
          [23 * s, 122, 10],
          [3 * s, 137, 21],
          [2 * s, 151, 21],
        ],
      ]
    return [
      [
        [10 * s, 94, 0],
        [10 * s, 51, 0],
        [10 * s, 7, 0],
        [10 * s, 4, 17],
      ],
      [
        [17 * s, 151, 0],
        [22 * s, 121, 0],
        [23 * s, 94, 0],
        [23 * s, 80, 0],
      ],
    ]
  })
  return { hip, neck, head, limbs, profile: chair || cobra }
}

function draw(T, canvas, pose) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-110, 110, 110, -110, 1, 1200)
  const sun = new T.DirectionalLight(0xfff7e4, 2.2)
  sun.position.set(-150, 260, 200)
  scene.add(sun, new T.HemisphereLight(0xfffcf6, 0x8ea19f, 1.9))
  const { hip, neck, head, limbs, profile } = skeleton(pose)
  const skin = 0xbd7954,
    hair = 0x302634,
    shirt = 0x097e70,
    pants = 0x253d62
  const vec = (p) => new T.Vector3(...p)
  function mesh(geometry, color, position) {
    const m = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, roughness: 0.8 }))
    m.position.copy(position)
    scene.add(m)
    return m
  }
  function ball(p, x, y, z, color) {
    const m = mesh(new T.SphereGeometry(1, 24, 16), color, vec(p))
    m.scale.set(x, y, z)
    return m
  }
  function link(a, b, r1, r2, color) {
    const axis = vec(b).sub(vec(a))
    const m = mesh(
      new T.CylinderGeometry(r2, r1, axis.length(), 24),
      color,
      vec(a).add(vec(b)).multiplyScalar(0.5),
    )
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize())
  }
  const cobra = pose === 'bhujangasana'
  mesh(new T.BoxGeometry(205, 1.6, 78), 0x578e8b, new T.Vector3(0, -0.8, 0))
  for (const x of [-93, 93]) mesh(new T.BoxGeometry(1, 0.1, 78), 0xe4cd92, new T.Vector3(x, 0, 0))
  ball(hip, profile ? 10 : 16, 10, profile ? 16 : 10, pants)
  const waist = vec(hip).lerp(vec(neck), 0.38).toArray()
  if (cobra) {
    waist[0] += 6
    waist[1] -= 6
  }
  link(hip, waist, 12, 10, shirt)
  ball(waist, 10, 10, 10, shirt)
  const chest = vec(waist).lerp(vec(neck), 0.7).toArray()
  link(waist, chest, 10, 12, shirt)
  link(chest, neck, 12, 10, shirt)
  ball(chest, profile ? 12 : 15, 13, profile ? 15 : 12, shirt)
  ball(neck, profile ? 11 : 18, 8, profile ? 18 : 11, shirt)
  link(neck, head, 5, 5, skin)
  const yaw = pose === 'virabhadrasana' ? -Math.PI / 2 : profile ? Math.PI / 2 : 0
  const face = (x, y, z) => [
    head[0] + x * Math.cos(yaw) + z * Math.sin(yaw),
    head[1] + y,
    head[2] - x * Math.sin(yaw) + z * Math.cos(yaw),
  ]
  ball(head, 9.4, 12, 9.4, skin)
  ball(face(0, 5, -2), 10, 9, 10, hair)
  ball(face(0, 11, -8), 5, 5, 5, hair)
  for (const s of [-1, 1]) ball(face(s * 3.6, 0, 8.7), 0.85, 1, 0.85, hair)
  ball(face(0, -2, 9), 1.3, 1.7, 1.4, skin)
  ball(face(0, -5, 8.5), profile ? 0.55 : 2, 0.42, profile ? 2 : 0.55, 0x803f39)
  for (const [leg, arm] of limbs) {
    for (const chain of [leg, arm]) {
      const lower = chain === leg
      const widths = lower ? [8, 6, 3.5, 3] : [5.5, 4, 2.6, 2]
      chain.forEach((p, i) => {
        const color = lower ? (i < 2 ? pants : skin) : i === 0 ? shirt : skin
        const w = widths[i]
        ball(p, w, w, w, color)
        if (i < 3) {
          if (!lower && i === 0) {
            const sleeve = vec(p).lerp(vec(chain[1]), 0.36).toArray()
            link(p, sleeve, 6, 5, shirt)
            link(sleeve, chain[1], 4.8, 4, skin)
          } else if (i === 2) {
            const end = vec(chain[i + 1])
            const axis = end.clone().sub(vec(p))
            const width = lower ? 4.6 : 3.5
            const palm = ball(vec(p).lerp(end, 0.5).toArray(), width, axis.length() / 2 + 1.5, width, skin)
            palm.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.clone().normalize())
            if (lower && p[1] < 10) {
              palm.scale.set(4.6, axis.length() / 2 + 1.5, 3.3)
              ball([p[0], 4, p[2]], 4, 4, 4, skin)
            }
          } else if (lower && i === 1) {
            const calf = vec(p)
              .lerp(vec(chain[i + 1]), 0.35)
              .toArray()
            link(p, calf, w, 6.4, color)
            link(calf, chain[i + 1], 6.4, widths[i + 1], color)
          } else link(p, chain[i + 1], w, widths[i + 1], color)
        }
      })
    }
  }
  const initialView = cobra ? 22 : profile ? 45 : 0
  let angle = 0
  function render() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    renderer.setSize(w, h, false)
    const half = Math.max(cobra ? 64 : 104, (108 * h) / w)
    camera.left = (-half * w) / h
    camera.right = -camera.left
    camera.top = half
    camera.bottom = -half
    const center = cobra ? 37 : 85
    camera.position.set(440 * Math.sin(angle), center + (cobra ? 115 : 65), 440 * Math.cos(angle))
    camera.lookAt(0, center, 0)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  const resize = new ResizeObserver(render)
  resize.observe(canvas)
  return {
    rotate(deg) {
      angle = ((deg + initialView) * Math.PI) / 180
      render()
    },
    dispose() {
      resize.disconnect()
      scene.traverse((node) => {
        node.geometry?.dispose()
        node.material?.dispose()
      })
      renderer.dispose()
    },
  }
}

export default function Instructor({ pose }) {
  const { l } = useLanguage()
  const ref = useRef(null),
    model = useRef(null)
  const [angle, set] = useState(0)
  const [status, update] = useState('loading')
  useEffect(() => {
    let live = true
    const canvas = ref.current
    const failed = () => {
      if (live) update('failed')
    }
    canvas.addEventListener('webglcontextlost', failed)
    import('three')
      .then((T) => {
        if (!live) return
        if (!canvas.getContext('webgl2', { alpha: true, antialias: true })) return failed()
        model.current = draw(T, canvas, pose)
        model.current.rotate(0)
        update('ready')
      })
      .catch(failed)
    return () => {
      live = false
      canvas.removeEventListener('webglcontextlost', failed)
      model.current?.dispose()
      model.current = null
    }
  }, [pose])
  return (
    <div className="studio-stack">
      <canvas
        ref={ref}
        style={{
          display: status === 'ready' ? 'block' : 'none',
          width: '100%',
          height: 'min(39dvh,360px)',
          borderRadius: 16,
          background: 'linear-gradient(#bde4df,#fff3d3)',
        }}
        aria-label={l('आसन का 3D नमूना', '3D pose reference')}
      />
      {status === 'ready' ? (
        <label>
          {l('दृश्य घुमाएँ', 'Rotate view')} · {angle}°
          <input
            type="range"
            style={{ width: '100%' }}
            min="-180"
            max="180"
            step="5"
            value={angle}
            onChange={(e) => {
              set(Number(e.target.value))
              model.current.rotate(Number(e.target.value))
            }}
          />
        </label>
      ) : (
        <small role="status">
          {status === 'loading'
            ? l('खुल रहा है…', 'Loading model…')
            : l('3D उपलब्ध नहीं है। चित्र देखें।', '3D unavailable. Use the illustrated guide above.')}
        </small>
      )}
    </div>
  )
}
