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

export function getActiveAccount(catalog) {
  if (!catalog.activeAccount) return null;
  return catalog.accounts.find((a) => a.handle === catalog.activeAccount) || null;
}

export function signOut(catalog) {
  const updated = { ...catalog, activeAccount: null };
  saveCatalog(updated);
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
  saveCatalog(updated);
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
    settings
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
