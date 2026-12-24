# Helium Launcher

<p>
  <a href="https://github.com/Zehmonk/helium-launcher/releases/latest"><img src="https://img.shields.io/github/v/release/Zehmonk/helium-launcher?style=flat-square&color=38bdf8&label=Release" alt="Latest Release"></a>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-2563eb?style=flat-square" alt="Windows x64">
  <img src="https://img.shields.io/badge/Core-x86--64--v3%20%2B%20Fat%20LTO-6366f1?style=flat-square" alt="x86-64-v3 Fat LTO">
  <img src="https://img.shields.io/badge/Auto--Update-SHA--256%20Verified-10b981?style=flat-square" alt="SHA-256 Verified Updater">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-94a3b8?style=flat-square" alt="GPL-3.0"></a>
</p>

**Helium Launcher** — высокопроизводительный лаунчер (`helium-launcher.exe`) и оптимизированное ядро (`helium.exe`) для Windows x64 с интерфейсом **Obsidian Cyan Glass**, архитектурой **Helium Turbo Engine v1.1**, встроенным бенчмарком FPS, игровым оверлеем **HELIUM (F9 / F10)** и автоматическим обновлением через GitHub.

Проект спроектирован специально для достижения **стабильных 50–60+ нативных FPS без Frame Generation** и ровного времени кадра (`1% Low`) на массовых 8-гигабайтных видеокартах **NVIDIA GeForce RTX 3060 Ti / RTX 4060 / RTX 5060** и 6-ядерных процессорах (**Intel Core i5-12400F / AMD Ryzen 5 5600**).

---

## Что даёт Helium Turbo Engine v1.1

| Подсистема | Оптимизация в Helium v1.1 | Эффект в игре |
| :--- | :--- | :--- |
| **Асинхронное закрытие D3D12 списков** | `LARP_DEFER_CLOSE=1` + `LARP_ASYNC_CLOSE=1` + `LARP_SUBMIT_AHEAD=1` | Выносит `ID3D12GraphicsCommandList::Close()` со всех потоков записи в выделенный поток `larp-close`, снижая CPU `preparing` в тяжёлых городских сценах (7 000–10 000 draw calls) |
| **Приоритет критического пути рендера** | `LARP_SUBRENDER_BOOST_PRIORITY=highest` + `LARP_IN_WORLD_PIPELINE_WORKERS=2` | Поднимает приоритет критических фаз рендера (4-way Lighting и RT phase 78) до `THREAD_PRIORITY_HIGHEST`, исключая микрофризы от фоновых потоков ОС на 6C/12T CPU |
| **Стриминг без дисковых фризов** | `LARP_DSTORAGE_STORE_ZLIB=0` + `LARP_INFLATE_CACHE_MB=320/512` | Отключает фоновую запись гигабайтов декодированного `zlib` на SSD во время быстрой езды (убирает провалы кадра на 250–950 мс), удерживая горячие данные в быстром RAM-кэше `libdeflate` |
| **Адаптивный `ExecuteIndirect` и CBV** | `LARP_INDIRECT_ADAPTIVE_SPLIT=1` + `LARP_CBV_SCRATCH_REUSE=1` | Убирает 5 лишних пустых `ExecuteIndirect`-диспатчей на проходах `FinalGather` и `Decal` в 1080p/1440p и переиспользует CBV scratch-буферы между эпохами |
| **Упаковка VRAM и ReBAR Direct Upload** | `LARP_POOL_PACK=1` + `LARP_OBJECT_DIRECT=1` + `HELIUM_GPU_PROFILE` | Физическая упаковка `AliasPool` в видеопамяти, прямое размещение буферов в `GPU_UPLOAD` (ReBAR) и ускоренная обрезка spare-хипов (`2000–3000 мс`) для видеокарт на 8 ГБ |
| **Чёткость картинки без расхода VRAM** | `HELIUM_ANISOTROPY_16X=1` + `LARP_SHARPEN_RCAS_TILE=1` | Автоматически повышает динамические анизотропные сэмплеры с консольных `4x` до **`16x`** (чёткий асфальт и разметка вдали без лишнего расхода VRAM) + groupshared `10×10` HDR RCAS |
| **Сборка ядра `helium.exe`** | `target-cpu=x86-64-v3` (AVX2 / FMA / BMI2) + `Fat LTO` + `codegen-units=1` | Максимальная межмодульная инлайн-оптимизация всего рантайма |

---

## Аппаратные профили в один клик

В верхней панели раздела **Настройки → Графика** доступны готовые пресеты (каждый в двух вариантах — **`50+ Графика`** и **`60+ FPS`**, строго **без генерации кадров**):

