import { t } from './i18n'
import { flushSettingWrites, forkDefaultProfile, saveConfig } from './persistence'
import { dlssFgStackState, isNvidiaGpu, settingValue } from './render'
import { state } from './state'
import type { LaunchOptions, Values } from './types'
import { views } from './views'

export type GraphicsPreset = {
  launch: Partial<LaunchOptions>
  settings: Values
}

const profiles = [
  { id: 'max-fps', label: 'Max FPS', mode: 'performance', draw: '50%', density: '40%',
    hint: 'Highest FPS for 8 GB GPUs. Softer image.' },
  { id: 'performance', label: 'Performance', mode: 'balanced', draw: '70%', density: '50%',
    hint: 'Smooth FPS with clean visuals.' },
  { id: 'balanced', label: 'Balanced', mode: 'quality', draw: '80%', density: '75%',
    hint: 'Best mix of sharpness and FPS.' },
  { id: 'quality', label: 'Quality', mode: 'quality', draw: '100%', density: '100%',
    hint: 'Full draw distance, crowds, and sharp upscaling.' },
]

// Adapted from recompdev/tequila v0.3.0 (49973e7, GPL-3.0) and LMB v0.6.3.
// Only the console selector owns these detail overrides.
const proDetail: Values = {
  bvh_quality: 'ultra',
  rt_directional_shadows: 'low',
  rt_lod_light_shadows: 'on',
  rt_dynamic_shadows: 'on',
  global_illumination_quality: 'high',
  reflection_quality: 'high',
  mirror_quality: 'high',
  directional_shadow_quality: 'high',
  local_shadow_quality: 'high',
  shadow_soft_shadows: 'high',
  directional_screen_space_shadow_quality: '2',
  lighting_quality: 'high',
  particle_quality: 'high',
  subsurface_scatter_quality: 'high',
  tessellation: 'high',
  texture_quality: 'high',
  volumetrics_quality: 'medium',
  water_quality: 'high',
  async_compute_enabled: 'on',
  damage_models_enabled: 'on',
  decal_quality: 'high',
  decoration_resolution_shift: '0',
  deepsurface_quality: 'high',
  fur_display_quality: 'high',
  hair_gpu_memory_budget: 'high',
  hair_simulation_quality: 'high',
  texture_streaming_quality: 'medium',
  ped_max_texture_quality: 'high',
  ped_prop_max_texture_quality: 'high',
  pom_quality: 'high',
  shadow_alpha_shadow_quality: 'high',
  shadow_alpha_tinted_shadows: 'on',
  shadow_grass_shadows: 'high',
  shadow_long_shadows: 'on',
  shadow_particle_shadows: 'on',
  tree_tessellation_enabled: 'off',
  vehicle_max_texture_quality: 'ultra',
  vehicle_hd_count: '2',
  volumetrics_lighting_quality: 'medium',
  volumetrics_raymarch_resolution_unclamped: 'on',
  water_lighting_quality: 'high',
  water_simulation_quality: 'high',
  water_surface_wave_sim_quality: 'high',
  weapon_max_texture_quality: 'medium',
  map_msaa: 'on',
  vrs_enabled: 'on',
  timecycle_quality: 'medium',
}

export function activeConsoleProfile() {
  if (state.config.launch.console !== 'series-x') return 'series-s'
  // Pro is stored as Series X plus overrides, with no separate profile ID.
  // A majority distinguishes a customized Pro from isolated Series X tweaks.
  const entries = Object.entries(proDetail)
  const matches = entries.filter(([key, value]) => settingValue(key) === value)
  return matches.length > entries.length / 2 ? 'ps5-pro' : 'series-x'
}

export function consoleProfileEdit(id: string): GraphicsPreset {
  const pro = id === 'ps5-pro'
  if (!pro && activeConsoleProfile() !== 'ps5-pro') {
    return { launch: { console: id }, settings: {} }
  }
  const nvidia = isNvidiaGpu()
  const dlss = nvidia && ['default', 'dlss'].includes(settingValue('upscaler'))
  const settings: Values = {
    ...proDetail,
    ray_reconstruction: nvidia ? 'on' : 'default',
    reflex: nvidia ? 'boost' : 'default',
  }
  if (!pro) {
    for (const [key, value] of Object.entries(settings)) {
      if (settingValue(key) !== value) delete settings[key]
      else settings[key] = key === 'reflex' && dlss ? 'on' : 'default'
    }
  }
  return { launch: { console: pro ? 'series-x' : id }, settings }
}

