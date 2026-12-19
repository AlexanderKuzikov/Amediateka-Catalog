# Amediateka Catalog — Instructions for AI Agents

## Commands

- install: не требуется, зависимостей нет
- fetch: `node scripts/fetch.mjs` — тянет список и детали с API, дозаполняет пропуски IMDb, пишет `data/catalog.json`
- build: `node scripts/build.mjs` — собирает оба HTML из `data/catalog.json` и `src/template.html`
- monthly: `npm run monthly` — fetch + build
- force monthly: `powershell -ExecutionPolicy Bypass -File scripts/monthly.ps1 -Force`
- verify: открыть `dist/amediateka_catalog.html` и `dist/amediateka_catalog_json.html`
- deploy: `powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1` — заливает `dist/amediateka_catalog.html` на Sat, проверяет 200
  - сайт: https://amediateka.135.106.192.125.nip.io/
  - сервер: `deploy@135.106.192.125`, ФС `/var/www/sites/amediateka/public` (`index.html` + хардлинк `amediateka_catalog.html`)
  - Caddy: `/etc/caddy/sites.d/amediateka.caddy`, после правки `caddy validate` + `systemctl reload caddy`

## Conventions

- Zero-dependency Node (>=20), ESM, без npm-пакетов.
- Данные — снимок `data/catalog.json`; `dist/` всегда генерируется, руками не правится.
- `addedAt` — дата публикации (`publicationDate`) или первого появления; build считает новинками последние 30 дней.
- Шаблон один: `src/template.html`, маркеры `{{...}}` подставляет `scripts/build.mjs`.
- Два варианта вывода: статические строки и встроенный JSON (`#catalog-data`).
- Сортировка IMDb/КП: при отсутствии рейтинга используется AM (Amediateka).
- IMDb: основной источник — `ratingImdb` Amediateka; пропуски заполняет `scripts/imdb.mjs` через suggestion-API (IMDb ID) и официальный `title.ratings.tsv.gz`. Кэш — `data/imdb-cache.json`, ручные привязки — `data/imdb-overrides.json`; `imdbSource` = `amediateka` | `imdb` | `none`.
- Типы: `kind` = `series` | `movie`; фильтруются переключателем, длительность фильма — в минутах.
- `originalTitle` показывается под русским названием, если отличается; поиск идёт по обоим.
- Тема по умолчанию светлая; переключение хранится в localStorage.
- Постеры: приоритет `productPosterV2` → `v_poster` → `productPoster` → `partnersPoster` → `productItemCover`.
- Капс не используем, обычный регистр. Коммиты на русском, повелительное наклонение.

## Structure

- `scripts/fetch.mjs` — сбор данных по сериалам и фильмам (list + detail, страны, рейтинги, длительность, постеры)
- `scripts/imdb.mjs` — IMDb fallback: поиск IMDb ID, официальный датасет рейтингов, кэш, overrides
- `scripts/build.mjs` — генерация `dist/*.html`
- `src/template.html` — общий шаблон UI
- `data/catalog.json` — снимок данных: 374 сериала и 254 фильма, поля `kind`, `duration`, `originalTitle`, `fullDesc`, `cast`, `directors`, `writers`, `studios`, `age`, `episodes`, `amVotes`, `audio`, `subs`, `fact`, `imdbSource`
- `data/imdb-cache.json` — кэш IMDb ID, рейтингов и голосов
- `data/imdb-overrides.json` — ручные привязки IMDb ID для спорных совпадений
- `dist/amediateka_catalog.html` — статический каталог
- `dist/amediateka_catalog_json.html` — каталог с JSON внутри HTML
- `scripts/monthly.ps1` — ручное обновление с проверкой даты снимка
- `scripts/deploy.ps1` — деплой `dist` на VPS sat (135.106.192.125)
- `legacy/` — старый PowerShell-конвейер v1–v3, только история, не использовать

## Do NOT touch

- `dist/` руками — только через сборку.
- Секреты не требуются; ключи и токены не добавлять.
- Рейтинги IMDb/Кинопоиска не выдумывать; IMDb-дозаполнение — только официальный датасет и suggestion-API, без парсинга HTML IMDb.

## Documentation rules

- После работы обновить `docs/CONTEXT.md`.
- Архитектурные решения — в `docs/DECISIONS.md`.
- Новые `.md` без разрешения не создавать.
- Переиспользуемые знания — в `D:\GitHub\knowledge/`, только если они переживают проект.
