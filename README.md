# Helium Launcher

<p>
  <a href="https://github.com/Zehmonk/helium-launcher/releases/latest"><img src="https://img.shields.io/github/v/release/Zehmonk/helium-launcher?style=flat-square&color=38bdf8&label=Release" alt="Latest Release"></a>
  <a href="https://github.com/Zehmonk/helium-launcher/releases"><img src="https://img.shields.io/github/downloads/Zehmonk/helium-launcher/total?style=flat-square&color=06b6d4&label=Downloads" alt="Downloads"></a>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-2563eb?style=flat-square" alt="Windows x64">
  <img src="https://img.shields.io/badge/Core-x86--64--v3%20%2B%20Fat%20LTO-6366f1?style=flat-square" alt="x86-64-v3 Fat LTO">
  <img src="https://img.shields.io/badge/Auto--Update-SHA--256%20Verified-10b981?style=flat-square" alt="SHA-256 Verified Updater">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-94a3b8?style=flat-square" alt="GPL-3.0"></a>
</p>

**Helium Launcher v2.1.0 — HyperMemory & Universal Hardware Engine** — оптимизированный лаунчер (`helium-launcher.exe`) и ядро (`helium.exe`) для Windows x64 с интерфейсом **Obsidian Cyan Glass**, встроенным FPS-бенчмарком, игровым оверлеем **HELIUM (F9 / F10)**, русским каталогом модов на 259+ модов и автообновлением с GitHub.

Версия **v2.1.0** универсально адаптируется под **любой ПК** (NVIDIA RTX 20/30/40/50, AMD Radeon RX 6000/7000/9000, Intel Arc; 6–24+ ГБ VRAM; 4–16+ ядер CPU; 12–64+ ГБ ОЗУ) и радикально снижает потребление **ОЗУ (на ~1.8–3.0 ГБ)** и **видеопамяти VRAM (на ~500–1 100 МБ)** без ухудшения качества картинки.

---

## Что нового в Helium v2.1.0 (HyperMemory Engine)

| Подсистема | Изменение в v2.1.0 | Зачем это нужно |
| :--- | :--- | :--- |
| **Снижение ОЗУ на ~1.8–3.0 ГБ** | `LARP_PRELOAD_NO_DEPTH=drawn`, `LARP_LAZY_PIPELINES=1`, `LARP_CUT_PSO_PRELOAD=1`, учёт реальной физической ОЗУ в `pager.rs` и `blobs.rs`, сокращённые `upload_spare_cap` (`1–3`), `staging.rs` (`1` арена) и `UPLOAD_IDLE_MS=4000` | Убирает 15 000+ неиспользуемых PSO из ОЗУ, сбрасывает тёплые буферы до попадания в своп и уменьшает фризы на 16–32 ГБ ПК |
| **Снижение VRAM на ~500–1 100 МБ** | Адаптивные блоки D3D12MA (`LARP_TEX_BLOCK_MB=12/16/24/32`), `LARP_COPY_SLAB_BUDGET=1`, `LARP_CARD_HEAP_MB=32`, сниженный `keptMipsMb` (`32–128 МБ`), проактивный возврат пустых VRAM-куч в `heaps.rs` и универсальный профиль `Tight8Gb` для NVIDIA/AMD/Intel ≤8 ГБ | Освобождает сотни мегабайт простаивающей и фрагментированной видеопамяти при сохранении `Full`-текстур |
| **Сброс памяти лаунчера в игре** | Через 3 с после запуска `helium.exe` лаунчер автоматически очищает working set свой и дочерних процессов WebView2 (`SetProcessWorkingSetSize`) | Освобождает ещё ~180–300 МБ ОЗУ в пользу игры на каждом ПК |
| **Универсальное масштабирование CPU** | Автоподбор потоков под любой CPU (`4C/8T`: `thin=2`, `6C/12T`: `thin=4` + `sendprep=0`, `8C/16T`: `thin=6`, `12C+`: `thin=8` + `defer_close=1`) + `LARP_SUBMIT_AHEAD=1`, `LARP_RECORD_PRIORITY=1`, `LARP_MMCSS_RELAY=1`, `LARP_OPT_FEED_UNLOCKED=0` | Убирает голодание ядер на 4–6-ядерниках и выносит подготовку кадров с рендер-потока |
| **Умные пресеты без ловушек** | Стандартные пресеты (`Max FPS`, `Performance`, `Balanced`, `Quality`) и все 10 сборок ПК сохраняют CPU-оптимизацию (`bvh_quality=low`), подбирают бюджеты VRAM под карту пользователя и больше не включают `MFGUnlocker` на RTX 20/30 | Красивая картинка (`Full` текстуры, `GI/Lighting/Shadows/Water High`) и стабильный FG 2× (`DLSS INT8` / нативный `DLSS-G` / `FSR 3.1`) в 1 клик |
| **Скрипт оптимизации ПК** | Универсальный [`scripts/optimize-pc-nvme.ps1`](./scripts/optimize-pc-nvme.ps1) | Переносит файл подкачки на быстрый NVMe SSD, добавляет исключения Defender и выставляет приоритет High-Performance GPU |
| **Сборка ядра `helium.exe v2.1.0`** | `target-cpu=x86-64-v3` (`+avx2,+fma,+bmi2,+lzcnt,+popcnt,+movbe`) + `Fat LTO` + `codegen-units=1` | Максимальная скорость выполнения и чистый брендинг **HELIUM** |