export function presetOverrides() {
  const pins = state.config.linux?.pins
  return (['upscaler', 'upscaler_mode', 'frame_generation'] as const).filter(key => pins?.[key])
}

export function smartFrameGeneration(enabled = true): GraphicsPreset {
  // Keep the unlocker choice: RTX 20/30 load it at launch to switch DLSS on in F10.
  if (!enabled) return { launch: {}, settings: { frame_generation: 'default' } }
  const multiplier = state.config.linux?.pins.frame_generation ?? '2x'
  const { provider, streamlineReady, mfgReady } = dlssFgStackState(multiplier, 'dlss')
  // Never trade away the player's neural rendering preference in an automatic preset.
  const unlock = provider === 'unlocker' && streamlineReady && mfgReady && settingValue('neural_rendering') !== 'on'
  const dlss = streamlineReady && (provider === 'native' || provider === 'int8' || unlock)
  return {
    launch: { useMfgUnlocker: unlock },
    settings: { frame_generator: dlss ? 'dlss' : 'fsr', frame_generation: '2x' },
  }
}

export function graphicsPresets() {
  const nvidia = isNvidiaGpu()
  const fg = smartFrameGeneration()
  const pins = presetOverrides()
  return profiles.map(profile => {
    const settings: Values = {
      ...fg.settings,
      upscaler: nvidia ? 'dlss' : 'fsr', upscaler_mode: profile.mode,
      texture_detail: profile.id === 'max-fps' ? '1 level down' : 'full',
      draw_scale: profile.draw, lod_scale: 'default',
      crowd_density: profile.density, traffic_density: profile.density,
    }
    for (const key of pins) delete settings[key]
    return { ...profile, launch: fg.launch, settings }
  })
}

// Frame generation is independently adjustable and runtime availability can change.
export function matchesPreset({ settings }: GraphicsPreset): boolean {
  return !state.hardwarePending &&
    Object.entries(settings).every(([key, value]) =>
      key === 'frame_generation' || key === 'frame_generator' || settingValue(key) === value)
}

export function needsMoreVram(id: string): boolean {
  const bytes = state.hardware?.vramBytes
  return id === 'ps5-pro' && bytes != null && bytes > 0 && bytes < 11.5 * 2 ** 30
}

export function applyPreset({ launch, settings }: GraphicsPreset, label?: string): void {
  if (Object.keys(launch).length) {
    Object.assign(state.config.launch, launch)
    void saveConfig(Object.keys(settings).length ? undefined : label).catch(() => undefined) // saveConfig reports the error.
  }
  void applyPresetSettings(settings, label)
}

export function applyPresetSettings(settings: Values, label?: string): Promise<void> {
  if (!Object.keys(settings).length) return Promise.resolve()
  for (const [key, value] of Object.entries(settings)) {
    state.pendingSettingWrites[key] = value
    if (value === 'default') delete state.values[key]
    else state.values[key] = value
  }
  return flushSettingWrites(label)
}

let historyEntry: { profile: string; dataDir: string; id?: string; undo?: GraphicsPreset } | undefined

export function clearPresetHistory(): void {
  historyEntry = undefined
}

export function presetHistory(currentId?: string) {
  if (currentId && state.settingsLoaded) {
    const { activeProfile: profile, paths: { dataDir } } = state.config
    if (historyEntry?.profile !== profile || historyEntry?.dataDir !== dataDir) {
      historyEntry = { profile, dataDir, id: currentId }
    } else historyEntry.id = currentId
  }
  if (historyEntry?.profile === state.config.activeProfile && historyEntry?.dataDir === state.config.paths.dataDir) {
    return historyEntry
  }
}

// Capture only keys owned by that action, including missing INI overrides.
export function presetUndo(edit: GraphicsPreset): GraphicsPreset {
  const launch = state.config.launch
  return {
    launch: Object.fromEntries(Object.keys(edit.launch).map(key => [key, launch[key as keyof LaunchOptions]])),
    settings: Object.fromEntries(Object.keys(edit.settings).map(key => [key, settingValue(key, 'saved')])),
  }
}

export function applyWithUndo(edit: GraphicsPreset, label: string, tier?: string): void {
  if (state.hardwarePending || !state.settingsLoaded || state.editingProfile) return
  const undo = presetUndo(edit)
  const id = tier ?? presetHistory()?.id ?? graphicsPresets().find(matchesPreset)?.id
  if (state.config.activeProfile === 'Default') forkDefaultProfile()
  historyEntry = { profile: state.config.activeProfile, dataDir: state.config.paths.dataDir, id, undo }
  applyPreset(edit, label)
  views.refreshSettingsViewPreservingFocus()
}

