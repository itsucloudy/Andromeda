import {
  CATALOG_DATA_FILES,
  DB_NAME,
  DB_STORE,
  DEFAULT_SETTINGS,
  FORMAT_UNIT_DEFAULTS,
  STORAGE_KEY
} from './constants.js';

let dbPromise = null;
let writeQueue = Promise.resolve();

function openDatabase() {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  dbPromise = new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  return dbPromise;
}

async function idbGet(key) {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(DB_STORE, 'readonly');
    const req = tx.objectStore(DB_STORE).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => resolve(null);
  });
}

async function idbSet(key, val) {
  const db = await openDatabase();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put(val, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function hashPassword(password) {
  const text = `andromeda::${password}`;
  if (window.crypto?.subtle) {
    const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a_${(hash >>> 0).toString(16)}`;
}

async function fetchSplitCatalog() {
  const results = await Promise.all(
    CATALOG_DATA_FILES.map(async (url) => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const data = await res.json();
        return Array.isArray(data) ? data : (Array.isArray(data?.media) ? data.media : null);
      } catch {
        return null;
      }
    })
  );
  const loaded = results.filter(Boolean);
  if (!loaded.length) return null;
  return {
    schemaVersion: 8,
    activeAccount: null,
    accounts: [],
    guestTracking: {},
    media: loaded.flat()
  };
}

async function fetchSeed() {
  const split = await fetchSplitCatalog();
  if (split && split.media.length) return split;
  const res = await fetch('./data/seed.json');
  if (!res.ok) throw new Error(`Failed to load catalog data (${res.status})`);
  const data = await res.json();
  if (!data.guestTracking) data.guestTracking = {};
  return data;
}

export async function loadCatalog() {
  const saved = await idbGet(STORAGE_KEY);
  if (saved && Array.isArray(saved.media) && Array.isArray(saved.accounts)) {
    if (!saved.guestTracking) saved.guestTracking = {};
    try {
      const fresh = await fetchSeed();
      const existingIds = new Set(saved.media.map((m) => m.id));
      const added = fresh.media.filter((m) => !existingIds.has(m.id));
      if (added.length) {
        const merged = { ...saved, media: [...saved.media, ...added] };
        await saveCatalog(merged);
        return merged;
      }
    } catch {
      /* offline or unchanged: return saved catalog */
    }
    return saved;
  }
  const seed = await fetchSeed();
  await saveCatalog(seed);
  return seed;
}

export function saveCatalog(catalog) {
  writeQueue = writeQueue.then(() => idbSet(STORAGE_KEY, catalog)).catch(() => {});
  return writeQueue;
}

export function getActiveAccount(catalog) {
  if (!catalog.activeAccount) return null;
  return catalog.accounts.find((a) => a.handle === catalog.activeAccount) || null;
}

export function getTrackingMap(catalog) {
  const active = getActiveAccount(catalog);
  if (active) return active.tracking || {};
  return catalog.guestTracking || {};
}

export function getTrackingEntry(catalog, mediaId) {
  const map = getTrackingMap(catalog);
  return map[mediaId] || null;
}

/**
 * Updates watchlist status, episode/chapter/page progress, star rating, or private note
 * with automated MAL-style status transitions:
 * - Logging progress > 0 on an untracked title auto-sets status to 'watching'.
 * - Reaching progress >= totalUnits (when totalUnits > 0) auto-promotes status to 'completed'.
 * - Manually selecting 'completed' when totalUnits > 0 snaps progress to totalUnits.
 * - Dropping progress below totalUnits while 'completed' auto-reverts status to 'watching'.
 */
export function updateTrackingEntry(catalog, mediaId, mediaType, patch) {
  const defaults = FORMAT_UNIT_DEFAULTS[mediaType] || { defaultTotal: 12 };
  const currentMap = getTrackingMap(catalog);
  const prev = currentMap[mediaId] || {
    status: 'none',
    progress: 0,
    totalUnits: defaults.defaultTotal,
    rating: 0,
    note: '',
    updatedAt: null
  };

  let status = patch.status !== undefined ? patch.status : (prev.status || 'none');
  let totalUnits = patch.totalUnits !== undefined
    ? Math.max(0, parseInt(patch.totalUnits, 10) || 0)
    : (typeof prev.totalUnits === 'number' ? prev.totalUnits : defaults.defaultTotal);
  let progress = patch.progress !== undefined
    ? Math.max(0, parseInt(patch.progress, 10) || 0)
    : (prev.progress || 0);
  const rating = patch.rating !== undefined
    ? Math.max(0, Math.min(5, parseInt(patch.rating, 10) || 0))
    : (prev.rating || 0);
  const note = patch.note !== undefined ? String(patch.note) : (prev.note || '');

  let autoStatusReason = null;

  if (patch.status === 'completed' && totalUnits > 0 && patch.progress === undefined) {
    progress = totalUnits;
  }

  if (patch.progress !== undefined || patch.totalUnits !== undefined) {
    if (totalUnits > 0 && progress > totalUnits) {
      progress = totalUnits;
    }
    if (totalUnits > 0 && progress >= totalUnits && status !== 'completed' && status !== 'dropped') {
      status = 'completed';
      autoStatusReason = 'completed';
    } else if (progress > 0 && (status === 'none' || !status)) {
      status = 'watching';
      autoStatusReason = 'watching';
    } else if (status === 'completed' && totalUnits > 0 && progress < totalUnits) {
      status = 'watching';
      autoStatusReason = 'watching';
    }
  }

  const nextMap = { ...currentMap };
  const isEmpty = status === 'none' && progress === 0 && rating === 0 && !note.trim();
  if (isEmpty) {
    delete nextMap[mediaId];
  } else {
    nextMap[mediaId] = {
      status,
      progress,
      totalUnits,
      rating,
      note,
      updatedAt: new Date().toISOString()
    };
  }

  const active = getActiveAccount(catalog);
  let updated;
  if (active) {
    updated = {
      ...catalog,
      accounts: catalog.accounts.map((a) =>
        a.handle === active.handle ? { ...a, tracking: nextMap } : a
      )
    };
  } else {
    updated = { ...catalog, guestTracking: nextMap };
  }

  saveCatalog(updated);
  return { catalog: updated, entry: nextMap[mediaId] || null, autoStatusReason };
}

export function signOut(catalog) {
  const updated = { ...catalog, activeAccount: null };
  saveCatalog(updated);
  return updated;
}

export async function signOutAsync(catalog) {
  const updated = { ...catalog, activeAccount: null };
  await saveCatalog(updated);
  return updated;
}

export async function authenticateAccount(catalog, handle, password) {
  const needle = handle.trim().toLowerCase();
  const account = catalog.accounts.find((a) => a.handle.toLowerCase() === needle);
  if (!account) throw new Error('Account not found.');

  const incoming = await hashPassword(password);
  const valid = incoming === account.passwordHash || incoming === account.passwordHashFallback;
  if (!valid) throw new Error('Incorrect password.');

  const updated = { ...catalog, activeAccount: account.handle };
  await saveCatalog(updated);
  return updated;
}

export async function registerAccount(catalog, { handle, displayName, password, language, theme }) {
  const cleanHandle = handle.trim().toLowerCase();
  if (catalog.accounts.some((a) => a.handle.toLowerCase() === cleanHandle)) {
    throw new Error('Handle is already taken.');
  }
  const passwordHash = await hashPassword(password);
  const settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  if (language) settings.language = language;
  if (theme) settings.theme = theme;

  const account = {
    handle: cleanHandle,
    displayName: displayName.trim(),
    role: 'member',
    protected: false,
    passwordHash,
    honesty: { accurate: 0, disputed: 0 },
    tracking: {},
    settings
  };
  const updated = {
    ...catalog,
    activeAccount: cleanHandle,
    accounts: [...catalog.accounts, account]
  };
  await saveCatalog(updated);
  return updated;
}

export function deleteAccount(catalog, handle) {
  const target = catalog.accounts.find((a) => a.handle === handle);
  if (!target || target.protected || target.role === 'owner') return catalog;
  const remaining = catalog.accounts.filter((a) => a.handle !== handle);
  const nextActive = catalog.activeAccount === handle ? null : catalog.activeAccount;
  const updated = { ...catalog, accounts: remaining, activeAccount: nextActive };
  saveCatalog(updated);
  return updated;
}

export function updateAccountSettings(catalog, handle, settings) {
  const updated = {
    ...catalog,
    accounts: catalog.accounts.map((a) => (a.handle === handle ? { ...a, settings } : a))
  };
  saveCatalog(updated);
  return updated;
}

export function addMediaItem(catalog, item) {
  const updated = { ...catalog, media: [item, ...catalog.media] };
  saveCatalog(updated);
  return updated;
}

export function addSubmission(catalog, mediaId, submission) {
  const updated = {
    ...catalog,
    media: catalog.media.map((item) =>
      item.id === mediaId ? { ...item, submissions: [submission, ...item.submissions] } : item
    )
  };
  saveCatalog(updated);
  return updated;
}

export function castHonestyVote(catalog, mediaId, subId, voterHandle, voteType) {
  if (!voterHandle) return catalog;
  let authorHandle = null;
  let prevVote = null;
  let nextVote = voteType;

  const media = catalog.media.map((item) => {
    if (item.id !== mediaId) return item;
    return {
      ...item,
      submissions: item.submissions.map((sub) => {
        if (sub.id !== subId || sub.contributor === voterHandle) return sub;
        authorHandle = sub.contributor;
        const votes = { ...(sub.votes || {}) };
        prevVote = votes[voterHandle] || null;
        if (prevVote === voteType) {
          delete votes[voterHandle];
          nextVote = null;
        } else {
          votes[voterHandle] = voteType;
        }
        return { ...sub, votes };
      })
    };
  });

  if (!authorHandle) return catalog;

  const accounts = catalog.accounts.map((acc) => {
    if (acc.handle !== authorHandle) return acc;
    const honesty = { ...acc.honesty };
    if (prevVote === 'accurate') honesty.accurate = Math.max(0, honesty.accurate - 1);
    if (prevVote === 'disputed') honesty.disputed = Math.max(0, honesty.disputed - 1);
    if (nextVote === 'accurate') honesty.accurate += 1;
    if (nextVote === 'disputed') honesty.disputed += 1;
    return { ...acc, honesty };
  });

  const updated = { ...catalog, media, accounts };
  saveCatalog(updated);
  return updated;
}
