import type { ConfigFit } from '../../budget'
import { HELIUM_GPUS, detectHeliumGpu, graphicsPresets, matchesPreset, presetHistory } from '../../graphics-presets'
import { t } from '../../i18n'
import { compactGpuName, displayChoice, el, formatChoiceLabel, formatSliderReadout, replaceContent, settingValue, tx } from '../../render'
import { state } from '../../state'
import { esc } from '../../ui'
import { renderFitHint } from '../../vram-fit'
import { settingCopy } from './copy'

const customHint = 'Your own mix of the settings below.'

function verdict(fit: ConfigFit, preset?: string): string {
  if (!fit.budget_gb) return t('Quality preset')
  const gpu = compactGpuName(state.hardware?.gpu)
  if (fit.verdict === 'over') {
    return preset ? t('{0} needs more VRAM than your {1} has', preset, gpu) : t('Your mix needs more VRAM than your {0} has', gpu)
  }
  // Compute advice also makes the verdict tight, without any shortage of memory.
  if (fit.reasons.some(reason => !reason.params.length)) {
    return preset ? t('{0} only just fits your {1}', preset, gpu) : t('Your mix only just fits your {0}', gpu)
  }
  return preset ? t('{0} fits your {1}', preset, gpu) : t('Your mix fits your {0}', gpu)
}

function renderHeliumOptimizerCard(pending: boolean): string {
  const detected = detectHeliumGpu(state.hardware?.gpu, state.hardware?.ramBytes)
  const activeProfile = state.config.launch.gpuOptimizerProfile
  const selected = HELIUM_GPUS.some(g => g.id === activeProfile)
    ? activeProfile
    : (detected ?? 'rtx3060ti')
  const info = HELIUM_GPUS.find(g => g.id === selected) ?? HELIUM_GPUS[0]
  const bench = state.fpsBench
  const fpsOpen = !!state.fpsDrawerOpen
  const fpsText = bench?.currentFps != null
    ? `${bench.currentFps.toFixed(1)} FPS ${fpsOpen ? '▴' : '▾'}`
    : `FPS ${fpsOpen ? '▴' : '▾'}`
  return `<div class="helium-strip" aria-label="${tx('Helium GPU Optimizer')}">
    <div class="helium-strip-gpus" role="group" aria-label="${tx('Target GPU profile')}">
      ${HELIUM_GPUS.map(g => {
        const isSel = g.id === info.id
        const isDet = g.id === detected
        const short = g.id === 'rtx4060_5600' ? '4060·32G' : g.label.replace(/^RTX\s+/i, '')
        return `<button type="button" class="helium-chip${isSel ? ' active' : ''}"
          data-action="helium-preset" data-helium-gpu="${g.id}" data-helium-tier="smooth2x"
          title="${esc(g.label)} · ${esc(g.arch)} · ${esc(g.note)}"${pending ? ' disabled' : ''}>${esc(short)}${isDet ? ' ★' : ''}</button>`
      }).join('')}
    </div>
    <div class="helium-strip-actions">
      <button type="button" class="btn sm" data-action="helium-preset" data-helium-gpu="${info.id}" data-helium-tier="maxfps" title="${tx('Clean native FPS preset without Frame Generation')}"${pending ? ' disabled' : ''}>
        ${tx('Max Native')}
      </button>
      <button type="button" class="btn sm" data-action="helium-preset" data-helium-gpu="${info.id}" data-helium-tier="quality50" title="${tx('Balanced sharp visuals, no Frame Generation')}"${pending ? ' disabled' : ''}>
        ${tx('Balanced')}
      </button>
      <button type="button" class="btn sm primary" data-action="helium-preset" data-helium-gpu="${info.id}" data-helium-tier="smooth2x" title="${tx('Hardware DLSS Frame Generation 2x (DLSS INT8 on RTX 30, native on RTX 40/50)')}"${pending ? ' disabled' : ''}>
        ${tx('Smooth 2×')}
      </button>
      <button type="button" class="btn sm helium-fps-toggle${fpsOpen ? ' active' : ''}" id="fps-drawer-toggle" data-action="fps-toggle-drawer" aria-expanded="${fpsOpen}" aria-controls="helium-fps-card">
        ${esc(fpsText)}
      </button>
    </div>
  </div>`
}

