import { DEFAULT_SETTINGS, STORAGE_KEY } from './constants.js';

function safeGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function safeSet(key, val) {
  try { localStorage.setItem(key, val); } catch { /* ignore */ }
}

function safeRemove(key) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}

async function fetchSeed() {
  const res = await fetch('./data/seed.json');
  if (!res.ok) throw new Error(`Failed to load seed.json (${res.status})`);
  return res.json();
}

export async function loadCatalog() {
  const raw = safeGet(STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.media) && Array.isArray(parsed.accounts)) return parsed;
    } catch {
      safeRemove(STORAGE_KEY);
    }
  }
  const seed = await fetchSeed();
  saveCatalog(seed);
  return seed;
}

export function saveCatalog(catalog) {
  safeSet(STORAGE_KEY, JSON.stringify(catalog));
}

export async function resetCatalog() {
  safeRemove(STORAGE_KEY);
  const seed = await fetchSeed();
  saveCatalog(seed);
  return seed;
}

export function getActiveAccount(catalog) {
  if (!catalog.activeAccount) return null;
  return catalog.accounts.find((a) => a.handle === catalog.activeAccount) || null;
}

export function setActiveAccount(catalog, handle) {
  const updated = { ...catalog, activeAccount: handle || null };
  saveCatalog(updated);
  return updated;
}

export function createAccount(catalog, handle, displayName) {
  const cleanHandle = handle.trim().toLowerCase();
  if (catalog.accounts.some((a) => a.handle === cleanHandle)) {
    throw new Error('Handle already exists.');
  }
  const account = {
    handle: cleanHandle,
    displayName: displayName.trim(),
    honesty: { accurate: 0, disputed: 0 },
    settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS))
  };
  const updated = {
    ...catalog,
    activeAccount: cleanHandle,
    accounts: [...catalog.accounts, account]
  };
  saveCatalog(updated);
  return updated;
}

export function deleteAccount(catalog, handle) {
  const target = catalog.accounts.find((a) => a.handle === handle);
  if (!target || target.protected || target.role === 'owner') return catalog;
  const remaining = catalog.accounts.filter((a) => a.handle !== handle);
  const nextActive = catalog.activeAccount === handle
    ? (remaining[0]?.handle || null)
    : catalog.activeAccount;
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
