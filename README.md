# Helium Launcher v1.0.1

**Helium Launcher** — лёгкий, оптимизированный лаунчер и рантайм для Windows x64 с интерфейсом **Obsidian Cyan Glass**, встроенным бенчмарком FPS, игровым оверлеем **HELIUM** и профилями производительности под видеокарты **NVIDIA RTX 3060 Ti / RTX 4060 / RTX 5060 (8 GB)** и **AMD Ryzen 5 5600 + 32 GB RAM**.

> **Лицензия:** GNU General Public License v3.0 ([LICENSE](./LICENSE)). Модифицированная и переработанная сборка (v1.0.0) с собственным интерфейсом, профилями оптимизации GPU/CPU и переработанным оверлеем.

---

## Основные возможности v1.0.1

- **Встроенные обновления с GitHub (`Zehmonk/helium-launcher`):**
  - Проверка новых релизов, просмотр списка изменений, проверка целостности архива по `SHA256SUMS.txt` и установка обновления с перезапуском в один клик прямо из лаунчера (кнопка версии в нижней панели или **Настройки → Лаунчер → Версия Helium Launcher**).
  - Также доступен выбор и откат на предыдущие версии (**Другие версии**).
- **Оптимизация под 50+ FPS без Frame Generation (`frame_generation = off`):**
  - Встроенные профили в один клик: **`3060 Ti`**, **`4060`**, **`4060·32G` (Ryzen 5 5600 + 32 GB RAM)**, **`5060`** с двумя режимами — **`50+ Графика`** (чёткие текстуры `full`, `DLSS Balanced` preset K, высокое освещение/GI + снижение CPU draw calls) и **`60+ FPS`**.
  - Отключена постоянная запись декодированных `zlib`-данных `dstorage` на диск во время геймплея (`LARP_DSTORAGE_STORE_ZLIB=0`) — устраняет многосекундные фризы при езде, используя быстрый RAM-кэш (`LARP_INFLATE_CACHE_MB=256/512`).
  - Включены CPU- и memory-оптимизации движка: `LARP_CBV_SCRATCH_REUSE=1`, `LARP_ASYNC_CLOSE=1`, `LARP_SUBMIT_AHEAD=1`, `LARP_OPT_RELEASE_HELD=1`, `LARP_OPT_VIEW_MIRROR=1`, `LARP_COPY_SLAB_BUDGET=1`, `LARP_COPY_SLAB_BINS=1`, `LARP_FRAME_CATCH_UP=1`, `LARP_REFLEX_CPU_SLEEP=never` (при выключенном FG), `LARP_KEEP_GRAPHICS_PIPELINES=base` (при ≥24 GB ОЗУ) и `LARP_IN_WORLD_PIPELINE_WORKERS=2`.
  - Аппаратная обрезка spare VRAM под 8 GB GPU (`HELIUM_GPU_PROFILE`) и сборка ядра `helium.exe` с `x86-64-v3` + Fat LTO.
- **Новый интерфейс Helium 1.0 (Obsidian Cyan Glass):**
  - Минималистичная компактная компоновка, стеклянные панели, все настройки сохранены.
  - Встроенный **монитор и бенчмарк FPS** в реальном времени (Current / Avg / 1% Low / Frame Time / CPU Prep / Hitches + график с целевой линией 50 FPS).
- **Игровой оверлей HELIUM (F9) и меню настроек (F10):**
  - Фирменный логотип **`H`**, отображение FPS, времени кадра, VRAM и живых настроек прямо в игре.
- **Готовый переносимый профиль:**
  - [profiles/RTX-4060-Ryzen5600-32GB.json](./profiles/RTX-4060-Ryzen5600-32GB.json) — можно импортировать в разделе профилей настроек лаунчера.

---

## Быстрый старт (Windows x64)

1. Скачай **`Helium-Launcher-win64.zip`** из раздела [Releases](https://github.com/Zehmonk/helium-launcher/releases/latest) и сверь контрольную сумму по `SHA256SUMS.txt`.
2. Распакуй архив целиком в отдельную папку (например, `D:\HeliumLauncher`).
   > Важно: папка `shader-replace`, `D3D12` и `SDL3.dll` должны лежать рядом с `helium.exe` и `helium-launcher.exe`.
3. Запусти `helium-launcher.exe`.
4. В разделе **Настройки → Лаунчер → Папки** укажи папку с игрой (содержащую `game_scarlett_master.exe`) и папку для кэша шейдеров.
5. В разделе **Система → Компоненты** установи нужные рантаймы (например, DLSS / FSR).
6. В разделе **Настройки → Графика** выбери свою видеокарту (`3060 Ti` / `4060` / `4060·32G` / `5060`) и нажми **`50+ Графика`** (или **`60+ FPS`**).
7. Выполни **Подготовку шейдеров** и запускай игру кнопкой **Играть**.

---

## Сборка лаунчера из исходников

Требования: **Node.js 22+**, **pnpm 10+**, **Rust (MSVC x86_64-pc-windows-msvc)**, **Visual Studio 2022 Build Tools (C++)**.

```powershell
cd launcher
pnpm install
pnpm run build

cd src-tauri
cargo build --release --bin helium-launcher
```

Собранный бинарник появится в `launcher/src-tauri/target/release/helium-launcher.exe`.

---

## Проверка контрольных сумм (PowerShell)

```powershell
Get-FileHash .\Helium-Launcher-win64.zip -Algorithm SHA256
```

Сравни хэш с файлом `SHA256SUMS.txt` из релиза.
