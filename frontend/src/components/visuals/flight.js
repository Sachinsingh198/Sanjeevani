import { PerspectiveCamera, Vector3 } from 'three'

// Project articulated wings onto one transparent canvas without requiring WebGL.
export function startFlight(canvas) {
  const context = canvas.getContext('2d')
  if (!context) return
  const camera = new PerspectiveCamera(45, 900/580, 1, 2000)
  camera.position.z = 700
  const point = new Vector3()
  const hero = canvas.closest('section')
  let frame, last = 0, time = 0, target = 0, visible = false
  function steer(event) {
    const box = hero.getBoundingClientRect()
    target = ((event.clientX-box.left)/box.width-.5)*65
  }
  function draw(now) {
    frame = requestAnimationFrame(draw)
    if (now-last < 33) return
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
  const observer = new IntersectionObserver(([entry])=>{
    if (entry.isIntersecting === visible) return
    visible = entry.isIntersecting
    if (visible) frame = requestAnimationFrame(draw)
    else cancelAnimationFrame(frame)
  })
  observer.observe(canvas)
  hero.addEventListener('pointermove',steer)
  return ()=>{
    observer.disconnect()
    hero.removeEventListener('pointermove',steer)
    cancelAnimationFrame(frame)
    context.clearRect(0,0,1350,870)
  }
}
