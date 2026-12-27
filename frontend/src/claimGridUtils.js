/** Hand-picked IDs for empty search — spread across the collection for visual variety. */
export const CURATED_BROWSE_IDS = [
  584, 1337, 233, 3212, 5207, 42, 69, 420, 808, 1111, 2468, 3333, 4444, 5555, 6666, 7777,
  234, 3205, 3206, 3207, 3210, 3214, 3216, 3218, 3220, 3223, 9007, 9010,
];

export const GRID_FILTERS = {
  UNMINTED: 'unminted',
  MINTED: 'minted',
  ALL: 'all',
};

const DEFAULT_GRID_LIMIT = 24;

export function idMatchesPrefix(id, prefix) {
  if (!prefix) return true;
  return String(id).startsWith(prefix);
}

export function passesMintFilter(id, filter, mintedSet) {
  const minted = mintedSet.has(id);
  if (filter === GRID_FILTERS.UNMINTED) return !minted;
  if (filter === GRID_FILTERS.MINTED) return minted;
  return true;
}

/** Prefix matches for typed digits; expands numeric range when prefix is short. */
export function collectPrefixMatches(prefix, mintedSet, limit = DEFAULT_GRID_LIMIT) {
  if (!prefix) return [];
  const exact = Number(prefix);
  const out = [];
  const seen = new Set();

  const push = (id) => {
    if (id > 9999 || seen.has(id) || !idMatchesPrefix(id, prefix)) return;
    seen.add(id);
    out.push(id);
  };

  if (Number.isFinite(exact) && exact <= 9999) push(exact);

  for (let mult = 10; mult <= 10000 && out.length < limit + 48; mult *= 10) {
    const base = exact * mult;
    for (let k = 0; k < mult && out.length < limit + 48; k += 1) {
      push(base + k);
    }
  }

  for (let id = 0; id <= 9999 && out.length < limit + 48; id += 1) {
    if (String(id).includes(prefix)) push(id);
  }

  return out.sort((a, b) => a - b).slice(0, limit);
}

export function buildClaimGridIds({
  searchDigits = '',
  filter = GRID_FILTERS.UNMINTED,
  mintedSet = new Set(),
  limit = DEFAULT_GRID_LIMIT,
}) {
  const prefix = String(searchDigits || '').replace(/\D/g, '').slice(0, 4);

  let pool;
  if (prefix) {
    pool = collectPrefixMatches(prefix, mintedSet, limit * 3);
  } else {
    const curated = CURATED_BROWSE_IDS.filter((id) => id <= 9999);
    const extras = [];
    for (let id = 0; id <= 9999 && curated.length + extras.length < limit * 4; id += 97) {
      extras.push(id);
    }
    pool = [...new Set([...curated, ...extras])];
  }

  const filtered = pool.filter((id) => passesMintFilter(id, filter, mintedSet));
  const uniq = [];
  const seen = new Set();
  const add = (id) => {
    if (id > 9999 || seen.has(id) || !passesMintFilter(id, filter, mintedSet)) return;
    if (prefix && !idMatchesPrefix(id, prefix)) return;
    seen.add(id);
    uniq.push(id);
  };

  filtered.forEach(add);
  if (uniq.length < limit) {
    for (let id = 0; id <= 9999 && uniq.length < limit; id += 1) {
      add(id);
    }
  }

  if (prefix) {
    return uniq.sort((a, b) => a - b).slice(0, limit);
  }

  const mintedRank = (id) => (mintedSet.has(id) ? 1 : 0);
  return uniq
    .sort((a, b) => mintedRank(a) - mintedRank(b) || a - b)
    .slice(0, limit);
}

export function pickRandomUnmintedId(mintedSet, rng = Math.random) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const id = Math.floor(rng() * 10000);
    if (!mintedSet.has(id)) return id;
  }
  for (let id = 0; id <= 9999; id += 1) {
    if (!mintedSet.has(id)) return id;
  }
  return 0;
}