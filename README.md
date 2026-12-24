# Helium Launcher

<p>
  <a href="https://github.com/Zehmonk/helium-launcher/releases/latest"><img src="https://img.shields.io/github/v/release/Zehmonk/helium-launcher?style=flat-square&color=38bdf8&label=Release" alt="Latest Release"></a>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-2563eb?style=flat-square" alt="Windows x64">
  <img src="https://img.shields.io/badge/Core-x86--64--v3%20%2B%20Fat%20LTO-6366f1?style=flat-square" alt="x86-64-v3 Fat LTO">
  <img src="https://img.shields.io/badge/Auto--Update-SHA--256%20Verified-10b981?style=flat-square" alt="SHA-256 Verified Updater">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-94a3b8?style=flat-square" alt="GPL-3.0"></a>
</p>

**Helium Launcher** — оптимизированный лаунчер (`helium-launcher.exe`) и ядро (`helium.exe`) для Windows x64 с интерфейсом **Obsidian Cyan Glass**, встроенным FPS-бенчмарком, игровым оверлеем **HELIUM (F9 / F10)** и автоматическим обновлением с GitHub.

Проект настроен под видеокарты с **8 ГБ видеопамяти** (**RTX 3060 Ti / RTX 4060 / RTX 5060**) и ПК с **16–32 ГБ ОЗУ** (**Core i5-12400F / Ryzen 5 5600** и выше). В версии **v1.3** полностью устранены мерцания картинки, убран своппинг на 16 ГБ ОЗУ и добавлена автоматическая настройка аппаратного **DLSS Frame Generation 2×** (через **DLSS INT8 / `dlssg_sm86.dll`** на RTX 3060 Ti и нативный Streamline DLSS-G на RTX 4060 / 5060 — без `MFG Unlocker`).

---

## Что оптимизировано в Helium v1.3

| Подсистема | Изменение в Helium v1.3 | Практический эффект |
| :--- | :--- | :--- |
| **Ноль мерцаний (Clean Visual Gate)** | Отключены все неподтверждённые экспериментальные флаги (`LARP_CBV_SCRATCH_REUSE`, `LARP_POOL_PACK`, `LARP_INDIRECT_ADAPTIVE_SPLIT`, `LARP_SHARPEN_RCAS_TILE`) и проблемный `vrs_enabled=on` | Полностью убирает мерцание геометрии, теней и освещения |
| **Усиленный 16 GB RAM Guard** | `LARP_HOST_RAM_FLOOR_MB=1536`, `LARP_KEEP_MIN_FREE_MB=2048`, `LARP_INFLATE_CACHE_MB=128`, `LARP_IDLE_INDIRECT_CAP_MB=16`, убрано раздувание copy-slab (`LARP_COPY_SLAB_BINS`) | Убирает рост commit-памяти и многосекундные фризы от файла подкачки Windows на 16 ГБ ОЗУ |
| **Защита 6-ядерных CPU (`≤12T`)** | `LARP_SUBMIT_AHEAD`, `LARP_DEFER_CLOSE` и `LARP_ASYNC_CLOSE` включаются только на `≥16` потоках и `≥24 ГБ` ОЗУ; на 6C/12T работает прямой submit без голодания потоков рендера | Убирает просадки и длинные ожидания на `Present()` и `thin_wait` |
| **Аппаратный DLSS Frame Gen 2× без MFG Unlocker** | На **RTX 3060 Ti (Ampere SM86)** режим `Плавный 2×` включает **`dlssInt8=auto-performance`** (`dlssg_sm86.dll`) + `DLSS FG 2×`; на **RTX 4060 / 5060** — нативный Streamline `DLSS FG 2×` | Использует простаивающие тензорные ядра GPU при упоре в 6-ядерный CPU, удваивая плавность картинки при хорошей графике |
| **Стриминг и чёткость без расхода VRAM** | `LARP_DSTORAGE_STORE_ZLIB=0`, `HELIUM_ANISOTROPY_16X=1`, `LARP_OPT_RELEASE_HELD=1`, `LARP_OPT_VIEW_MIRROR=1`, `LARP_FRAME_CATCH_UP=1` | Убирает дисковые лаги при езде и поднимает анизотропную фильтрацию до `16x` без артефактов |
| **Сборка ядра `helium.exe`** | `target-cpu=x86-64-v3` (AVX2 / FMA / BMI2) + `Fat LTO` + `codegen-units=1` | Максимальная инлайн-оптимизация рантайма и чистый брендинг **HELIUM** в окне и оверлее |

---

## Встроенный каталог модов GTA VI (PortWatch VI + GitHub Releases)

Во вкладке **Моды** теперь есть встроенный **Каталог модов** с живой интеграцией **PortWatch VI** (`portwatch-vi.xyz/data/mods.json`) и **GitHub Releases**:

- **Сотни актуальных модов GTA VI** (Kerosene, Menyoo DX12, VISE, ModMee Character Editor, Custom Radio Station, Real Car Logos, NoFilter, ExtendedShops и др.) с живым поиском и фильтрами по категориям (**Меню / Трейнеры**, **Загрузчики VISE**, **Геймплей**, **Графика**, **Фиксы**, **Другое**).
- **Установка в 1 клик:** лаунчер сам выбирает нужный Windows-архив (`.zip` / `.asi` / `.dll` / `.luau` / `VISE-Runner-Bundle`), безопасно распаковывает с защитой от zip-slip и раскладывает файлы в `mods/`, `vise/plugins/` или `vise/scripts/` — без ручного копирования.
- **Быстрая установка VISE:** если загрузчик `VISE` ещё не стоит, сверху каталога появляется кнопка установки **VISE** в один клик.