export function applyConsoleProfile(id: string): void {
  if (!['series-s', 'series-x', 'ps5-pro'].includes(id)) return
  applyWithUndo(consoleProfileEdit(id), t('Console profile'))
}

export function applyGraphicsPreset(id: string): void {
  const preset = graphicsPresets().find(item => item.id === id)
  if (preset) applyWithUndo(preset, t(preset.label), id)
}

export function undoGraphicsPreset(): void {
  const entry = presetHistory()
  if (!entry?.undo || state.editingProfile) return
  for (const key of presetOverrides()) delete entry.undo.settings[key]
  applyPreset(entry.undo, t('Undo'))
  entry.undo = undefined
  views.refreshSettingsViewPreservingFocus()
}

export function experimentalOverrides(): string[] {
  // A Pro profile can have extra overrides. Keep its curated detail intact.
  const pro = activeConsoleProfile() === 'ps5-pro'
  return [...state.definitions.values()]
    .filter(({ advanced, key }) => advanced && settingValue(key) !== 'default' && !(pro && settingValue(key) === proDetail[key]))
    .map(def => def.key)
}

export function resetExperimental(): void {
  const settings = Object.fromEntries(experimentalOverrides().map(key => [key, 'default']))
  applyPreset({ launch: {}, settings }, t('Reset'))
  views.refreshSettingsViewPreservingFocus()
}

export type HeliumGpuId = 'rtx3060ti' | 'rtx4060' | 'rtx4060_5600' | 'rtx5060'
export type HeliumTier = 'quality50' | 'maxfps' | 'smooth2x'

export interface HeliumGpuInfo {
  id: HeliumGpuId
  label: string
  arch: string
  bus: string
  upscalerMode: string
  streamMb: number
  cardMb: number
  keptMipsMb: number
  note: string
}

export const HELIUM_GPUS: HeliumGpuInfo[] = [
  {
    id: 'rtx3060ti',
    label: 'RTX 3060 Ti',
    arch: 'Ampere · 8 GB',
    bus: '256-bit GDDR6',
    upscalerMode: 'Balanced',
    streamMb: 3200,
    cardMb: 6600,
    keptMipsMb: 256,
    note: 'CPU & VRAM Tuned · 8 GB',
  },
  {
    id: 'rtx4060',
    label: 'RTX 4060',
    arch: 'Ada · 8 GB',
    bus: '128-bit · PCIe x8',
    upscalerMode: 'Balanced',
    streamMb: 2800,
    cardMb: 6400,
    keptMipsMb: 192,
    note: 'Bandwidth-Tuned · 8 GB',
  },
  {
    id: 'rtx4060_5600',
    label: 'RTX 4060 (R5 5600 · 32GB)',
    arch: 'Ada 8 GB · Zen 3 6C · 32 GB',
    bus: '128-bit · PCIe x8 · 8 GB DS Cache',
    upscalerMode: 'Balanced',
    streamMb: 2900,
    cardMb: 6500,
    keptMipsMb: 256,
    note: 'R5 5600 + 32 GB RAM · 8 GB DS Cache',
  },
  {
    id: 'rtx5060',
    label: 'RTX 5060',
    arch: 'Blackwell · 8 GB',
    bus: 'GDDR7 High-BW',
    upscalerMode: 'Quality',
    streamMb: 3400,
    cardMb: 6800,
    keptMipsMb: 320,
    note: 'GDDR7 High-BW · 8 GB',
  },
]

export function detectHeliumGpu(gpuName?: string | null, ramBytes?: number | null): HeliumGpuId | null {
  if (!gpuName) return null
  const upper = gpuName.toUpperCase()
  if (upper.includes('5060')) return 'rtx5060'
  if (upper.includes('4060')) {
    return ramBytes != null && ramBytes >= 24 * 2 ** 30 ? 'rtx4060_5600' : 'rtx4060'
  }
  if (upper.includes('3060 TI') || upper.includes('3060TI')) return 'rtx3060ti'
  return null
}

