/**
 * GPU 视频增强管线（WebGL2）
 *
 * 说明：NVIDIA RTX Video Super Resolution 属于驱动 / NVIDIA RTX Video SDK 层能力，
 * 由主进程探测（见 src/main/services/gpu.ts）。当原生 VSR 运行时不可用时，
 * 这里提供一条完全本地、可验证的 GPU Shader 增强通路：
 *  - 4 邻域自适应锐化（CAS 思路，带过冲限制）
 *  - 逐帧从 <video> 上传纹理，2 倍设备像素渲染，避免浏览器二次缩放糊化
 * 所有异常都会自动降级为直接显示原始 <video>，不影响播放。
 */

const VERTEX_SOURCE = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`

const FRAGMENT_SOURCE = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
out vec4 outColor;

void main() {
  vec3 c = texture(uTex, vUv).rgb;
  vec3 n = texture(uTex, vUv + vec2(0.0, -uTexel.y)).rgb;
  vec3 s = texture(uTex, vUv + vec2(0.0,  uTexel.y)).rgb;
  vec3 w = texture(uTex, vUv + vec2(-uTexel.x, 0.0)).rgb;
  vec3 e = texture(uTex, vUv + vec2( uTexel.x, 0.0)).rgb;

  vec3 blurred = (n + s + w + e) * 0.25;
  vec3 highFreq = c - blurred;
  vec3 sharpened = c + highFreq * 0.42;

  // 限制锐化过冲，避免高对比边缘出现白边
  vec3 localMax = max(max(n, s), max(w, e));
  vec3 localMin = min(min(n, s), min(w, e));
  sharpened = clamp(sharpened, localMin - 0.04, localMax + 0.04);

  // 轻微的对比度补偿，弥补缩放后的细节损失
  sharpened = clamp((sharpened - 0.5) * 1.045 + 0.5, 0.0, 1.0);

  outColor = vec4(sharpened, 1.0);
}`

export interface EnhancerStatus {
  active: boolean
  backend: 'gpu-shader' | 'off'
  message: string
}

export class VideoEnhancer {
  private readonly canvas: HTMLCanvasElement
  private gl: WebGL2RenderingContext | null = null
  private program: WebGLProgram | null = null
  private texture: WebGLTexture | null = null
  private vao: WebGLVertexArrayObject | null = null
  private texelLocation: WebGLUniformLocation | null = null
  private video: HTMLVideoElement | null = null
  private failure: string | null = null
  private uploadedWidth = 0
  private uploadedHeight = 0

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.init()
  }

  private init(): void {
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      desynchronized: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false
    })
    if (!gl) {
      this.failure = '当前环境不支持 WebGL2'
      return
    }
    this.gl = gl

    try {
      const vertex = this.compile(gl.VERTEX_SHADER, VERTEX_SOURCE)
      const fragment = this.compile(gl.FRAGMENT_SHADER, FRAGMENT_SOURCE)
      const program = gl.createProgram()
      if (!program) throw new Error('无法创建着色器程序')
      gl.attachShader(program, vertex)
      gl.attachShader(program, fragment)
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) ?? '着色器链接失败')
      }
      gl.deleteShader(vertex)
      gl.deleteShader(fragment)
      this.program = program
      gl.useProgram(program)

      const vao = gl.createVertexArray()
      const buffer = gl.createBuffer()
      if (!vao || !buffer) throw new Error('无法创建顶点缓冲')
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        gl.STATIC_DRAW
      )
      const position = gl.getAttribLocation(program, 'aPos')
      gl.enableVertexAttribArray(position)
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
      this.vao = vao

      const texture = gl.createTexture()
      if (!texture) throw new Error('无法创建视频纹理')
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      this.texture = texture

      this.texelLocation = gl.getUniformLocation(program, 'uTexel')
      gl.uniform1i(gl.getUniformLocation(program, 'uTex'), 0)
    } catch (error) {
      this.failure = error instanceof Error ? error.message : 'GPU 增强初始化失败'
      this.program = null
    }
  }

  private compile(type: number, source: string): WebGLShader {
    const gl = this.gl as WebGL2RenderingContext
    const shader = gl.createShader(type)
    if (!shader) throw new Error('无法创建着色器')
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) ?? '未知编译错误'
      gl.deleteShader(shader)
      throw new Error(log)
    }
    return shader
  }

  get status(): EnhancerStatus {
    if (this.failure) return { active: false, backend: 'off', message: this.failure }
    if (!this.video || !this.program) return { active: false, backend: 'off', message: '增强未启用' }
    return { active: true, backend: 'gpu-shader', message: 'GPU Shader 增强运行中' }
  }

  /** 绑定视频源并开启增强；返回是否成功 */
  enable(video: HTMLVideoElement): boolean {
    if (this.failure) return false
    this.video = video
    return this.program !== null && this.gl !== null
  }

  disable(): void {
    this.video = null
  }

  /** 按照显示尺寸调整画布分辨率（受限于 2x DPR，最高 2560 宽） */
  resize(cssWidth: number, cssHeight: number, devicePixelRatio = 1): void {
    const ratio = Math.min(2, Math.max(1, devicePixelRatio))
    const width = Math.max(1, Math.min(2560, Math.round(cssWidth * ratio)))
    const height = Math.max(1, Math.round((width * cssHeight) / Math.max(1, cssWidth)))
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width
      this.canvas.height = height
    }
  }

  /** 每帧调用：上传视频帧并渲染增强结果 */
  render(): void {
    const gl = this.gl
    const video = this.video
    if (!gl || !this.program || !video || video.readyState < 2) return

    const width = video.videoWidth
    const height = video.videoHeight
    if (width === 0 || height === 0) return

    try {
      gl.viewport(0, 0, this.canvas.width, this.canvas.height)
      gl.useProgram(this.program)
      gl.bindVertexArray(this.vao)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.texture)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)

      if (width !== this.uploadedWidth || height !== this.uploadedHeight) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video)
        this.uploadedWidth = width
        this.uploadedHeight = height
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video)
      }

      if (this.texelLocation) {
        gl.uniform2f(this.texelLocation, 1 / width, 1 / height)
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    } catch (error) {
      this.failure = error instanceof Error ? error.message : '渲染视频帧失败'
      this.video = null
    }
  }

  dispose(): void {
    const gl = this.gl
    this.video = null
    if (!gl) return
    if (this.texture) gl.deleteTexture(this.texture)
    if (this.vao) gl.deleteVertexArray(this.vao)
    if (this.program) gl.deleteProgram(this.program)
    this.texture = null
    this.vao = null
    this.program = null
    this.gl = null
  }
}
