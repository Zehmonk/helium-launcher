import { applyWithUndo, type GraphicsPreset } from '../graphics-presets'
import { setNotice } from '../feedback'
import { t } from '../i18n'
import { isBusyProcess, tx } from '../render'
import { state } from '../state'
import type { LaunchOptions, Values } from '../types'
import { esc } from '../ui'
import { clearTrimUndo } from '../vram-fit'
import { type Page, views } from '../views'

export interface PcBuildSpec {
  id: string
  tier: string
  title: string
  cpu: string
  gpu: string
  vram: string
  ram: string
  target: string
  summary: string
  profileTag: string
  fgLabel: string
  launch: Partial<LaunchOptions>
  settings: Values
  nativeSettings?: Values
  match: (gpuUpper: string, ramGb: number) => boolean
}

const CLEAN_BASE_SETTINGS: Values = {
  frame_rate: '60',
  frame_generation: '2x',
  frame_generator: 'dlss',
  upscaler: 'dlss',
  upscaler_mode: 'balanced',
  upscaler_sharpening: '0.45',
  upscaler_sharpener: 'rcas',
  reflex: 'on',
  frame_warp: 'on',
  ray_reconstruction: 'off',
  neural_rendering: 'off',
  texture_detail: 'full',
  draw_scale: '75%',
  lod_scale: 'default',
  grass_lod: 'default',
  small_cull_threshold: '1',
  crowd_density: '50%',
  traffic_density: '50%',
  bvh_quality: 'low',
  rt_directional_shadows: 'low',
  rt_local_shadows: 'low',
  rt_lod_light_shadows: 'off',
  rt_dynamic_shadows: 'off',
  global_illumination_quality: 'high',
  directional_shadow_quality: 'high',
  local_shadow_quality: 'low',
  shadow_soft_shadows: 'medium',
  directional_screen_space_shadow_quality: '1',
  world_height_shadow_quality: 'default',
  shadow_alpha_shadow_quality: 'low',
  shadow_alpha_tinted_shadows: 'default',
  lighting_quality: 'high',
  reflection_quality: 'medium',
  mirror_quality: 'low',
  particle_quality: 'medium',
  subsurface_scatter_quality: 'medium',
  decal_quality: 'high',
  alpha_transmission: 'medium',
  deepsurface_quality: 'medium',
  fur_display_quality: 'low',
  tree_quality: 'medium',
  imposter_quality: 'medium',
  tessellation: 'low',
  tree_tessellation_enabled: 'off',
  volumetrics_quality: 'low',
  volumetrics_lighting_quality: 'low',
  volumetrics_raymarch_resolution_unclamped: 'off',
  water_quality: 'high',
  water_lighting_quality: 'high',
  water_simulation_quality: 'low',
  water_surface_wave_sim_quality: 'medium',
  water_tessellation_quality: 'low',
  water_reflection_ssr: 'on',
  water_reflection_res_x: '1024',
  water_reflection_res_y: '512',
  pom_quality: 'low',
  shadow_grass_shadows: 'low',
  shadow_long_shadows: 'off',
  shadow_particle_shadows: 'off',
  hair_gpu_memory_budget: 'low',
  hair_simulation_quality: 'low',
  texture_streaming_quality: 'medium',
  vehicle_hd_count: '1',
  vehicle_lod_bias: '0',
  decoration_resolution_shift: '0',
  damage_models_enabled: 'on',
  timecycle_quality: 'high',
  ssro_sample_count: '1',
  map_msaa: 'off',
  vrs_enabled: 'off',
  async_compute_enabled: 'on',
  motion_blur: 'off',
  depth_of_field: 'off',
  heat_haze: 'off',
}

const CLEAN_BASE_LAUNCH: Partial<LaunchOptions> = {
  console: 'series-s',
  dlssPreset: 'K',
  dlssInt8: 'off',
  subrenderWorkers: 0,
  asyncCompute: true,
  allowTearing: true,
  vsync: false,
  useMfgUnlocker: false,
  perfOverlay: true,
  prepareMode: 'balanced',
  lazyPipelines: false,
}