---

## Встроенный каталог модов GTA VI (полный русский перевод)

Во вкладке **Моды → Каталог модов** доступны **259 модов GTA VI** (Kerosene, Menyoo DX12, VISE, ModMee Character Editor, Custom Radio Station, Real Car Logos, NoFilter, ExtendedShops и др.):
- **100% перевод интерфейса и всех 259 описаний на русский** + поиск на русском и английском.
- **Мгновенная загрузка (~0,6 с)** через зеркало `mods-catalog.json` в этом репозитории (с резервным откатом на `portwatch-vi.xyz` и `4lwayz/portwatch-vi`).
- **Установка в 1 клик:** включая полную распаковку `VISE-Runner-Bundle` (`plugins/`, `profiles/`, `scripts/`, `mods/`).

---

## Вкладка «Сборки» (10 популярных сборок ПК в 1 клик)

Автоопределение железа (`★ Ваш ПК`) и две кнопки (**`Применить`** с FG 2× и **`Без FG`**):
1. `RTX 3060 Ti 8 GB + Core i5-12400F · 16 GB RAM`
2. `RTX 4060 8 GB + Ryzen 5 5600 · 32 GB RAM`
3. `RTX 4060 8 GB + Core i5-12400F · 16 GB RAM`
4. `RTX 3060 12 GB + Core i5-12400F · 16 GB RAM`
5. `RTX 5060 8 GB GDDR7 + Ryzen 5 7500F · 32 GB RAM`
6. `RTX 4060 Ti + Ryzen 5 7500F · 32 GB RAM`
7. `RTX 4070 / Super 12 GB + Ryzen 5 7500F · 32 GB RAM`
8. `RTX 5070 / 4070 Ti Super + Ryzen 7 7800X3D · 32 GB RAM`
9. `RTX 4080 Super / 5080 / 4090 + Ryzen 7 9800X3D · 32–64 GB RAM`
10. `Radeon RX 6600 / 7600 / 6700 XT + Ryzen 5 5600 · 16 GB RAM`

---

## Установка и быстрый старт (Windows 10 / 11 x64)

1. Скачай **`Helium-Launcher-win64.zip`** в [Releases](https://github.com/Zehmonk/helium-launcher/releases/latest) и распакуй целиком в отдельную папку.
   > Рядом с `helium.exe` и `helium-launcher.exe` должны оставаться `shader-replace`, `D3D12`, `scripts` и `SDL3.dll`.
2. Запусти **`helium-launcher.exe`**, укажи папку с игрой и кэш шейдеров на SSD.
3. Во вкладке **Система → Компоненты** установи `DLSS`, `Streamline`, **`DLSS INT8`** (для RTX 20/30) и при желании **`DLSS LateWarp`** (для Reflex 2 Frame Warp).
4. Нажми **`Плавный 2×`** (или **`Баланс`** без генерации) и запускай игру.
5. *(Рекомендуется для 16 ГБ ОЗУ)* Запусти `scripts\optimize-pc-nvme.ps1` от имени администратора, чтобы перенести файл подкачки на NVMe и исключить папку игры из сканирования Defender.

---

## English TL;DR

**Helium Launcher v2.1.0 (HyperMemory & Universal Hardware Engine)** is an optimized Windows x64 launcher (`helium-launcher.exe`) and `x86-64-v3` + Fat LTO runtime (`helium.exe`) for GTA VI Recomp (`1.0.2.1`):
- **~1.8–3.0 GB less RAM/commit:** `LARP_PRELOAD_NO_DEPTH=drawn`, `LARP_LAZY_PIPELINES=1`, `LARP_CUT_PSO_PRELOAD=1`, real physical RAM headroom checks in `pager.rs` & `blobs.rs`, tighter upload-arena trimming, and automatic working-set trim of the launcher/WebView2 processes during gameplay.
- **~500–1,100 MB less VRAM:** adaptive D3D12MA texture/card heap sizes, `LARP_COPY_SLAB_BUDGET=1`, universal `Tight8Gb` profile for **all** `<= 9 GB` NVIDIA/AMD/Intel GPUs, and proactive idle card-spare reclamation.
- **Auto-scaling for any PC:** 4C–16C+ CPUs, 12–64+ GB RAM, 6–24+ GB VRAM, 10 one-click PC build presets, built-in FPS overlay (`F9`/`F10`), 1-click Mod Catalog (259+ mods), and SHA-256 verified auto-updater.

Download the latest release: [Releases](https://github.com/Zehmonk/helium-launcher/releases/latest)

---

## License

Distributed under the **GNU General Public License v3.0** — see [LICENSE](./LICENSE).
