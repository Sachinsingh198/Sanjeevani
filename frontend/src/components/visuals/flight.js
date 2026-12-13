import { PerspectiveCamera, Vector3 } from 'three'

// Project articulated wings onto one transparent canvas without requiring WebGL.
export function startFlight(canvas) {
  const context = canvas.getContext('2d')
  if (!context) return
  const camera = new PerspectiveCamera(45, 900/580, 1, 2000)
  camera.position.z = 700
  const point = new Vector3()
  const hero = canvas.closest('section')
  const valley = canvas.parentElement
  const peaks = valley.querySelector('.summits')
  const trees = valley.querySelector('.near-pines')
  let frame, last = 0, time = 0, target = 0
  context.scale(.8,.8)
  function steer(event) {
    const box = hero.getBoundingClientRect()
    const offset = (event.clientX-box.left)/box.width-.5
    target = offset*65
    peaks.style.translate = (offset*6)+'px 0'
    trees.style.translate = (offset*-16)+'px 0'
  }
  function draw(now) {
    frame = requestAnimationFrame(draw)
    if (now-last < 48) return
    time += Math.min(50,now-last)/1000
    last = now
    camera.position.x += (target-camera.position.x)*.08
    camera.updateMatrixWorld()
    context.clearRect(0,0,1350,870)
    context.fillStyle = '#204743'
    for (let i=0;i<7;i++) {
      const phase = time*.23+i*.035
      const x = 30+Math.sin(phase)*96-i*31
      const y = 171+Math.sin(i*2)*21+Math.sin(phase*2)*12
      const z = Math.cos(phase)*100-i*14
      const flap = Math.sin(time*4+i)*5+3
      context.beginPath()
      for (const [u,v,w] of [[-12,flap,4],[-4,4,1],[0,1,-4],[5,4,1],[12,flap,4],[5,2,0],[0,-2,5],[-5,2,0]]) {
        point.set(x+u,y+v,z+w).project(camera)
        context.lineTo((1+point.x)*675,(1-point.y)*435)
      }
      context.fill()
    }
  }
  frame = requestAnimationFrame(draw)
  hero.addEventListener('pointermove',steer)
  return ()=>{
    hero.removeEventListener('pointermove',steer)
    cancelAnimationFrame(frame)
    peaks.style.translate = trees.style.translate = ''
    context.setTransform(1,0,0,1,0,0)
    context.clearRect(0,0,canvas.width,canvas.height)
  }
}