export const PC_BUILDS: PcBuildSpec[] = [
  {
    id: 'rtx3060ti-12400f-16g',
    tier: '1080p · 8 GB',
    title: 'RTX 3060 Ti + i5-12400F',
    cpu: 'Intel Core i5-12400F (6C/12T)',
    gpu: 'NVIDIA GeForce RTX 3060 Ti',
    vram: '8 GB GDDR6 (256-bit)',
    ram: '16 GB DDR4',
    target: 'Series S · DLSS INT8 FG 2× · 16GB RAM Guard',
    summary: 'Оптимизировано под 256-бит шину, 16 ГБ ОЗУ без свопа и аппаратный DLSS INT8 (dlssg_sm86) без MFG Unlocker.',
    profileTag: 'rtx3060ti',
    fgLabel: 'DLSS INT8 2×',
    launch: {
      ...CLEAN_BASE_LAUNCH,
      gpuOptimizerProfile: 'rtx3060ti',
      dlssInt8: 'auto-performance',
      streamBudget: 3200,
      cardBudget: 6600,
      keptMipsMb: 256,
      dstorageCacheGb: 2,
    },
    settings: { ...CLEAN_BASE_SETTINGS },
    nativeSettings: { upscaler_mode: 'balanced', draw_scale: '60%', crowd_density: '40%', traffic_density: '40%' },
    match: gpu => gpu.includes('3060 TI') || gpu.includes('3060TI'),
  },
  {
    id: 'rtx4060-5600-32g',
    tier: '1080p · 8 GB',
    title: 'RTX 4060 + Ryzen 5 5600 (32 GB)',
    cpu: 'AMD Ryzen 5 5600 (6C/12T)',
    gpu: 'NVIDIA GeForce RTX 4060',
    vram: '8 GB GDDR6 (128-bit)',
    ram: '32 GB DDR4',
    target: 'Series S · Нативный DLSS FG 2× · 8 GB DS Cache',
    summary: 'Увеличенный 8 ГБ кэш DirectStorage, 512 МБ Inflate RAM-кэш и нативный DLSS FG 2× под 128-бит шину Ada.',
    profileTag: 'rtx4060_5600',
    fgLabel: 'DLSS FG 2×',
    launch: {
      ...CLEAN_BASE_LAUNCH,
      gpuOptimizerProfile: 'rtx4060_5600',
      streamBudget: 2900,
      cardBudget: 6500,
      keptMipsMb: 256,
      dstorageCacheGb: 8,
    },
    settings: { ...CLEAN_BASE_SETTINGS },
    nativeSettings: { draw_scale: '60%', crowd_density: '40%', traffic_density: '40%' },
    match: (gpu, ram) => gpu.includes('4060') && !gpu.includes('TI') && ram >= 24,
  },
  {
    id: 'rtx4060-12400f-16g',
    tier: '1080p · 8 GB',
    title: 'RTX 4060 + i5-12400F (16 GB)',
    cpu: 'Intel Core i5-12400F (6C/12T)',
    gpu: 'NVIDIA GeForce RTX 4060',
    vram: '8 GB GDDR6 (128-bit)',
    ram: '16 GB DDR4',
    target: 'Series S · Нативный DLSS FG 2× · 16GB RAM Guard',
    summary: 'Экономные бюджеты VRAM (2800/6400 МБ) и защита 16 ГБ ОЗУ от свопа с плавным нативным DLSS FG 2×.',
    profileTag: 'rtx4060',
    fgLabel: 'DLSS FG 2×',
    launch: {
      ...CLEAN_BASE_LAUNCH,
      gpuOptimizerProfile: 'rtx4060',
      streamBudget: 2800,
      cardBudget: 6400,
      keptMipsMb: 192,
      dstorageCacheGb: 2,
    },
    settings: {
      ...CLEAN_BASE_SETTINGS,
      draw_scale: '60%',
      crowd_density: '40%',
      traffic_density: '40%',
      texture_streaming_quality: 'low',
    },
    nativeSettings: { upscaler_mode: 'performance', draw_scale: '50%', crowd_density: '25%', traffic_density: '25%' },
    match: (gpu, ram) => gpu.includes('4060') && !gpu.includes('TI') && ram < 24,
  },
  {
    id: 'rtx3060-12400f-16g',
    tier: '1080p · 12 GB',
    title: 'RTX 3060 12GB + i5-12400F',
    cpu: 'Intel Core i5-12400F / Ryzen 5 5600',
    gpu: 'NVIDIA GeForce RTX 3060',
    vram: '12 GB GDDR6',
    ram: '16 GB DDR4',
    target: 'Series X · DLSS INT8 FG 2× · 12 GB VRAM',
    summary: 'Большой запас 12 ГБ видеопамяти позволяет профиль Series X с расширенным стримингом и DLSS INT8 FG 2×.',
    profileTag: 'auto',
    fgLabel: 'DLSS INT8 2×',
    launch: {
      ...CLEAN_BASE_LAUNCH,
      console: 'series-x',
      gpuOptimizerProfile: 'auto',
      dlssInt8: 'auto-performance',
      streamBudget: 4200,
      cardBudget: 9600,
      keptMipsMb: 384,
      dstorageCacheGb: 2,
    },
    settings: {
      ...CLEAN_BASE_SETTINGS,
      upscaler_mode: 'balanced',
      draw_scale: '70%',
      texture_streaming_quality: 'high',
    },
    nativeSettings: { upscaler_mode: 'performance', draw_scale: '60%', crowd_density: '40%', traffic_density: '40%' },
    match: gpu => gpu.includes('3060') && !gpu.includes('TI'),
  },
  {
    id: 'rtx5060-7500f-32g',
    tier: '1080p · GDDR7',
    title: 'RTX 5060 + Ryzen 5 7500F',
    cpu: 'AMD Ryzen 5 7500F (6C/12T AM5)',
    gpu: 'NVIDIA GeForce RTX 5060',
    vram: '8 GB GDDR7',
    ram: '32 GB DDR5',
    target: 'Series S · DLSS Quality + FG 2× · GDDR7',
    summary: 'Высокая пропускная способность GDDR7: DLSS Quality, отражения High, 8 ГБ DS Cache и нативный DLSS FG 2×.',
    profileTag: 'rtx5060',
    fgLabel: 'DLSS FG 2×',
    launch: {
      ...CLEAN_BASE_LAUNCH,
      gpuOptimizerProfile: 'rtx5060',
      streamBudget: 3400,
      cardBudget: 6800,
      keptMipsMb: 320,
      dstorageCacheGb: 8,
    },
    settings: {
      ...CLEAN_BASE_SETTINGS,
      upscaler_mode: 'quality',
      reflection_quality: 'high',
      draw_scale: '80%',
      crowd_density: '50%',
      traffic_density: '50%',
    },
    nativeSettings: { upscaler_mode: 'balanced', draw_scale: '70%' },
    match: gpu => gpu.includes('5060'),
  },
  {
    id: 'rtx4060ti-7500f-32g',
    tier: '1080p / 1440p',
    title: 'RTX 4060 Ti + Ryzen 5 7500F',
    cpu: 'AMD Ryzen 5 7500F / i5-13400F',
    gpu: 'NVIDIA GeForce RTX 4060 Ti',
    vram: '8 / 16 GB GDDR6',
    ram: '32 GB DDR5',
    target: 'Series S · DLSS Quality + FG 2× · 32 GB RAM',
    summary: 'Чёткий DLSS Quality, дальность 80%, тени и отражения Medium/High и быстрый стриминг на 32 ГБ ОЗУ.',
    profileTag: 'rtx4060_5600',
    fgLabel: 'DLSS FG 2×',
    launch: {
      ...CLEAN_BASE_LAUNCH,
      gpuOptimizerProfile: 'rtx4060_5600',
      streamBudget: 3200,
      cardBudget: 6800,
      keptMipsMb: 256,
      dstorageCacheGb: 8,
    },
    settings: {
      ...CLEAN_BASE_SETTINGS,
      upscaler_mode: 'quality',
      draw_scale: '80%',
      crowd_density: '50%',
      traffic_density: '50%',
    },
    nativeSettings: { upscaler_mode: 'balanced', draw_scale: '70%' },
    match: gpu => gpu.includes('4060 TI') || gpu.includes('4060TI'),
  },
  {
    id: 'rtx4070s-7500f-32g',
    tier: '1440p · 12 GB',
    title: 'RTX 4070 / Super + Ryzen 5 7500F',
    cpu: 'AMD Ryzen 5 7500F / i5-13600KF',
    gpu: 'NVIDIA GeForce RTX 4070 / 4070 Super',
    vram: '12 GB GDDR6X',
    ram: '32 GB DDR5',
    target: 'Series X · DLSS Quality + FG 2× · Высокая графика',
    summary: 'Профиль Series X с высоким освещением, тенями, отражениями и водой, дальностью 80% и нативным DLSS FG 2×.',
    profileTag: 'auto',
    fgLabel: 'DLSS FG 2×',
    launch: {
      ...CLEAN_BASE_LAUNCH,
      console: 'series-x',
      gpuOptimizerProfile: 'auto',
      streamBudget: 4600,
      cardBudget: 10200,
      keptMipsMb: 512,
      dstorageCacheGb: 8,
    },
    settings: {
      ...CLEAN_BASE_SETTINGS,
      upscaler_mode: 'quality',
      draw_scale: '80%',
      crowd_density: '75%',
      traffic_density: '75%',
      bvh_quality: 'medium',
      directional_shadow_quality: 'high',
      reflection_quality: 'high',
      water_quality: 'high',
      texture_streaming_quality: 'high',
      vehicle_hd_count: '2',
    },
    nativeSettings: { upscaler_mode: 'balanced', draw_scale: '70%', crowd_density: '50%', traffic_density: '50%' },
    match: gpu => gpu.includes('4070'),
  },
  {
    id: 'rtx5070-7800x3d-32g',
    tier: '1440p · X3D',
    title: 'RTX 5070 / 4070 Ti S + Ryzen 7 7800X3D',
    cpu: 'AMD Ryzen 7 7800X3D (8C/16T 3D V-Cache)',
    gpu: 'NVIDIA GeForce RTX 5070 / 4070 Ti Super',
    vram: '12–16 GB GDDR7 / GDDR6X',
    ram: '32 GB DDR5',
    target: 'Series X · 16T Submit-Ahead + Async Close · DLSS Quality',
    summary: 'Раскрывает 16 потоков и 3D V-Cache: активируются async-close и submit-ahead, высокая дальность 90% и детализация.',
    profileTag: 'auto',
    fgLabel: 'DLSS FG 2×',
    launch: {
      ...CLEAN_BASE_LAUNCH,
      console: 'series-x',
      gpuOptimizerProfile: 'auto',
      streamBudget: 5200,
      cardBudget: 10800,
      keptMipsMb: 512,
      dstorageCacheGb: 8,
    },
    settings: {
      ...CLEAN_BASE_SETTINGS,
      upscaler_mode: 'quality',
      draw_scale: '90%',
      crowd_density: '75%',
      traffic_density: '75%',
      bvh_quality: 'high',
      directional_shadow_quality: 'high',
      local_shadow_quality: 'medium',
      shadow_soft_shadows: 'medium',
      reflection_quality: 'high',
      mirror_quality: 'medium',
      particle_quality: 'high',
      water_quality: 'high',
      volumetrics_quality: 'medium',
      texture_streaming_quality: 'high',
      vehicle_hd_count: '2',
    },
    nativeSettings: { draw_scale: '80%', crowd_density: '75%', traffic_density: '75%' },
    match: gpu => gpu.includes('5070'),
  },
  {
    id: 'rtx4080s-9800x3d-32g',
    tier: '4K / Ultra',
    title: 'RTX 4080S / 5080 / 4090 + 9800X3D',
    cpu: 'AMD Ryzen 7 9800X3D / Intel i7-14700K',
    gpu: 'NVIDIA GeForce RTX 4080 Super / 5080 / 4090',
    vram: '16–24 GB GDDR6X / GDDR7',
    ram: '32–64 GB DDR5',
    target: 'Series X Ultra · 100% дальность и плотность · DLSS Quality',
    summary: 'Максимальная дальность 100%, полная плотность города, High тени/GI/отражения/вода и нативный DLSS FG 2×.',
    profileTag: 'auto',
    fgLabel: 'DLSS FG 2×',
    launch: {
      ...CLEAN_BASE_LAUNCH,
      console: 'series-x',
      gpuOptimizerProfile: 'auto',
      streamBudget: 6400,
      cardBudget: 13800,
      keptMipsMb: 768,
      dstorageCacheGb: 8,
    },
    settings: {
      ...CLEAN_BASE_SETTINGS,
      upscaler_mode: 'quality',
      reflex: 'boost',
      draw_scale: '100%',
      crowd_density: '100%',
      traffic_density: '100%',
      bvh_quality: 'high',
      directional_shadow_quality: 'high',
      local_shadow_quality: 'high',
      shadow_soft_shadows: 'high',
      reflection_quality: 'high',
      mirror_quality: 'high',
      particle_quality: 'high',
      subsurface_scatter_quality: 'high',
      water_quality: 'high',
      water_lighting_quality: 'high',
      volumetrics_quality: 'medium',
      volumetrics_lighting_quality: 'medium',
      texture_streaming_quality: 'high',
      vehicle_hd_count: '2',
    },
    nativeSettings: { draw_scale: '90%' },
    match: gpu => gpu.includes('4080') || gpu.includes('5080') || gpu.includes('4090') || gpu.includes('5090'),
  },
  {
    id: 'rx6600-5600-16g',
    tier: 'AMD · 1080p',
    title: 'Radeon RX 6600 / 7600 + Ryzen 5 5600',
    cpu: 'AMD Ryzen 5 5600 (6C/12T)',
    gpu: 'AMD Radeon RX 6600 / RX 7600 / RX 6700 XT',
    vram: '8–12 GB GDDR6',
    ram: '16 GB DDR4',
    target: 'Series S · FSR Balanced + FSR FG 2× · 16GB RAM Guard',
    summary: 'Сборка полностью на AMD: апскейлер FSR Balanced, нативный FSR Frame Gen 2× и защита 16 ГБ ОЗУ от свопа.',
    profileTag: 'auto',
    fgLabel: 'FSR FG 2×',
    launch: {
      ...CLEAN_BASE_LAUNCH,
      gpuOptimizerProfile: 'auto',
      streamBudget: 2800,
      cardBudget: 6400,
      keptMipsMb: 192,
      dstorageCacheGb: 2,
    },
    settings: {
      ...CLEAN_BASE_SETTINGS,
      upscaler: 'fsr',
      upscaler_mode: 'balanced',
      frame_generator: 'fsr',
      frame_generation: '2x',
      reflex: 'default',
      draw_scale: '60%',
      crowd_density: '40%',
      traffic_density: '40%',
      global_illumination_quality: 'medium',
      lighting_quality: 'medium',
      texture_streaming_quality: 'low',
    },
    nativeSettings: { upscaler_mode: 'performance', draw_scale: '50%', crowd_density: '25%', traffic_density: '25%' },
    match: gpu => gpu.includes('RADEON') || gpu.includes('RX 6') || gpu.includes('RX 7') || gpu.includes('RX 9'),
  },
]