---

## Вкладка «Сборки» (10 популярных сборок ПК в 1 клик)

Во вкладке **Сборки** собраны **10 популярных конфигураций ПК** с автоопределением вашего железа (`★ Ваш ПК`) и двумя кнопками на каждой карточке (**`Применить`** с оптимальным аппаратным FG 2× и **`Без FG`** для чистого нативного режима):

1. `RTX 3060 Ti 8 GB + Core i5-12400F · 16 GB RAM` (`DLSS INT8 FG 2×` + `16 GB RAM Guard`)
2. `RTX 4060 8 GB + Ryzen 5 5600 · 32 GB RAM` (`Нативный DLSS FG 2×` + `8 GB DS Cache`)
3. `RTX 4060 8 GB + Core i5-12400F · 16 GB RAM` (`Нативный DLSS FG 2×` + `16 GB RAM Guard`)
4. `RTX 3060 12 GB + Core i5-12400F · 16 GB RAM` (`Series X` + `DLSS INT8 FG 2×`)
5. `RTX 5060 8 GB GDDR7 + Ryzen 5 7500F · 32 GB RAM` (`DLSS Quality` + `DLSS FG 2×`)
6. `RTX 4060 Ti + Ryzen 5 7500F · 32 GB RAM` (`DLSS Quality` + `DLSS FG 2×`)
7. `RTX 4070 / Super 12 GB + Ryzen 5 7500F · 32 GB RAM` (`Series X` · High графика)
8. `RTX 5070 / 4070 Ti Super + Ryzen 7 7800X3D · 32 GB RAM` (`Series X` · `16T Submit-Ahead + Async Close`)
9. `RTX 4080 Super / 5080 / 4090 + Ryzen 7 9800X3D · 32–64 GB RAM` (`Series X Ultra` · 100% дальность)
10. `Radeon RX 6600 / 7600 / 6700 XT + Ryzen 5 5600 · 16 GB RAM` (`FSR Balanced` + `FSR FG 2×`)

---

## Режимы и аппаратные профили в один клик

В верхней панели **Настройки → Графика** выберите свою видеокарту и один из **3 режимов**:

- **`Плавный 2×`** *(рекомендуется)* — хорошая графика (`Full` текстуры, `16× AF`, `DLSS Balanced`, освещение и GI `High`, тени/отражения/вода `Medium`, дальность `70%`, толпа/трафик `50%`, без мерцаний) + аппаратный **DLSS Frame Generation 2×** (через **DLSS INT8** на RTX 3060 Ti или нативный **DLSS-G** на RTX 4060 / 5060, без `MFG Unlocker`).
- **`Баланс`** — та же чёткая и чистая картинка **без генерации кадров** (`draw_scale 60%`, `crowd/traffic 40%`).
- **`Макс FPS`** — чистый нативный пресет **без генерации кадров** и без мерцаний (`DLSS Performance`, `draw_scale 50%`, облегчённые тени и эффекты).

| Профиль | Целевое железо | Бюджеты VRAM (`Stream / Card / Mips`) | Особенности |
| :--- | :--- | :--- | :--- |
| **`3060 Ti`** | RTX 3060 Ti 8 GB · 16 GB RAM | `3200 / 6600 / 256 MB` | 256-bit GDDR6, `16 GB RAM Guard`, в `Плавный 2×` автоматически использует `DLSS INT8` (`dlssg_sm86.dll`) |
| **`4060`** | RTX 4060 8 GB · 16 GB RAM | `2800 / 6400 / 192 MB` | Настроено под шину 128-bit и PCIe x8, нативный `DLSS FG 2×` |
| **`4060·32G`** | RTX 4060 8 GB · Ryzen 5 5600 · 32 GB RAM | `2900 / 6500 / 256 MB` + `8 GB` DS Cache | Автоопределение `≥24 GB` ОЗУ, удержание базовых PSO (`LARP_KEEP_GRAPHICS_PIPELINES=base`), `512 MB` RAM Inflate Cache |
| **`5060`** | RTX 5060 8 GB | `3400 / 6800 / 320 MB` | Увеличенные бюджеты под GDDR7, `DLSS Quality` + нативный `DLSS FG 2×` |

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
6. Во вкладке **Система → Компоненты** установи `DLSS`, `Streamline` и (для RTX 20/30) **`DLSS INT8`**.
7. Во вкладке **Настройки → Графика** выбери свою видеокарту (`3060 Ti`, `4060`, `4060·32G`, `5060`), нажми **`Плавный 2×`** (или **`Баланс`** / **`Макс FPS`** без генерации), выполни **Подготовку шейдеров** и нажми **Играть**.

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

**Helium Launcher v1.3** is a Windows x64 launcher (`helium-launcher.exe`) and `x86-64-v3 + Fat LTO` runtime (`helium.exe`) featuring the **Obsidian Cyan Glass** UI, in-game **HELIUM** overlay (`F9` / `F10`), real-time FPS & bottleneck monitor, SHA-256 verified GitHub self-updater, flicker-free visual gate, **16 GB RAM Guard** (`LARP_KEEP_MIN_FREE_MB=2048`), 6-core direct submission, and one-click hardware **DLSS Frame Generation 2×** presets (**DLSS INT8 / `dlssg_sm86.dll`** on RTX 3060 Ti, native Streamline DLSS-G on RTX 4060 / 5060 — no MFG Unlocker).

### License

Distributed under the **GNU General Public License v3.0** — see [LICENSE](./LICENSE) for full terms.
