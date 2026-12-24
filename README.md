# Helium Launcher

<p>
  <a href="https://github.com/Zehmonk/helium-launcher/releases/latest"><img src="https://img.shields.io/github/v/release/Zehmonk/helium-launcher?style=flat-square&color=38bdf8&label=Release" alt="Latest Release"></a>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-2563eb?style=flat-square" alt="Windows x64">
  <img src="https://img.shields.io/badge/Core-x86--64--v3%20%2B%20Fat%20LTO-6366f1?style=flat-square" alt="x86-64-v3 Fat LTO">
  <img src="https://img.shields.io/badge/Auto--Update-SHA--256%20Verified-10b981?style=flat-square" alt="SHA-256 Verified Updater">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-94a3b8?style=flat-square" alt="GPL-3.0"></a>
</p>

**Helium Launcher** — оптимизированный лаунчер (`helium-launcher.exe`) и ядро (`helium.exe`) для Windows x64 с интерфейсом **Obsidian Cyan Glass**, встроенным FPS-бенчмарком, игровым оверлеем **HELIUM (F9 / F10)** и автоматическим обновлением с GitHub.

Проект заточен под массовые ПК с **8 ГБ видеопамяти** (**RTX 3060 Ti / RTX 4060 / RTX 5060**) и **16–32 ГБ ОЗУ** (**Core i5-12400F / Ryzen 5 5600** и выше). Главная цель версии **v1.2** — убрать своппинг на 16 ГБ ОЗУ, снизить нагрузку на процессор в тяжёлых сценах и интерьерах (draw calls) и дать честный выбор между максимальным нативным FPS, балансом картинки и плавным нативным `FSR Frame Gen 2×`.

---

## Что оптимизировано в Helium v1.2

| Подсистема | Изменение в Helium v1.2 | Практический эффект |
| :--- | :--- | :--- |
| **16 GB RAM Guard** | `LARP_HOST_RAM_FLOOR_MB=1536`, `LARP_INFLATE_CACHE_MB=128`, `LARP_IDLE_INDIRECT_CAP_MB=16` на системах `≤18 ГБ` ОЗУ | Не даёт процессу раздувать commit-память в файл подкачки Windows и убирает многосекундные фризы (`1–6 с`) на ПК с 16 ГБ ОЗУ |
| **Защита 6-ядерных CPU от контеншена** | Отключены `LARP_DEFER_CLOSE`, `LARP_ASYNC_CLOSE` (только для `≥24 ГБ` и `≥16` потоков), `LARP_OBJECT_DIRECT` и `SUBRENDER_BOOST_PRIORITY=highest` | Убирает взаимную блокировку потоков записи и голодание основного потока отправки кадров на 6C/12T процессорах |
| **Снижение CPU draw calls в интерьерах и городе** | Отсечение мелкой геометрии (`small_cull_threshold`), выключение тяжёлых CPU-проходов теней (`directional_screen_space`, `world_height`, `shadow_alpha`), `water_reflection_ssr=off`, `map_msaa=off`, упрощённые LOD/пропы/толпа | Сокращает число вызовов отрисовки на кадр там, где упор идёт в процессор, а видеокарта простаивает |
| **Стриминг без дисковых лагов** | `LARP_DSTORAGE_STORE_ZLIB=0` + настраиваемый RAM-кэш `libdeflate` (`128 / 256 / 512 МБ` по объёму ОЗУ) | Отключает фоновую запись распакованного `zlib` на SSD во время быстрой езды |
| **Адаптивный `ExecuteIndirect` и упаковка VRAM** | `LARP_INDIRECT_ADAPTIVE_SPLIT=1`, `LARP_CBV_SCRATCH_REUSE=1`, `LARP_POOL_PACK=1` | Убирает лишние пустые `ExecuteIndirect`-диспатчи и компактнее упаковывает `AliasPool` на 8 ГБ видеокартах |
| **Чёткость без расхода VRAM** | `HELIUM_ANISOTROPY_16X=1` + `LARP_SHARPEN_RCAS_TILE=1` | Поднимает анизотропную фильтрацию динамических сэмплеров с `4x` до **`16x`** и включает быстрый `10×10` HDR RCAS |
| **Сборка ядра `helium.exe`** | `target-cpu=x86-64-v3` (AVX2 / FMA / BMI2) + `Fat LTO` + `codegen-units=1` | Оптимизированный машинный код всего рантайма + полное переименование заголовка окна и оверлея в **HELIUM** |

---

## Режимы и аппаратные профили в один клик

В верхней панели **Настройки → Графика** выберите свою видеокарту и один из **3 режимов**:

- **`Макс FPS`** — максимальная нативная производительность **без генерации кадров**: агрессивное сокращение CPU draw calls (дальность/LOD/мелкие пропы/трава/толпа/тени), текстуры `Full`, `DLSS Performance`.
- **`Баланс`** — более чёткая нативная картинка **без генерации кадров**: сохраняет качественное освещение/текстуры и отключает самые тяжёлые для CPU фоновые проходы.
- **`Плавный 2×`** — нативный **`FSR Frame Generation 2×`** (без нестабильного `MFG Unlocker`) поверх оптимизированной CPU-базы для плавной картинки на 6-ядерных процессорах.