let lastAppliedBuildId: string | null = null

export function detectMatchingBuild(): PcBuildSpec | null {
  const gpu = state.hardware?.gpu?.toUpperCase() ?? ''
  if (!gpu) return null
  const ramGb = state.hardware?.ramBytes ? Math.round(state.hardware.ramBytes / 2 ** 30) : 16
  return PC_BUILDS.find(b => b.match(gpu, ramGb)) ?? null
}

export function applyPcBuild(id: string, nativeOnly = false): void {
  const build = PC_BUILDS.find(item => item.id === id)
  if (!build) return
  const settings: Values = nativeOnly
    ? { ...build.settings, ...build.nativeSettings, frame_generation: 'off' }
    : { ...build.settings }
  const launch: Partial<LaunchOptions> = nativeOnly
    ? { ...build.launch, dlssInt8: 'off', useMfgUnlocker: false }
    : { ...build.launch }
  const preset: GraphicsPreset = { launch, settings }
  clearTrimUndo()
  const modeLabel = nativeOnly ? t('No FG') : build.fgLabel
  applyWithUndo(preset, `${build.title} (${modeLabel})`, `build-${build.id}-${nativeOnly ? 'native' : 'fg'}`)
  lastAppliedBuildId = build.id
  setNotice(t('Applied build preset: {0}', `${build.title} · ${modeLabel}`))
  if (state.tab === 'Builds') views.renderPane()
}

