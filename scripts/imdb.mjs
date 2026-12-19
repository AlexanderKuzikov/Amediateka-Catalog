import fs from 'node:fs/promises';
import zlib from 'node:zlib';

const CACHE_FILE = new URL('../data/imdb-cache.json', import.meta.url);
const OVERRIDES_FILE = new URL('../data/imdb-overrides.json', import.meta.url);
const RATINGS_URL = 'https://datasets.imdbws.com/title.ratings.tsv.gz';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya'
};

function translit(value) {
  return [...String(value || '').toLowerCase()]
    .map(ch => (ch in TRANSLIT ? TRANSLIT[ch] : ch))
    .join('');
}

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9а-я]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compact(value) {
  return normalize(value)
    .split(' ')
    .filter(token => token && !['the', 'a', 'an'].includes(token))
    .join('');
}

function titleScore(query, candidate) {
  if (!query || !candidate) return 0;
  const a = normalize(query);
  const b = normalize(candidate);
  if (a && a === b) return 1;
  const ac = compact(query);
  const bc = compact(candidate);
  if (ac && ac === bc) return 0.98;
  const tr = compact(translit(query));
  if (tr && tr === bc) return 0.96;
  const at = new Set(a.split(' '));
  const bt = new Set(b.split(' '));
  if (at.size) {
    let common = 0;
    for (const token of at) if (bt.has(token)) common++;
    const ratio = common / at.size;
    if (ratio >= 0.8) return 0.85;
    if (ratio >= 0.6) return 0.7;
    const candidateRatio = bt.size ? common / bt.size : 0;
    if (candidateRatio >= 0.99 && bt.size < at.size) return 0.82;
  }
  if (ac.length >= 6 && bc && (bc.includes(ac) || ac.includes(bc))) return 0.75;
  return 0;
}

function typeOk(kind, type) {
  const q = String(type || '').toLowerCase();
  if (kind === 'series') return /tv (mini[- ]?series|series|special)/.test(q);
  return /feature|tv movie|video|short|tv special/.test(q);
}

async function suggest(query) {
  for (const host of ['v3.sg.media-imdb.com', 'v2.sg.media-imdb.com']) {
    const url = `https://${host}/suggestion/x/${encodeURIComponent(query)}.json`;
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(20000)
      });
      if (!r.ok) continue;
      const j = await r.json();
      return Array.isArray(j.d) ? j.d : [];
    } catch (e) { /* try next host */ }
  }
  return null;
}

function matchCandidate(item, candidates) {
  const scored = [];
  for (const c of candidates || []) {
    if (!c || !String(c.id || '').startsWith('tt')) continue;
    if (!typeOk(item.kind, c.q)) continue;
    const cy = c.y ? parseInt(c.y, 10) : null;
    const iy = item.year ? parseInt(item.year, 10) : null;
    let yearScore = 0.5;
    let yearDiff = null;
    if (cy && iy) {
      yearDiff = Math.abs(cy - iy);
      if (yearDiff > 1) continue;
      yearScore = yearDiff === 0 ? 1 : 0.6;
    }
    const scores = [titleScore(item.originalTitle || item.title, c.l)];
    if (item.originalTitle && item.title && item.originalTitle !== item.title) {
      scores.push(titleScore(item.title, c.l));
    }
    const ts = Math.max(...scores);
    if (ts < 0.8) continue;
    scored.push({
      imdbId: c.id,
      matchedTitle: c.l,
      year: c.y || null,
      type: c.q || null,
      titleScore: ts,
      yearDiff,
      score: ts * 0.8 + yearScore * 0.2
    });
  }
  scored.sort((a, b) => b.score - a.score);
  if (!scored.length) return { status: 'not_found' };
  const top = scored[0];
  const tied = scored.filter(x => Math.abs(x.score - top.score) < 0.001);
  if (tied.length > 1) {
    return {
      status: 'ambiguous',
      candidates: tied.slice(0, 5).map(x => ({ id: x.imdbId, title: x.matchedTitle, year: x.year, type: x.type }))
    };
  }
  return { status: 'ok', ...top };
}

async function resolveItem(item) {
  const queries = [];
  const seen = new Set();
  const push = q => {
    const clean = String(q || '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      queries.push(clean);
    }
  };
  push(item.originalTitle);
  push(item.title);
  for (const query of queries) {
    await sleep(300);
    const candidates = await suggest(query);
    if (candidates === null) {
      return { status: 'error', query, message: 'suggestion request failed' };
    }
    const match = matchCandidate(item, candidates);
    if (match.status === 'ok') return { ...match, query, checkedAt: new Date().toISOString() };
    if (match.status === 'ambiguous') return { ...match, query, checkedAt: new Date().toISOString() };
  }
  return { status: 'not_found', checkedAt: new Date().toISOString() };
}