| Профиль | Целевое железо | Бюджеты VRAM (`Stream / Card / Mips`) | Особенности |
| :--- | :--- | :--- | :--- |
| **`3060 Ti`** | RTX 3060 Ti 8 GB · 16 GB RAM | `3200 / 6600 / 256 MB` | 256-bit GDDR6, `16 GB RAM Guard`, профили `Макс FPS` / `Баланс` / `Плавный 2×` |
| **`4060`** | RTX 4060 8 GB · 16 GB RAM | `2800 / 6400 / 192 MB` | Настроено под шину 128-bit и PCIe x8 (`2000 ms` spare trim, лимит upload-хипов `4`) |
| **`4060·32G`** | RTX 4060 8 GB · Ryzen 5 5600 · 32 GB RAM | `2900 / 6500 / 256 MB` + `8 GB` DS Cache | Автоопределение `≥24 GB` ОЗУ, удержание базовых PSO (`LARP_KEEP_GRAPHICS_PIPELINES=base`), `512 MB` RAM Inflate Cache |
| **`5060`** | RTX 5060 8 GB | `3400 / 6800 / 320 MB` | Увеличенные бюджеты под GDDR7, `DLSS Quality` в режиме `Баланс` |

> Реальный FPS в конкретной сцене зависит от процессора (количества draw calls в интерьерах и плотном городе), объёма ОЗУ и выбранного режима. Встроенный FPS-монитор сразу показывает, во что упирается текущая сцена (`CPU` или `GPU`).

Готовый файл профиля для импорта также лежит в репозитории: [`profiles/RTX-4060-Ryzen5600-32GB.json`](./profiles/RTX-4060-Ryzen5600-32GB.json).

---

## Интерфейс, FPS-монитор и автообновление

- **Obsidian Cyan Glass UI:** компактный интерфейс с быстрым доступом к графике, экрану, управлению, модам и сохранениям.
- **Встроенный FPS-монитор и бенчмарк:** живой счётчик в нижней панели и выдвижной график с `Current FPS`, `Avg FPS`, `1% Low`, `Frame Time (ms)`, `CPU Prep (ms)`, `Hitches`, определением упора (`CPU` vs `GPU`) и копированием отчёта.
- **Игровой оверлей HELIUM:** **`F9`** — компактный/полный оверлей в игре, **`F10`** — живое меню настроек без перезапуска.
- **Безопасное автообновление с GitHub:** проверка новых релизов в `Zehmonk/helium-launcher`, сверка архива по `SHA256SUMS.txt`, резервное копирование сохранений и атомарное обновление `helium-launcher.exe`, `helium.exe` и `shader-replace/`.

---

## Установка и быстрый старт (Windows 10 / 11 x64)

1. Перейди в [Releases](https://github.com/Zehmonk/helium-launcher/releases/latest) и скачай **`Helium-Launcher-win64.zip`**.
2. *(Опционально)* Проверь целостность архива в PowerShell и сравни с `SHA256SUMS.txt`:
   ```powershell
   Get-FileHash .\Helium-Launcher-win64.zip -Algorithm SHA256
   ```
3. Распакуй архив целиком в отдельную папку (например, `D:\HeliumLauncher`).
   > Папки `shader-replace`, `D3D12` и файл `SDL3.dll` обязательно должны находиться рядом с `helium.exe` и `helium-launcher.exe`.
4. Запусти **`helium-launcher.exe`**.
5. В разделе **Настройки → Лаунчер → Папки** укажи папку с игрой (`game_scarlett_master.exe`) и папку кэша шейдеров на SSD.
6. Во вкладке **Система → Компоненты** установи рекомендованные библиотеки апскейлинга (DLSS / FSR).
7. Во вкладке **Настройки → Графика** выбери свою видеокарту (`3060 Ti`, `4060`, `4060·32G`, `5060`) и нужный режим (**`Макс FPS`**, **`Баланс`** или **`Плавный 2×`**), выполни **Подготовку шейдеров** и нажми **Играть**.

> Начиная с версии `v1.0.1+`, обновляться можно прямо внутри лаунчера: кнопка версии внизу окна → **Проверить обновления**.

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

**Helium Launcher v1.2** is a Windows x64 launcher (`helium-launcher.exe`) and `x86-64-v3 + Fat LTO` runtime (`helium.exe`) with the **Obsidian Cyan Glass** UI, in-game **HELIUM** overlay (`F9` / `F10`), real-time FPS & bottleneck monitor, SHA-256 verified GitHub self-updater, **16 GB RAM Guard** (preventing Windows paging stalls), 6-core CPU contention fixes, aggressive interior/city draw-call culling presets (**Max Native**, **Balanced**, **Smooth 2×** via native FSR FG), and tuned 8 GB GPU profiles (`RTX 3060 Ti`, `RTX 4060`, `RTX 4060 + Ryzen 5 5600 + 32 GB RAM`, `RTX 5060`).

### License

Distributed under the **GNU General Public License v3.0** — see [LICENSE](./LICENSE) for full terms.