function renderBuildsPage(): string {
  const locked = state.hardwarePending || !state.settingsLoaded || isBusyProcess()
  const detected = detectMatchingBuild()
  const hwGpu = state.hardware?.gpu || t('Not detected')
  const hwRam = state.hardware?.ramBytes ? `${Math.round(state.hardware.ramBytes / 2 ** 30)} GB RAM` : ''
  const hwCores = state.hardware?.logicalCores ? `${state.hardware.logicalCores}T` : ''
  const hwLine = [hwGpu, hwCores, hwRam].filter(Boolean).join(' · ')

  return `<section class="builds-page" aria-label="${tx('PC Builds')}">
    <div class="builds-hero">
      <div class="builds-hero-copy">
        <div class="builds-hero-title">${tx('Your PC')}: <strong>${esc(hwLine)}</strong></div>
        <div class="builds-hero-sub">${detected
          ? `${tx('Recommended build')}: <strong>${esc(detected.title)}</strong>`
          : tx('Pick the build closest to your hardware to apply tuned VRAM, CPU and graphics settings in one click.')}</div>
      </div>
      ${detected ? `<div class="builds-hero-actions">
        <button type="button" class="btn sm primary" data-action="apply-pc-build" data-build-id="${esc(detected.id)}" data-build-native="0"${locked ? ' disabled' : ''}>
          ${tx('Apply for my PC')} (${esc(detected.fgLabel)})
        </button>
      </div>` : ''}
    </div>
    <div class="builds-grid">
      ${PC_BUILDS.map((build, idx) => {
        const isMatch = detected?.id === build.id
        const isApplied = lastAppliedBuildId === build.id
        const budgetText = `${build.launch.streamBudget ?? '—'} / ${build.launch.cardBudget ?? '—'} MB`
        return `<article class="build-card${isMatch ? ' is-match' : ''}${isApplied ? ' is-applied' : ''}">
          <header class="build-card-head">
            <span class="build-num">#${idx + 1}</span>
            <h3 class="build-title">${esc(build.title)}</h3>
            <div class="build-badges">
              ${isMatch ? `<span class="build-badge match">★ ${tx('Your PC')}</span>` : ''}
              <span class="build-badge">${esc(build.tier)}</span>
            </div>
          </header>
          <dl class="build-specs">
            <div><dt>GPU</dt><dd>${esc(build.gpu)} · ${esc(build.vram)}</dd></div>
            <div><dt>CPU</dt><dd>${esc(build.cpu)}</dd></div>
            <div><dt>RAM</dt><dd>${esc(build.ram)} · VRAM ${esc(budgetText)}</dd></div>
          </dl>
          <p class="build-summary">${esc(build.summary)}</p>
          <footer class="build-foot">
            <span class="build-target">${esc(build.target)}</span>
            <div class="build-actions">
              <button type="button" class="btn sm" data-action="apply-pc-build" data-build-id="${esc(build.id)}" data-build-native="1" title="${tx('Apply build settings without Frame Generation')}"${locked ? ' disabled' : ''}>
                ${tx('No FG')}
              </button>
              <button type="button" class="btn sm primary" data-action="apply-pc-build" data-build-id="${esc(build.id)}" data-build-native="0" title="${tx('Apply optimal build preset with hardware Frame Generation')}"${locked ? ' disabled' : ''}>
                ${isApplied ? `${tx('Applied')} ✓` : tx('Apply')}
              </button>
            </div>
          </footer>
        </article>`
      }).join('')}
    </div>
  </section>`
}

export const buildsPage: Page = {
  render: renderBuildsPage,
  restoreFocus: true,
}
