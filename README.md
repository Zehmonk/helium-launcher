# Helium Launcher

<p>
  <a href="https://github.com/Zehmonk/helium-launcher/releases/latest"><img src="https://img.shields.io/github/v/release/Zehmonk/helium-launcher?style=flat-square&color=38bdf8&label=Release" alt="Latest Release"></a>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-2563eb?style=flat-square" alt="Windows x64">
  <img src="https://img.shields.io/badge/Core-x86--64--v3%20%2B%20Fat%20LTO-6366f1?style=flat-square" alt="x86-64-v3 Fat LTO">
  <img src="https://img.shields.io/badge/Auto--Update-SHA--256%20Verified-10b981?style=flat-square" alt="SHA-256 Verified Updater">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-94a3b8?style=flat-square" alt="GPL-3.0"></a>
</p>

**Helium Launcher v2.0.0 — Overdrive Engine** — оптимизированный лаунчер (`helium-launcher.exe`) и ядро (`helium.exe`) для Windows x64 с интерфейсом **Obsidian Cyan Glass**, встроенным FPS-бенчмарком, игровым оверлеем **HELIUM (F9 / F10)**, русским каталогом модов на 259+ модов и автообновлением с GitHub.

Версия **v2.0.0** пересобрана на основе реальной телеметрии узких мест 6-ядерных CPU (`i5-12400F` / `Ryzen 5 5600`) и 8 ГБ видеокарт (`RTX 3060 Ti` / `RTX 4060` / `RTX 5060`) с 16–32 ГБ ОЗУ: упор ушёл в **CPU-подготовку кадров, конкуренцию потоков и своппинг ОЗУ**, а не в видеокарту.

---

## Что нового в Helium v2.0.0 (Overdrive Engine)

| Подсистема | Изменение в v2.0.0 | Зачем это нужно |
| :--- | :--- | :--- |
| **Разгрузка рендер-потока** | Включены `LARP_SUBMIT_AHEAD=1`, `LARP_RECORD_PRIORITY=1`, `LARP_MMCSS_RELAY=1` (без проблемного `LARP_ASYNC_CLOSE`) | Выносит `6–10 мс` подготовки команд с рендер-потока и поднимает приоритет записи кадров и пробуждения fence |
| **Оптимизация 6C/12T CPU** | Потоки трансляции `thin` ограничены до **4** (вместо 6) на `≤12T` в `thin.rs` и через `LARP_THIN_THREADS=4`; выключен `LARP_SEND_AS_PREPARED=0` | Убирает троттлинг 6 физических ядер, снижает пики `thin_wait_ms` и лишние накладные расходы на дробление батчей |
| **Без ожидания в `heapfeed`** | `LARP_OPT_FEED_UNLOCKED=0` | Убирает `2.5–4.4 мс` ожидания копирующих потоков перед отправкой кадра |
| **Жёсткий 16 GB RAM Guard** | `LARP_SHED_DXIL=1`, `LARP_DRIVER_CACHE_TRIM=1`, `LARP_INFLATE_CACHE_MB=96`, `LARP_HOST_RAM_FLOOR_MB=2048`, `LARP_KEEP_MIN_FREE_MB=2560`, `LARP_PIPELINE_BLOBS_MEMORY_MB=128`, `LARP_ARENA_KEEP=1`, `LARP_DSTORAGE_ZLIB_CAP_MB=2048`; урезан резерв `ownedslab` (`32 МБ`) и `upload_spare_cap` в `vendor.rs` | Существенно снижает удержание ОЗУ и частоту многосекундных фризов из-за файла подкачки на 16 ГБ ПК |
| **Красивая графика без нагрузки на CPU** | Обновлены пресеты **Overdrive Graphics**: `Full` текстуры, `GI High`, `Lighting High`, `Directional Shadows High`, `Water High (1024×512 SSR)`, `Timecycle High`, `Draw Scale 75%`, `Crowd/Traffic 50%` — при этом тяжёлые для CPU параметры (BVH, динамические RT-тени, тесселяция деревьев, мех/волосы) оставлены низкими | Использует свободный запас RTX-видеокарты для заметно лучшей картинки без лишних draw call'ов на CPU |
| **NVIDIA Reflex 2 Frame Warp + DLSS FG 2×** | В пресетах включён `frame_warp = on` (если установлен `nvngx_latewarp.dll`); для RTX 3060 Ti в `Плавный 2×` используется чистый **`DLSS INT8` (`dlssg_sm86.dll`)** без `MFG Unlocker` | Плавная картинка и сниженная задержка управления |
| **Скрипт оптимизации ПК** | Добавлен универсальный [`scripts/optimize-pc-nvme.ps1`](./scripts/optimize-pc-nvme.ps1) | Переносит файл подкачки на быстрый NVMe SSD, добавляет исключения Defender для папки игры и кэша, выставляет приоритет High-Performance GPU |
| **Сборка ядра `helium.exe v2.0.0`** | `target-cpu=x86-64-v3` (`+avx2,+fma,+bmi2,+lzcnt,+popcnt,+movbe`) + `Fat LTO` + `codegen-units=1` | Максимальная скорость выполнения и чистый брендинг **HELIUM** |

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

## License

Distributed under the **GNU General Public License v3.0** — see [LICENSE](./LICENSE).
