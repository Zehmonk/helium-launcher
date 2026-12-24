import assert from 'node:assert/strict'
import test from 'node:test'
import { FpsBenchmark } from '../src/fpsBenchmark.ts'

test('parses helium/vodka interval, fps, gpu, cpu prep, draws, and hitches accurately', () => {
  const bench = new FpsBenchmark()
  bench.startRecording(1000)

  const intervalLine =
    '[stderr] 2026-12-19T20:00:00Z INFO larp_gpu::host: times between presents over 275 frames: shortest 15.1 ms, median 18.0, 95th percentile 21.4, 99th 24.5, longest 29.0; total interval 5000000 us'
  const fpsLine =
    '[stderr] 2026-12-19T20:00:00Z INFO larp_gpu::host: 55.0 fps, 18.2 ms/frame (6.1 ms preparing: copies 0.1 ms 1.1 MB; 12.4 ms on the GPU; 0.1 ms copying back 0.0 MB), 6063 draws/frame'
  const hitchLine =
    '[stderr] 2026-12-19T20:00:01Z WARN larp_gpu::host: hitch: frame interval exceeded threshold dt_ms=66.0 present_ms=0.3 prep_ms=18.0 draws=6345 making=0'

  assert.equal(bench.ingest(intervalLine), true)
  assert.equal(bench.ingest(fpsLine), true)
  assert.equal(bench.ingest(hitchLine), true)
  assert.equal(bench.ingest('unrelated info log line'), false)

  assert.equal(Math.round(bench.currentFps * 10) / 10, 55.0)
  assert.equal(Math.round(bench.avgFps * 10) / 10, 55.0)
  assert.equal(bench.p99Ms, 24.5)
  assert.equal(Math.round(bench.low1Fps * 10) / 10, 40.8)
  assert.equal(bench.gpuWaitMs, 12.4)
  assert.equal(bench.cpuPrepMs, 18.0)
  assert.equal(bench.draws, 6345)
  assert.equal(bench.hitches, 1)
  assert.equal(bench.worstHitchMs, 66.0)
  assert.equal(bench.bottleneck, 'ok50')

  bench.stopRecording(6000)
  const report = bench.formatReport('RTX 3060 Ti', 'Helium 50+ Quality')
  assert.match(report, /RTX 3060 Ti/)
  assert.match(report, /Avg FPS: 55\.0/)
  assert.match(report, /Target check \(50\+ FPS\): PASS/)
  assert.match(report, /Hitches: 1/)

  bench.reset()
  assert.equal(bench.currentFps, null)
  assert.equal(bench.samples.length, 0)
  assert.equal(bench.hitches, 0)
  assert.equal(bench.bottleneck, 'idle')
})

test('detects CPU vs GPU bottleneck below 50 FPS', () => {
  const bench = new FpsBenchmark()
  bench.startRecording(0)
  bench.ingest('25.4 fps, 39.4 ms/frame (14.2 ms preparing: copies 0.2 ms 1.4 MB; 5.0 ms on the GPU; 0.1 ms copying back 0.0 MB), 6071 draws/frame')
  assert.equal(bench.bottleneck, 'cpu')

  bench.reset()
  bench.startRecording(0)
  bench.ingest('34.0 fps, 29.4 ms/frame (4.2 ms preparing: copies 0.1 ms 0.5 MB; 24.0 ms on the GPU; 0.1 ms copying back 0.0 MB), 5100 draws/frame')
  assert.equal(bench.bottleneck, 'gpu')
})
