import { icons } from '../controls'
import { setNotice } from '../feedback'
import { getLanguage, t } from '../i18n'
import { renderMods, type ModChange, type ModList } from '../mods'
import { saveConfig } from '../persistence'
import { el, isBusyProcess, tx } from '../render'
import { state } from '../state'
import { esc } from '../ui'
import { type Page, views } from '../views'
import { invoke } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'

interface CatalogMod {
  id: string
  name: string
  repo: string
  category: string
  description: string
  descriptionRu: string | null
  stars: number
  likes: number
  tag: string | null
  updatedAt: string | null
  url: string
}

interface CatalogResponse {
  updated: string | null
  total: number
  mods: CatalogMod[]
}

interface InstallModResult {
  repo: string
  modName: string
  tag: string
  assetName: string
  destination: string
  filesInstalled: string[]
}

let modsView: 'installed' | 'catalog' = 'installed'
let catalogData: CatalogResponse | null = null
let catalogLoading = false
let catalogError: string | null = null
let catalogSearch = ''
let catalogCategory = 'all'
let installingRepo: string | null = null
const installedRepos = new Set<string>()

const CATEGORIES: [string, string][] = [
  ['all', 'All'],
  ['menus', 'Menus & Trainers'],
  ['hooks', 'Loaders (VISE / Hook)'],
  ['fun', 'Gameplay'],
  ['graphics', 'Graphics'],
  ['fixes', 'Fixes'],
  ['other', 'Other mods'],
]

function modsLocked(): boolean {
  return state.modsBusy || !!installingRepo || isBusyProcess() || state.stopping || state.runtimeBusy || state.updateInstalling
}

async function refreshMods(): Promise<void> {
  const id = ++state.modsRequest
  const root = state.config.paths.larpExe
  const extra = state.config.paths.modsDir
  try {
    const next = await invoke<ModList>('list_mods', { config: state.config })
    if (id !== state.modsRequest || root !== state.config.paths.larpExe || extra !== state.config.paths.modsDir) return
    state.mods = next
    if (state.tab === 'Mods') views.renderPane()
  } catch (error) {
    if (id === state.modsRequest && state.tab === 'Mods') setNotice(error, true)
  }
}

async function fetchCatalog(force = false): Promise<void> {
  if (catalogLoading) return
  if (catalogData && !force) return
  catalogLoading = true
  catalogError = null
  if (state.tab === 'Mods' && modsView === 'catalog') views.renderPane()
  try {
    catalogData = await invoke<CatalogResponse>('fetch_mod_catalog')
  } catch (error) {
    catalogError = error instanceof Error ? error.message : String(error)
  } finally {
    catalogLoading = false
    if (state.tab === 'Mods' && modsView === 'catalog') views.renderPane()
  }
}

async function installCatalogMod(repo: string, modName: string): Promise<void> {
  if (modsLocked()) { views.renderPane(); return }
  installingRepo = repo
  state.modsBusy = true
  if (state.tab === 'Mods') views.renderPane()
  try {
    const result = await invoke<InstallModResult>('install_catalog_mod', {
      config: state.config,
      repo,
      modName,
    })
    installedRepos.add(repo.toLowerCase())
    setNotice(t('Installed {0} ({1}): {2} file(s)', result.modName, result.tag, result.filesInstalled.length))
  } catch (error) {
    setNotice(error, true)
  } finally {
    installingRepo = null
    state.modsBusy = false
    state.runtimeAuto?.settled()
    await refreshMods()
    if (state.tab === 'Mods') views.renderPane()
  }
}

async function changeMods(action: () => Promise<unknown>): Promise<void> {
  if (modsLocked()) { views.renderPane(); return }
  state.modsBusy = true
  ++state.modsRequest
  const focusId = document.activeElement?.id
  if (state.tab === 'Mods') views.renderPane()
  try {
    await action()
  } catch (error) {
    setNotice(error, true)
  } finally {
    state.modsBusy = false
    state.runtimeAuto?.settled()
    await refreshMods()
    if (state.tab === 'Mods' && focusId && document.activeElement === document.body) el(focusId)?.focus({ preventScroll: true })
  }
}

async function setMod(change: ModChange, enabled: boolean): Promise<void> {
  switch (change.kind) {
    case 'native': {
      const previous = state.config.launch.disableNativeMods
      state.config.launch.disableNativeMods = !enabled
      try { await saveConfig('Native mods') }
      catch (error) { state.config.launch.disableNativeMods = previous; throw error }
      break
    }
    case 'file':
      await invoke('toggle_mod', { config: state.config, path: change.path, enabled })
      break
    case 'vise':
      await invoke('toggle_vise', { config: state.config, enabled })
      break
    case 'plugin':
    case 'script':
      await invoke('toggle_vise_item', { config: state.config, kind: change.kind, name: change.name, enabled })
  }
}