function renderFpsBenchmarkCard(): string {
  const bench = state.fpsBench
  const fmt = (v: number | null | undefined, digits = 1) => (v == null ? '—' : v.toFixed(digits))
  const rec = !!bench?.recording
  const has = !!bench?.hasData
  const overlayOn = !!state.config?.launch?.perfOverlay
  return `<section class="fps-monitor-card" id="helium-fps-card" aria-label="${tx('FPS Benchmark')}"${state.fpsDrawerOpen ? '' : ' hidden'}>
    <div class="fps-head">
      <span class="fps-head-meta" id="fps-val-meta">${tx('Waiting for game launch')}</span>
      <div class="helium-opt-status">
        <span class="helium-pill ${rec ? 'ok' : has ? 'cyan' : ''}" id="fps-status-badge">${rec ? tx('Recording') : has ? tx('Stopped') : tx('Idle')}</span>
        <button type="button" class="btn sm ghost" data-action="fps-toggle-overlay">
          ${overlayOn ? tx('F9 overlay: ON') : tx('F9 overlay: OFF')}
        </button>
      </div>
    </div>
    <div class="fps-metrics-grid">
      <div class="fps-metric"><small>${tx('Current FPS')}</small><strong id="fps-val-cur">${fmt(bench?.currentFps)}</strong></div>
      <div class="fps-metric"><small>${tx('Avg FPS')}</small><strong id="fps-val-avg">${fmt(bench?.avgFps)}</strong></div>
      <div class="fps-metric"><small>${tx('1% Low')}</small><strong id="fps-val-low">${fmt(bench?.low1Fps)}</strong></div>
      <div class="fps-metric"><small>${tx('Frame time')}</small><strong id="fps-val-ms">${bench?.frameMs == null ? '—' : `${fmt(bench.frameMs)} ms`}</strong></div>
      <div class="fps-metric"><small>${tx('CPU Prep')}</small><strong id="fps-val-prep">${bench?.cpuPrepMs == null ? '—' : `${fmt(bench.cpuPrepMs)} ms`}</strong></div>
      <div class="fps-metric"><small>${tx('Hitches')}</small><strong id="fps-val-hitch">${bench?.hitches ?? 0}</strong></div>
    </div>
    <div class="fps-canvas-wrap">
      <canvas id="helium-fps-canvas" width="640" height="64" aria-label="${tx('FPS timeline graph')}"></canvas>
    </div>
    <div class="helium-opt-foot">
      <span class="fps-target-note">${tx('Green dashed line = 50 FPS native target')}</span>
      <div class="helium-opt-actions">
        <button type="button" class="btn sm" data-action="fps-reset">${tx('Reset')}</button>
        <button type="button" class="btn sm" data-action="fps-copy">${tx('Copy report')}</button>
        <button type="button" class="btn sm primary" id="fps-record-btn" data-action="fps-toggle-record">${rec ? tx('Stop benchmark') : tx('Start benchmark')}</button>
      </div>
    </div>
  </section>`
}

export function renderGraphicsTop(fit: ConfigFit): string {
  const presets = graphicsPresets()
  const current = presets.find(matchesPreset)
  const history = presetHistory(current?.id)
  const entry = current ?? presets.find(item => item.id === history?.id) ?? presets.find(item => item.id === 'balanced')!
  const pending = state.hardwarePending || !state.settingsLoaded
  const art = (id: string) => `<canvas width="264" height="264" data-art="${id}" aria-hidden="true"></canvas>`
  const hint = renderFitHint(fit) + (history?.undo && !history.undo.launch.console
    ? `<button type="button" class="link-btn" id="undo-preset" data-action="undo-preset">${tx('Undo')}</button>` : '')
  return `${renderHeliumOptimizerCard(pending)}
    ${renderFpsBenchmarkCard()}
    <div class="verdict"><h1>${esc(verdict(fit, current && t(current.label)))}</h1>${hint}</div>
    <div class="looks" role="radiogroup" aria-label="${tx('Quality preset')}">
      ${presets.map(item => `<button type="button" class="look" role="radio" id="graphics-${item.id}"
        data-action="graphics-preset" data-profile="${item.id}" aria-checked="${item === current}"
        tabindex="${item === entry ? 0 : -1}"${pending ? ' disabled' : ''}>${art(item.id)}<span>${tx(item.label)}</span></button>`).join('')}
      <span class="look custom" role="radio" data-profile="custom" aria-disabled="true"
        aria-checked="${!current && !pending}"><span>${tx('Custom')}</span></span>
    </div>`
}

