export type BottleneckKind = 'idle' | 'ok50' | 'cpu' | 'gpu'

const MAX_SAMPLES = 60

export class FpsBenchmark {
  recording = false
  startedAt: number | null = null
  endedAt: number | null = null

  currentFps: number | null = null
  frameMs: number | null = null
  medianMs: number | null = null
  p99Ms: number | null = null
  low1Fps: number | null = null
  longestMs: number | null = null
  cpuPrepMs: number | null = null
  gpuWaitMs: number | null = null
  draws: number | null = null

  totalFrames = 0
  totalUs = 0
  minFps: number | null = null
  maxFps: number | null = null
  worstLow1Fps: number | null = null
  hitches = 0
  worstHitchMs: number | null = null
  samples: number[] = []
  hasIntervalTotal = false

  onGameStart(now = Date.now()): void {
    this.reset()
    this.recording = true
    this.startedAt = now
  }

  onGameStop(now = Date.now()): void {
    if (this.recording) {
      this.recording = false
      this.endedAt = now
    }
  }

  startRecording(now = Date.now()): void {
    this.reset()
    this.recording = true
    this.startedAt = now
  }

  stopRecording(now = Date.now()): void {
    this.recording = false
    this.endedAt = now
  }

  reset(): void {
    this.recording = false
    this.startedAt = null
    this.endedAt = null
    this.currentFps = null
    this.frameMs = null
    this.medianMs = null
    this.p99Ms = null
    this.low1Fps = null
    this.longestMs = null
    this.cpuPrepMs = null
    this.gpuWaitMs = null
    this.draws = null
    this.totalFrames = 0
    this.totalUs = 0
    this.minFps = null
    this.maxFps = null
    this.worstLow1Fps = null
    this.hitches = 0
    this.worstHitchMs = null
    this.samples = []
    this.hasIntervalTotal = false
  }

  get avgFps(): number | null {
    if (this.totalFrames > 0 && this.totalUs > 0) {
      return (this.totalFrames * 1e6) / this.totalUs
    }
    if (this.samples.length === 0) return null
    const sum = this.samples.reduce((acc, v) => acc + v, 0)
    return sum / this.samples.length
  }

  get bottleneck(): BottleneckKind {
    if (this.currentFps == null) return 'idle'
    if (this.currentFps >= 50) return 'ok50'
    const prep = this.cpuPrepMs ?? 0
    const gpu = this.gpuWaitMs ?? 0
    if (prep >= 9 || prep > gpu + 2) return 'cpu'
    if (gpu >= 9) return 'gpu'
    return 'cpu'
  }

  get hasData(): boolean {
    return this.currentFps != null || this.samples.length > 0 || this.hitches > 0
  }

  private pushSample(fps: number): void {
    if (!Number.isFinite(fps) || fps <= 0) return
    this.samples.push(fps)
    if (this.samples.length > MAX_SAMPLES) {
      this.samples.splice(0, this.samples.length - MAX_SAMPLES)
    }
    this.minFps = this.minFps == null ? fps : Math.min(this.minFps, fps)
    this.maxFps = this.maxFps == null ? fps : Math.max(this.maxFps, fps)
  }