async function chooseModFolder(clear: boolean): Promise<void> {
  const old = state.config.paths.modsDir
  const selected = clear ? '' : await open({ directory: true, multiple: false, defaultPath: old || undefined })
  if (typeof selected !== 'string') return
  state.config.paths.modsDir = selected ? await invoke<string>('check_mods_dir', { config: state.config, path: selected }) : ''
  try { await saveConfig('Extra mods folder') }
  catch (error) { state.config.paths.modsDir = old; throw error }
}

function categoryLabel(cat: string): string {
  const found = CATEGORIES.find(([id]) => id === cat)
  return found ? t(found[1]) : cat
}

function modDescription(mod: CatalogMod): string {
  if (getLanguage() === 'ru' && mod.descriptionRu?.trim()) return mod.descriptionRu
  return mod.description || t('Open-source GTA VI mod on GitHub.')
}

function filteredCatalogMods(): CatalogMod[] {
  const list = catalogData?.mods ?? []
  const q = catalogSearch.trim().toLowerCase()
  return list.filter(mod => {
    if (catalogCategory !== 'all' && mod.category !== catalogCategory) return false
    if (!q) return true
    return mod.name.toLowerCase().includes(q)
      || mod.repo.toLowerCase().includes(q)
      || mod.description.toLowerCase().includes(q)
      || (mod.descriptionRu?.toLowerCase().includes(q) ?? false)
  })
}

function renderCatalogCards(): string {
  if (catalogLoading && !catalogData) {
    return `<div class="mod-catalog-empty">${tx('Loading GTA VI mod catalog from PortWatch VI…')}</div>`
  }
  if (catalogError && !catalogData) {
    return `<div class="mod-catalog-empty is-err">
      <p>${tx('Could not load mod catalog')}: ${esc(catalogError)}</p>
      <button type="button" class="btn sm primary" data-action="mods-catalog-refresh">${icons.refresh}${tx('Retry')}</button>
    </div>`
  }
  const filtered = filteredCatalogMods()
  if (!filtered.length) {
    return `<div class="mod-catalog-empty">${tx('No mods match your filter.')}</div>`
  }
  const locked = modsLocked()
  const shown = catalogSearch.trim() ? filtered : filtered.slice(0, 80)
  return `<div class="mod-catalog-grid">
    ${shown.map(mod => {
      const isInstalling = installingRepo === mod.repo
      const isInstalled = installedRepos.has(mod.repo.toLowerCase())
        || (mod.repo.toLowerCase() === 'letilav0/vise' && !!state.mods?.vise)
      return `<article class="mod-cat-card${isInstalled ? ' is-installed' : ''}">
        <header class="mod-cat-head">
          <h3 class="mod-cat-title" title="${esc(mod.name)}">${esc(mod.name)}</h3>
          <div class="mod-cat-badges">
            <span class="mod-cat-pill stars">★ ${mod.stars}</span>
            ${mod.tag ? `<span class="mod-cat-pill tag">${esc(mod.tag)}</span>` : ''}
          </div>
        </header>
        <div class="mod-cat-meta">
          <span class="mod-cat-cat">${esc(categoryLabel(mod.category))}</span>
          <span class="mod-cat-repo">${esc(mod.repo)}</span>
        </div>
        <p class="mod-cat-desc">${esc(modDescription(mod))}</p>
        <footer class="mod-cat-foot">
          <button type="button" class="btn sm ghost" data-action="mods-catalog-open" data-url="${esc(mod.url)}">${tx('GitHub page')}</button>
          <button type="button" class="btn sm ${isInstalled ? '' : 'primary'}" data-action="mods-catalog-install"
            data-repo="${esc(mod.repo)}" data-name="${esc(mod.name)}"${locked ? ' disabled' : ''}>
            ${isInstalling ? tx('Installing…') : isInstalled ? `${tx('Reinstall')} ✓` : `${icons.download}${tx('Install')}`}
          </button>
        </footer>
      </article>`
    }).join('')}
  </div>${filtered.length > shown.length ? `<p class="mod-catalog-more">${esc(t('Showing top {0} of {1} mods. Use search to find more.', shown.length, filtered.length))}</p>` : ''}`
}

