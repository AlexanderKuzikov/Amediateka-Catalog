<p align="center">
  <a href="dist/amediateka_catalog.html"><img alt="HTML" src="https://img.shields.io/badge/HTML-5-E34F26?logo=html5&logoColor=white"></a>
  <a href="https://nodejs.org"><img alt="Node" src="https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/License-MIT-blue.svg"></a>
</p>

<h1 align="center">Каталог сериалов и фильмов Amediateka</h1>
<p align="center">Статический каталог с постерами, фильтрами и ежемесячным обновлением данных</p>

---

Каталог сериалов и фильмов Amediateka в виде одного HTML-файла: постеры, жанры, страны, годы, сезоны и рейтинги Amediateka, IMDb и Кинопоиска. Данные снимаются с публичного API Amediateka. Обновление — вручную: `fetch` → `build` → `deploy`.

- **Два варианта** — статический HTML со строками и версия со встроенным JSON.
- **Новое за месяц** — лента новинок и бейджи на постерах; новинка определяется по дате публикации на платформе (30 дней).
- **Тип** — общий каталог, отдельные режимы «Сериалы» и «Фильмы».
- **Формат** — сезоны для сериалов и длительность для фильмов.
- **Оригинальное название** — английское или оригинальное имя под русским, мельче; поиск работает по обоим.
- **Подробная карточка** — полное описание, актёры, режиссёры, сценаристы, студия, возраст, число серий, языки, факт, ссылка на IMDb.
- **Фильтры** — поиск, жанры, исключение жанров, страны, год.
- **Сортировка** — по году, названию, жанру, сезонам и рейтингам; если IMDb/КП нет, используется рейтинг Amediateka.
- **IMDb-дозаполнение** — если Amediateka не дала рейтинг IMDb, он берётся из официального датасета IMDb по найденному IMDb ID; ID и рейтинги кэшируются.
- **Постеры** — пропорции 2:3, ленивая загрузка, скелетоны, заглушки при ошибке, лайтбокс.
- **Оформление** — светлая тема по умолчанию, тёмная переключается; плитка и таблица, адаптив.

## Быстрый старт

```bash
git clone https://github.com/AlexanderKuzikov/Amediateka-Catalog.git
cd Amediateka-Catalog
npm run monthly
```

Открыть `dist/amediateka_catalog.html` или `dist/amediateka_catalog_json.html`. Зависимостей нет, `npm install` не нужен.

Обновить и выложить сайт:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/monthly.ps1 -Force
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1
```

Живая версия: **https://amediateka.135.106.192.125.nip.io/**

## Скриншоты

<p align="center">
  <img src="docs/screenshot.png" alt="Каталог сериалов" width="900">
</p>

## Документация

- [`docs/CONTEXT.md`](docs/CONTEXT.md) — состояние проекта и журнал
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — архитектурные решения

## Стек

| Компонент | Технология |
|-----------|------------|
| UI | HTML, CSS, vanilla JS |
| Сборка | Node.js 22, ESM, без зависимостей |
| Данные | JSON + публичный API Amediateka + официальный датасет IMDb (`title.ratings`) |
| Автоматизация | вручную: PowerShell + Node |

## Статус

**v1.4.0** — 628 тайтлов: 374 сериала и 254 фильма, 33 страны, 612 с рейтингом IMDb (83 дозаполнены через IMDb), подробные карточки, светлая тема по умолчанию, обновление вручную.

## Лицензия

Код — [MIT](LICENSE) © Alexander Kuzikov. Данные и постеры принадлежат Amediateka и используются в информационных целях.
