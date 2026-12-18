// Render a single small light map. CSS moves the layer without a WebGL render loop.
export function paintSky(layer) {
  if (layer.dataset.painted || !window.WebGLRenderingContext ||
      navigator.deviceMemory <= 3 || navigator.hardwareConcurrency <= 4) return
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 96
  const gl = canvas.getContext('webgl', {
    antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true,
  })
  if (!gl) return
  const program = gl.createProgram()
  function attach(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  try {
    attach(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }')
    attach(gl.FRAGMENT_SHADER, `
      precision mediump float;
      void main() {
        vec2 uv = gl_FragCoord.xy / vec2(384.,96.);
        float band = uv.y - .6 - .12 * sin(uv.x * 8.) - .05 * sin(uv.x * 16.);
        float glow = exp(-band * band * 29.) * sin(uv.x * 3.14159);
        vec3 tint = mix(vec3(.3,1.,.81),vec3(.57,.72,1.),uv.x);
        gl_FragColor = vec4(tint * glow, glow);
      }
    `)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
    gl.useProgram(program)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW)
    const p = gl.getAttribLocation(program, 'p')
    gl.enableVertexAttribArray(p)
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.deleteBuffer(buffer)
    layer.style.backgroundImage = 'url(' + canvas.toDataURL() + ')'
    layer.dataset.painted = 'true'
  } finally {
    gl.deleteProgram(program)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