| Профиль | Целевое железо | Бюджеты VRAM (`Stream / Card / Mips`) | Особенности |
| :--- | :--- | :--- | :--- |
| **`3060 Ti`** | RTX 3060 Ti 8 GB · 16 GB RAM | `3200 / 6600 / 256 MB` | 256-bit GDDR6, `DLSS Balanced` (Preset K), текстуры `Full`, освещение/GI `High` |
| **`4060`** | RTX 4060 8 GB · 16 GB RAM | `2800 / 6400 / 192 MB` | Оптимизировано под шину 128-bit и PCIe x8 (`2000 ms` spare trim, лимит upload-хипов `4`) |
| **`4060·32G`** | RTX 4060 8 GB · Ryzen 5 5600 · 32 GB RAM | `2900 / 6500 / 256 MB` + `8 GB` DS Cache | Автоопределение ≥24 GB ОЗУ, удержание базовых PSO в памяти (`LARP_KEEP_GRAPHICS_PIPELINES=base`), `512 MB` RAM Inflate Cache |
| **`5060`** | RTX 5060 8 GB | `3400 / 6800 / 320 MB` | Высокая пропускная способность GDDR7, `DLSS Quality` в режиме `50+ Графика` |

Готовый файл профиля для импорта также лежит в репозитории: [`profiles/RTX-4060-Ryzen5600-32GB.json`](./profiles/RTX-4060-Ryzen5600-32GB.json).

---

## Интерфейс, FPS-бенчмарк и автообновление

- **Obsidian Cyan Glass UI:** минималистичный дизайн со стеклянными панелями и быстрым доступом ко всем настройкам графики, экрана, управления, модов и сохранений.
- **Встроенный FPS-монитор и бенчмарк:** живой индикатор в нижней панели и выдвижной график с целевой отметкой **50 FPS**, замером `Current FPS`, `Avg FPS`, `1% Low`, `Frame Time (ms)`, `CPU Prep (ms)`, `Hitches`, автоопределением упора (`CPU` vs `GPU`) и копированием отчёта.
- **Игровой оверлей HELIUM:** клавиша **`F9`** включает компактный/полный оверлей производительности в игре, **`F10`** открывает живое меню настроек без перезапуска.
- **Безопасное автообновление с GitHub:** лаунчер сам проверяет новые релизы в `Zehmonk/helium-launcher`, сверяет скачанный архив по `SHA256SUMS.txt`, создаёт бэкап сохранений и атомарно обновляет `helium-launcher.exe`, `helium.exe` и `shader-replace/` с возможностью отката (**Другие версии**).

---

## Установка и быстрый старт (Windows 10 / 11 x64)

1. Перейди в [Releases](https://github.com/Zehmonk/helium-launcher/releases/latest) и скачай **`Helium-Launcher-win64.zip`**.
2. *(Опционально)* Проверь целостность архива в PowerShell и сравни со строкой в `SHA256SUMS.txt`:
   ```powershell
   Get-FileHash .\Helium-Launcher-win64.zip -Algorithm SHA256
   ```
3. Распакуй архив целиком в отдельную папку (например, `D:\HeliumLauncher`).
   > Папки `shader-replace`, `D3D12` и файл `SDL3.dll` обязательно должны находиться рядом с `helium.exe` и `helium-launcher.exe`.
4. Запусти **`helium-launcher.exe`**.
5. В разделе **Настройки → Лаунчер → Папки** укажи папку с игрой (`game_scarlett_master.exe`) и папку кэша шейдеров на SSD.
6. Во вкладке **Система → Компоненты** установи рекомендованные библиотеки апскейлинга (DLSS / FSR).
7. Во вкладке **Настройки → Графика** выбери чип своей видеокарты (`3060 Ti`, `4060`, `4060·32G`, `5060`), нажми **`50+ Графика`**, выполни **Подготовку шейдеров** и нажми **Играть**.

> Начиная с версии `v1.0.1+`, скачивать архивы вручную больше не нужно — нажми на кнопку версии внизу окна лаунчера → **Проверить обновления**.

---

## Сборка лаунчера из исходного кода

Требования: **Node.js 22+**, **pnpm 10+**, **Rust (stable, `x86_64-pc-windows-msvc`)**, **Visual Studio 2022 Build Tools (Desktop development with C++)**.

```powershell
cd launcher
pnpm install
pnpm run build
pnpm test

cd src-tauri
cargo build --release --bin helium-launcher
```

Готовый исполняемый файл будет собран в `launcher/src-tauri/target/release/helium-launcher.exe`.

---

## English Overview

**Helium Launcher v1.1** is a performance-focused Windows x64 launcher (`helium-launcher.exe`) and `x86-64-v3 + Fat LTO` runtime (`helium.exe`) featuring the **Obsidian Cyan Glass** UI, in-game **HELIUM** performance overlay (`F9`) & live settings menu (`F10`), real-time FPS benchmark drawer, SHA-256 verified GitHub self-updater, and **Helium Turbo Engine v1.1** tuning for 50–60+ native FPS (without Frame Generation) on 8 GB GPUs (`RTX 3060 Ti`, `RTX 4060`, `RTX 4060 + Ryzen 5 5600 + 32 GB RAM`, `RTX 5060`).

### License

Distributed under the **GNU General Public License v3.0** — see [LICENSE](./LICENSE) for full terms. This repository contains a modified and re-engineered fork (v1.1.0) with custom UI, hardware optimizer presets, D3D12/streaming performance tuning, and GitHub self-update integration.