export function heliumNative50Preset(
  gpu: HeliumGpuId,
  logicalCores?: number,
  tier: HeliumTier = 'quality50',
  ramBytes?: number | null,
): GraphicsPreset {
  const workers = 0
  const dstorageCacheGb = gpu === 'rtx4060_5600' || (ramBytes != null && ramBytes >= 24 * 2 ** 30) ? 8 : 2
  const qualitySettings: Values = {
    frame_rate: '60',
    frame_generation: 'off',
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
    draw_scale: '65%',
    lod_scale: 'default',
    grass_lod: 'default',
    small_cull_threshold: '1',
    crowd_density: '40%',
    traffic_density: '40%',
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

  const maxFpsOverrides: Values = {
    upscaler_mode: 'performance',
    draw_scale: '50%',
    crowd_density: '25%',
    traffic_density: '25%',
    global_illumination_quality: 'medium',
    lighting_quality: 'medium',
    directional_shadow_quality: 'low',
    local_shadow_quality: 'low',
    reflection_quality: 'low',
    particle_quality: 'low',
    water_quality: 'low',
    subsurface_scatter_quality: 'low',
    decal_quality: 'medium',
    alpha_transmission: 'low',
    deepsurface_quality: 'low',
    tree_quality: 'low',
    imposter_quality: 'low',
    texture_streaming_quality: 'low',
    vehicle_hd_count: '0',
    ssro_sample_count: '1',
  }

  const smooth2xOverrides: Values = {
    frame_generator: 'dlss',
    frame_generation: '2x',
    reflex: 'on',
    frame_warp: 'on',
    draw_scale: '75%',
    crowd_density: '50%',
    traffic_density: '50%',
    global_illumination_quality: 'high',
    lighting_quality: 'high',
    directional_shadow_quality: 'high',
    shadow_soft_shadows: 'medium',
    reflection_quality: 'medium',
    water_quality: 'high',
    water_lighting_quality: 'high',
    water_reflection_res_x: '1024',
    water_reflection_res_y: '512',
    timecycle_quality: 'high',
    vehicle_hd_count: '1',
  }

  const baseSettings: Values = tier === 'maxfps'
    ? { ...qualitySettings, ...maxFpsOverrides }
    : tier === 'smooth2x'
      ? { ...qualitySettings, ...smooth2xOverrides }
      : qualitySettings

  // RTX 3060 Ti (Ampere SM86) uses hardware DLSS INT8 (dlssg_sm86.dll) for clean
  // 2x DLSS Frame Generation without MFG Unlocker; RTX 4060/5060 use native DLSS-G 2x.
  const dlssInt8 = tier === 'smooth2x' && gpu === 'rtx3060ti' ? 'auto-performance' : 'off'

  const baseLaunch: Partial<LaunchOptions> = {
    console: 'series-s',
    gpuOptimizerProfile: gpu,
    dlssPreset: 'K',
    dlssInt8,
    subrenderWorkers: workers,
    streamBudget: 3200,
    cardBudget: 6600,
    keptMipsMb: 256,
    dstorageCacheGb,
    asyncCompute: true,
    allowTearing: true,
    vsync: false,
    useMfgUnlocker: false,
    perfOverlay: true,
    prepareMode: 'balanced',
    lazyPipelines: false,
  }

  if (gpu === 'rtx4060_5600') {
    return {
      launch: {
        ...baseLaunch,
        subrenderWorkers: 0,
        streamBudget: 2900,
        cardBudget: 6500,
        keptMipsMb: 256,
        dstorageCacheGb: 8,
      },
      settings: {
        ...baseSettings,
        texture_streaming_quality: tier === 'maxfps' ? 'low' : 'medium',
      },
    }
  }

  if (gpu === 'rtx4060') {
    return {
      launch: { ...baseLaunch, streamBudget: 2800, cardBudget: 6400, keptMipsMb: 192 },
      settings: {
        ...baseSettings,
        texture_streaming_quality: 'low',
      },
    }
  }

  if (gpu === 'rtx5060') {
    return {
      launch: { ...baseLaunch, streamBudget: 3400, cardBudget: 6800, keptMipsMb: 320 },
      settings: {
        ...baseSettings,
        upscaler_mode: tier === 'maxfps' ? 'balanced' : 'quality',
        reflection_quality: tier === 'maxfps' ? 'low' : 'high',
      },
    }
  }

  return { launch: baseLaunch, settings: baseSettings }
}

export function applyHeliumGpuPreset(gpu: HeliumGpuId, tier: HeliumTier = 'quality50'): void {
  const info = HELIUM_GPUS.find(item => item.id === gpu)
  if (!info) return
  const preset = heliumNative50Preset(gpu, state.hardware?.logicalCores, tier, state.hardware?.ramBytes)
  const suffix = tier === 'maxfps' ? 'Max Native FPS' : tier === 'smooth2x' ? 'Smooth 2x (DLSS FG)' : 'Balanced Native'
  applyWithUndo(preset, `Helium ${suffix} · ${info.label}`, `helium-${gpu}-${tier}`)
}