function renderCatalogView(): string {
  const locked = modsLocked()
  const hasVise = !!state.mods?.vise
  return `<div class="mod-catalog">
    ${!hasVise ? `<div class="mod-vise-banner">
      <div>
        <strong>${tx('VISE Mod Loader not installed')}</strong>
        <p>${tx('Most GTA VI .asi plugins and Luau scripts require VISE. Install it in one click before adding script mods.')}</p>
      </div>
      <button type="button" class="btn sm primary" data-action="mods-catalog-install" data-repo="letilav0/VISE" data-name="VISE"${locked ? ' disabled' : ''}>
        ${installingRepo === 'letilav0/VISE' ? tx('Installing…') : `${icons.download}${tx('Install VISE')}`}
      </button>
    </div>` : ''}
    <div class="mod-catalog-bar">
      <div class="mod-catalog-search">
        ${icons.search}
        <input type="search" id="mods-catalog-search" value="${esc(catalogSearch)}" placeholder="${tx('Search GTA VI mods (Kerosene, Menyoo, Radio, Cars…)')}" autocomplete="off">
      </div>
      <button type="button" class="btn sm" data-action="mods-catalog-refresh"${catalogLoading ? ' disabled' : ''}>
        ${icons.refresh}${tx('Refresh')}
      </button>
    </div>
    <div class="mod-catalog-cats" role="group" aria-label="${tx('Mod categories')}">
      ${CATEGORIES.map(([id, label]) => `<button type="button" class="mod-cat-chip${catalogCategory === id ? ' active' : ''}" data-action="mods-catalog-cat" data-cat="${id}">${tx(label)}</button>`).join('')}
    </div>
    <div id="mods-catalog-list">${renderCatalogCards()}</div>
  </div>`
}

function renderModsPage(): string {
  const installedCount = (state.mods?.mods.length ?? 0)
    + (state.mods?.vise ? state.mods.vise.plugins.length + state.mods.vise.scripts.length : 0)
  const catalogBadge = catalogData ? ` (${catalogData.total})` : ''
  const switcher = `<div class="mods-view-bar" role="tablist" aria-label="${tx('Mods view')}">
    <button type="button" role="tab" class="mods-view-tab${modsView === 'installed' ? ' active' : ''}" aria-selected="${modsView === 'installed'}" data-action="mods-view" data-view="installed">
      ${tx('Installed')} (${installedCount})
    </button>
    <button type="button" role="tab" class="mods-view-tab${modsView === 'catalog' ? ' active' : ''}" aria-selected="${modsView === 'catalog'}" data-action="mods-view" data-view="catalog">
      ${icons.download}${tx('Mod Catalog (PortWatch)')}${esc(catalogBadge)}
    </button>
    <span class="mods-view-source">${tx('Source: PortWatch VI + GitHub Releases')}</span>
  </div>`

  if (modsView === 'catalog') {
    return `<div class="mods-page">${switcher}${renderCatalogView()}</div>`
  }
  return `<div class="mods-page">${switcher}${renderMods(state.mods, state.config.paths.modsDir, state.config.launch.disableNativeMods, modsLocked())}</div>`
}

function wireModKeys(): void {
  if (modsView === 'catalog' && !catalogData && !catalogLoading && !catalogError) {
    void fetchCatalog(false)
  }
  const search = el<HTMLInputElement>('mods-catalog-search')
  if (search) {
    search.oninput = () => {
      catalogSearch = search.value
      const host = el('mods-catalog-list')
      if (host) host.innerHTML = renderCatalogCards()
    }
  }
  for (const row of document.querySelectorAll<HTMLElement>('.mods-page .mod-row')) {
    row.onkeydown = event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Enter') {
        event.preventDefault()
        row.querySelector('input')?.click()
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        const controls = [...document.querySelectorAll<HTMLInputElement>('.mods-page [data-mod]:enabled')]
        const index = controls.indexOf(event.target as HTMLInputElement)
        controls[(index + (event.key === 'ArrowUp' ? -1 : 1) + controls.length) % controls.length]?.focus()
      }
    }
  }
}

const modsPage: Page = {
  render: renderModsPage, restoreFocus: true, mounted: wireModKeys,
}

async function runModAction(name: string, triggerBtn?: HTMLButtonElement): Promise<void> {
  switch (name) {
    case 'mods-view': {
      const next = triggerBtn?.dataset.view === 'catalog' ? 'catalog' : 'installed'
      modsView = next
      views.renderPane()
      if (next === 'catalog' && !catalogData && !catalogLoading) {
        void fetchCatalog(false)
      }
      break
    }
    case 'mods-catalog-refresh':
      await fetchCatalog(true)
      break
    case 'mods-catalog-cat':
      catalogCategory = triggerBtn?.dataset.cat ?? 'all'
      views.renderPane()
      break
    case 'mods-catalog-install': {
      const repo = triggerBtn?.dataset.repo
      const modName = triggerBtn?.dataset.name ?? repo ?? 'Mod'
      if (repo) await installCatalogMod(repo, modName)
      break
    }
    case 'mods-catalog-open': {
      const url = triggerBtn?.dataset.url
      if (url) await invoke('open_link', { url })
      break
    }
    case 'mods-refresh':
      await refreshMods()
      break
    case 'mods-open':
      await invoke('open_mods_folder', { config: state.config, kind: triggerBtn?.dataset.folder })
      break
    case 'mods-clear':
    case 'mods-browse':
      await changeMods(() => chooseModFolder(name === 'mods-clear'))
      break
  }
}

export { changeMods, modsPage, refreshMods, runModAction, setMod }