  ingest(text: string): boolean {
    let changed = false

    // Full reporting window from helium.exe / vodka.exe:
    // "times between presents over 115 frames: shortest 23.5 ms, median 43.6, 95th percentile 59.5, 99th 66.7, longest 71.7; ... total interval 5117931 us"
    const report = text.match(/\btimes between presents over (\d+) frames:.*?\btotal interval (\d+) us\b/)
    if (report) {
      const frames = Number(report[1])
      const us = Number(report[2])
      if (Number.isSafeInteger(frames) && Number.isSafeInteger(us) && frames > 0 && us > 0) {
        const fps = (frames * 1e6) / us
        this.currentFps = fps
        this.frameMs = us / (frames * 1000)
        this.hasIntervalTotal = true
        if (this.recording || this.startedAt == null) {
          this.totalFrames += frames
          this.totalUs += us
          this.pushSample(fps)
        }
        const medianMatch = text.match(/\bmedian\s+(\d+(?:\.\d+)?)/i)
        if (medianMatch) this.medianMs = Number(medianMatch[1])
        const p99Match = text.match(/\b99th\s+(\d+(?:\.\d+)?)/i)
        if (p99Match) {
          const p99 = Number(p99Match[1])
          if (Number.isFinite(p99) && p99 > 0) {
            this.p99Ms = p99
            const low = 1000 / p99
            this.low1Fps = low
            if (this.recording || this.startedAt == null) {
              this.worstLow1Fps = this.worstLow1Fps == null ? low : Math.min(this.worstLow1Fps, low)
            }
          }
        }
        const longestMatch = text.match(/\blongest\s+(\d+(?:\.\d+)?)/i)
        if (longestMatch) this.longestMs = Number(longestMatch[1])
        changed = true
      }
    }

    // Per-second summary line:
    // "23.5 fps, 42.5 ms/frame (11.2 ms preparing: copies 0.1 ms 1.3 MB; 8.1 ms on the GPU; ...), 6063 draws/frame"
    const sample = text.match(/\b(\d+(?:\.\d+)?)\s*fps,?\s+(\d+(?:\.\d+)?)\s*ms\/frame\b/i)
    if (sample) {
      const fps = Number(sample[1])
      const ms = Number(sample[2])
      if (Number.isFinite(fps) && Number.isFinite(ms)) {
        if (!this.hasIntervalTotal) {
          this.currentFps = fps
          this.frameMs = ms
          if (this.recording || this.startedAt == null) {
            this.pushSample(fps)
          }
        }
        const prepMatch = text.match(/\((\d+(?:\.\d+)?)\s*ms preparing/i)
        if (prepMatch) this.cpuPrepMs = Number(prepMatch[1])
        const gpuMatch = text.match(/(\d+(?:\.\d+)?)\s*ms on the GPU/i)
        if (gpuMatch) this.gpuWaitMs = Number(gpuMatch[1])
        const drawsMatch = text.match(/\b(\d+)\s*draws\/frame\b/i)
        if (drawsMatch) this.draws = Number(drawsMatch[1])
        changed = true
      }
    }

    // Hitch detection:
    // "WARN larp_gpu::host: hitch: frame interval exceeded threshold dt_ms=66.0 ..."
    const hitch = text.match(/\bhitch:\s*frame interval exceeded threshold\s+dt_ms=(\d+(?:\.\d+)?)/i)
    if (hitch) {
      const dt = Number(hitch[1])
      if (Number.isFinite(dt) && dt > 0) {
        if (this.recording || this.startedAt == null) {
          this.hitches += 1
          this.worstHitchMs = this.worstHitchMs == null ? dt : Math.max(this.worstHitchMs, dt)
        }
        const prepMatch = text.match(/\bprep_ms=(\d+(?:\.\d+)?)/i)
        if (prepMatch) this.cpuPrepMs = Number(prepMatch[1])
        const drawsMatch = text.match(/\bdraws=(\d+)/i)
        if (drawsMatch) this.draws = Number(drawsMatch[1])
        changed = true
      }
    }

    return changed
  }

  formatReport(gpuName: string, profileName: string): string {
    const fmt = (v: number | null, digits = 1, unit = '') =>
      v == null ? '—' : `${v.toFixed(digits)}${unit}`
    const durationSec = this.startedAt
      ? Math.max(0, Math.round(((this.endedAt ?? Date.now()) - this.startedAt) / 1000))
      : 0
    return [
      `Helium Launcher — FPS Benchmark Report`,
      `GPU: ${gpuName || 'Unknown'}`,
      `Profile: ${profileName || 'Custom'}`,
      `Duration: ${durationSec} s | Samples: ${this.samples.length} | Frames: ${this.totalFrames}`,
      `Current FPS: ${fmt(this.currentFps)} | Avg FPS: ${fmt(this.avgFps)}`,
      `Min / Max FPS: ${fmt(this.minFps)} / ${fmt(this.maxFps)}`,
      `1% Low FPS: ${fmt(this.low1Fps)} (p99 ${fmt(this.p99Ms, 1, ' ms')}) | Worst 1% Low: ${fmt(this.worstLow1Fps)}`,
      `Frame Time: ${fmt(this.frameMs, 1, ' ms')} | CPU Prep: ${fmt(this.cpuPrepMs, 1, ' ms')} | GPU: ${fmt(this.gpuWaitMs, 1, ' ms')}`,
      `Draws/frame: ${this.draws ?? '—'} | Hitches: ${this.hitches} (worst ${fmt(this.worstHitchMs, 1, ' ms')})`,
      `Target check (50+ FPS): ${this.avgFps != null && this.avgFps >= 50 ? 'PASS' : 'BELOW TARGET'}`,
    ].join('\n')
  }

  drawSparkline(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const w = canvas.width
    const h = canvas.height
    ctx.clearRect(0, 0, w, h)

    // Subtle grid backdrop
    const padX = 6
    const padY = 8
    const plotW = w - padX * 2
    const plotH = h - padY * 2

    const maxVal = Math.max(70, ...this.samples, 60)
    const yFor = (fps: number) => padY + plotH * (1 - Math.min(fps, maxVal) / maxVal)

    // Dashed 50 FPS target line
    const y50 = yFor(50)
    ctx.save()
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)'
    ctx.lineWidth = 1
    ctx.setLineDash([4, 4])
    ctx.beginPath()
    ctx.moveTo(padX, y50)
    ctx.lineTo(w - padX, y50)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = 'rgba(52, 211, 153, 0.85)'
    ctx.font = 'bold 10px system-ui, sans-serif'
    ctx.fillText('50 FPS', padX + 4, Math.max(12, y50 - 3))
    ctx.restore()

    if (this.samples.length === 0) {
      ctx.fillStyle = 'rgba(154, 176, 207, 0.55)'
      ctx.font = '11px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('Waiting for game FPS telemetry…', w / 2, h / 2 + 4)
      ctx.textAlign = 'left'
      return
    }

    const step = this.samples.length > 1 ? plotW / (MAX_SAMPLES - 1) : 0
    const startX = w - padX - (this.samples.length - 1) * step

    const pts = this.samples.map((fps, i) => ({ x: startX + i * step, y: yFor(fps) }))

    // Area fill gradient
    const fillGrad = ctx.createLinearGradient(0, padY, 0, h - padY)
    fillGrad.addColorStop(0, 'rgba(56, 189, 248, 0.30)')
    fillGrad.addColorStop(1, 'rgba(129, 140, 248, 0.02)')
    ctx.beginPath()
    ctx.moveTo(pts[0].x, h - padY)
    for (const p of pts) ctx.lineTo(p.x, p.y)
    ctx.lineTo(pts[pts.length - 1].x, h - padY)
    ctx.closePath()
    ctx.fillStyle = fillGrad
    ctx.fill()

    // Stroke line
    const lineGrad = ctx.createLinearGradient(startX, 0, w - padX, 0)
    lineGrad.addColorStop(0, '#38bdf8')
    lineGrad.addColorStop(1, '#818cf8')
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
    ctx.strokeStyle = lineGrad
    ctx.lineWidth = 2
    ctx.stroke()

    // Latest point dot
    const last = pts[pts.length - 1]
    const lastFps = this.samples[this.samples.length - 1]
    ctx.beginPath()
    ctx.arc(last.x, last.y, 3.5, 0, Math.PI * 2)
    ctx.fillStyle = lastFps >= 50 ? '#34d399' : lastFps >= 35 ? '#fbbf24' : '#f87171'
    ctx.fill()
  }
}