/** Describe a preset, or the player's own mix, in the side panel. */
export function showPreset(id?: string): void {
  const info = el('row-info')
  if (!info) return
  const presets = graphicsPresets()
  const preset = id === 'custom' ? undefined : presets.find(item => item.id === id) ?? presets.find(matchesPreset)
  document.querySelector('.setting-row.focused')?.classList.remove('focused')
  const value = (key: string) => preset?.settings[key] ?? settingValue(key)
  const textures = value('texture_detail')
  const facts: [string, string][] = [
    ['upscaler_mode', formatChoiceLabel(preset ? value('upscaler_mode') : displayChoice('upscaler_mode'))],
    ['texture_detail', formatChoiceLabel(textures === 'default' ? 'full' : textures)],
    ...['draw_scale', 'crowd_density', 'traffic_density'].map(key => [key, formatSliderReadout(key, value(key)).text] as [string, string]),
  ]
  info.dataset.preset = preset?.id ?? 'custom'
  info.innerHTML = `<h2>${tx(preset?.label ?? 'Custom')}</h2><p>${tx(preset?.hint ?? customHint)}</p>
    <dl class="costs">${facts.map(([key, text]) => `<div><dt>${tx(settingCopy[key].label)}</dt><dd>${esc(text)}</dd></div>`).join('')}</dl>`
}

// The logo, coarser or finer like the picture each preset gives.
const letter = 'M622 644Q615 621 636 621H690Q708 621 715 640L766 780L825 655Q852 585 916 612Q929 619 922 632Q858 618 835 671Q882 637 907 666Q868 655 814 716Q865 681 893 696Q853 696 798 766Q830 734 875 732L818 841Q807 861 790 861H749Q721 861 708 831Z'

function drawArt(): void {
  const path = new Path2D(letter)
  for (const canvas of document.querySelectorAll<HTMLCanvasElement>('.look canvas')) {
    const context = canvas.getContext('2d')
    const id = canvas.dataset.art!
    const size = canvas.width
    const grid = id === 'max-fps' ? 11 : id === 'performance' ? 20 : size
    const source = document.createElement('canvas')
    source.width = source.height = grid
    const draw = source.getContext('2d', { willReadFrequently: grid < size })
    if (!context || !draw) continue
    const look = canvas.closest<HTMLElement>('.look')!
    const color = getComputedStyle(look).color
    const alpha = look.getAttribute('aria-checked') === 'true' ? 0.24 : 0.15
    draw.scale(grid / 330, grid / 330)
    draw.translate(-604, -575)
    draw.fillStyle = draw.strokeStyle = color
    draw.fill(path)
    if (id === 'quality') {
      draw.save()
      draw.clip(path)
      draw.globalCompositeOperation = 'destination-out'
      draw.lineWidth = 5
      draw.beginPath()
      for (let x = -40; x < 60; x++) {
        draw.moveTo(560 + x * 15, 900)
        draw.lineTo(640 + x * 15, 560)
      }
      draw.stroke()
      draw.restore()
      draw.lineWidth = 7
      draw.stroke(path)
    }
    context.clearRect(0, 0, size, size)
    context.globalAlpha = alpha
    if (grid === size) {
      context.drawImage(source, 0, 0)
      continue
    }
    const pixels = draw.getImageData(0, 0, grid, grid).data
    const step = size / grid
    context.fillStyle = color
    for (let x = 0; x < grid; x++) {
      for (let y = 0; y < grid; y++) {
        const cover = pixels[(y * grid + x) * 4 + 3] / 255
        if (cover <= 0.12) continue
        context.globalAlpha = alpha * cover
        context.fillRect(x * step + 0.5, y * step + 0.5, step - 1.5, step - 1.5)
      }
    }
  }
}

export function drawGraphicsTop(fit: ConfigFit, show: boolean): void {
  const host = el('graphics-top')
  if (!host) return
  host.hidden = !show
  replaceContent(host, show ? renderGraphicsTop(fit) : '')
  if (show) {
    drawArt()
    const fpsCanvas = el<HTMLCanvasElement>('helium-fps-canvas')
    if (fpsCanvas && state.fpsBench) state.fpsBench.drawSparkline(fpsCanvas)
  }
}