async function downloadRatings(ids) {
  const r = await fetch(RATINGS_URL, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(120000)
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  const raw = buf[0] === 0x1f && buf[1] === 0x8b ? zlib.gunzipSync(buf) : buf;
  const out = new Map();
  for (const line of raw.toString('utf8').split('\n')) {
    if (!line || line.startsWith('tconst\t')) continue;
    const id = line.slice(0, line.indexOf('\t'));
    if (!ids.has(id)) continue;
    const parts = line.split('\t');
    out.set(id, { rating: parts[1], votes: parts[2] });
  }
  return out;
}

export async function enrichImdb(items) {
  let cache = { version: 1, items: {} };
  try {
    const loaded = JSON.parse(await fs.readFile(CACHE_FILE, 'utf8'));
    if (loaded && loaded.items) cache = loaded;
  } catch (e) { /* first run */ }
  const entries = cache.items || {};
  let overrides = {};
  try {
    overrides = JSON.parse(await fs.readFile(OVERRIDES_FILE, 'utf8'));
  } catch (e) { /* overrides optional */ }

  for (const item of items) {
    if (item.imdb) {
      item.imdbSource = 'amediateka';
      continue;
    }
    const key = `${item.kind}:${item.id}`;
    if (overrides[key] && overrides[key].imdbId) {
      const ov = overrides[key];
      entries[key] = {
        status: 'ok',
        imdbId: ov.imdbId,
        matchedTitle: ov.title || item.originalTitle || item.title,
        year: ov.year || item.year,
        type: ov.type || (item.kind === 'series' ? 'TV series' : 'feature'),
        query: 'override',
        resolvedBy: 'override',
        checkedAt: new Date().toISOString(),
        kind: item.kind,
        id: item.id,
        title: item.title,
        originalTitle: item.originalTitle,
        itemYear: item.year
      };
      continue;
    }
    let entry = entries[key];
    const stale = entry && entry.checkedAt && (Date.now() - new Date(entry.checkedAt).getTime() > TTL_MS);
    const needsResolve = !entry || (!entry.imdbId && stale);
    if (needsResolve) {
      const res = await resolveItem(item);
      if (res.status !== 'error') {
        entries[key] = {
          ...res,
          kind: item.kind,
          id: item.id,
          title: item.title,
          originalTitle: item.originalTitle,
          itemYear: item.year
        };
        entry = entries[key];
      } else {
        console.warn(`  IMDb lookup failed: ${item.title}: ${res.message}`);
      }
    }
  }

  const ids = new Set();
  for (const entry of Object.values(entries)) {
    if (entry.imdbId) ids.add(entry.imdbId);
    for (const candidate of entry.candidates || []) {
      if (candidate && candidate.id) ids.add(candidate.id);
    }
  }
  let ratings = new Map();
  let ratingsError = null;
  if (ids.size) {
    try {
      ratings = await downloadRatings(ids);
    } catch (e) {
      ratingsError = e;
      console.warn(`  IMDb ratings dataset failed: ${e.message}`);
    }
  }

  let voteResolved = 0;
  for (const entry of Object.values(entries)) {
    if (entry.status !== 'ambiguous' || !Array.isArray(entry.candidates) || !entry.candidates.length) continue;
    const scored = entry.candidates
      .map(c => ({ ...c, rating: ratings.get(c.id) }))
      .filter(c => c.rating);
    if (!scored.length) continue;
    scored.sort((a, b) => Number(b.rating.votes || 0) - Number(a.rating.votes || 0));
    const top = scored[0];
    const second = scored[1];
    const topVotes = Number(top.rating.votes || 0);
    const secondVotes = second ? Number(second.rating.votes || 0) : 0;
    if (topVotes >= 100 && (secondVotes === 0 || topVotes >= secondVotes * 3)) {
      entry.status = 'ok';
      entry.imdbId = top.id;
      entry.matchedTitle = top.title;
      entry.year = top.year;
      entry.type = top.type;
      entry.resolvedBy = 'votes';
      entry.rating = top.rating.rating;
      entry.votes = top.rating.votes;
      voteResolved++;
    }
  }

  for (const entry of Object.values(entries)) {
    if (!entry.imdbId) continue;
    const rating = ratings.get(entry.imdbId);
    if (rating) {
      entry.rating = rating.rating;
      entry.votes = rating.votes;
      entry.ratingUpdatedAt = new Date().toISOString();
    }
  }

  let filled = 0;
  let unresolved = 0;
  for (const item of items) {
    if (item.imdb) {
      item.imdbSource = 'amediateka';
      continue;
    }
    const entry = entries[`${item.kind}:${item.id}`];
    if (entry && entry.imdbId && entry.rating) {
      item.imdb = entry.rating;
      item.imdbSource = 'imdb';
      item.imdbId = entry.imdbId;
      if (entry.votes) item.imdbVotes = Number(entry.votes);
      filled++;
    } else {
      unresolved++;
      if (entry && entry.imdbId) {
        item.imdbId = entry.imdbId;
        item.imdbSource = 'none';
      }
    }
  }

  await fs.writeFile(CACHE_FILE, JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), items: entries }, null, 2) + '\n', 'utf8');
  console.log(`IMDb: filled ${filled} of ${filled + unresolved} missing; cache ${Object.keys(entries).length}, ids ${ids.size}, ratings ${ratings.size}${ratingsError ? ', dataset error' : ''}`);
  return { filled, unresolved, ratingsError };
}
