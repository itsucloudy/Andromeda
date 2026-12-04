import { initSkeinCanvas } from './skein.js';
import { DEFAULT_SETTINGS } from './constants.js';
import { getCommunityStats } from './aggregator.js';
import {
  authenticateAccount,
  getActiveAccount,
  loadCatalog,
  registerAccount,
  signOutAsync
} from './storage.js';
import { setLanguage, t } from './i18n.js';

let catalog = null;
let currentLang = 'en';

function showError(msg) {
  const el = document.getElementById('auth-error');
  el.textContent = msg;
  el.hidden = !msg;
}

function setMode(mode) {
  const isSignup = mode === 'signup';
  document.getElementById('login-form').hidden = isSignup;
  document.getElementById('signup-form').hidden = !isSignup;
  document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    const active = btn.dataset.authTab === (isSignup ? 'signup' : 'login');
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  showError('');
}

function applyLang(lang) {
  currentLang = lang;
  setLanguage(lang);
  const sel = document.getElementById('auth-lang-select');
  if (sel) sel.value = lang;
  document.getElementById('signup-language').value = lang;
}

function renderAuthMetrics(data) {
  const stats = getCommunityStats(data);
  document.getElementById('auth-stat-titles').textContent = stats.titles;
  document.getElementById('auth-stat-reports').textContent = stats.reports;
  document.getElementById('auth-stat-honesty').textContent = stats.avgHonesty;
}

async function init() {
  initSkeinCanvas('skein-canvas');
  catalog = await loadCatalog();
  renderAuthMetrics(catalog);

  const active = getActiveAccount(catalog);
  const settings = active?.settings || DEFAULT_SETTINGS;
  let guestLang = 'en';
  try { guestLang = localStorage.getItem('andromeda_guest_lang') || 'en'; } catch { /* ignore */ }

  document.documentElement.dataset.theme = settings.theme || 'paper';
  applyLang(active ? (settings.language || 'en') : guestLang);

  const params = new URLSearchParams(window.location.search);
  setMode(params.get('mode') === 'signup' ? 'signup' : 'login');

  document.getElementById('auth-lang-select').addEventListener('change', (e) => {
    const next = e.target.value;
    try { localStorage.setItem('andromeda_guest_lang', next); } catch { /* ignore */ }
    applyLang(next);
  });

  document.querySelector('.auth-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-auth-tab]');
    if (tab) setMode(tab.dataset.authTab);
  });

  document.getElementById('btn-guest-continue').addEventListener('click', async (e) => {
    e.preventDefault();
    catalog = await signOutAsync(catalog);
    window.location.href = 'index.html';
  });

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('');
    const handle = document.getElementById('login-handle').value.trim();
    const password = document.getElementById('login-password').value;
    try {
      catalog = await authenticateAccount(catalog, handle, password);
      window.location.href = 'index.html';
    } catch (err) {
      showError(err.message || t('authErrInvalid'));
    }
  });

  document.getElementById('signup-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('');
    const handle = document.getElementById('signup-handle').value.trim();
    const displayName = document.getElementById('signup-name').value.trim();
    const password = document.getElementById('signup-password').value;
    const confirm = document.getElementById('signup-confirm').value;
    const language = document.getElementById('signup-language').value;
    const theme = document.getElementById('signup-theme').value;

    if (password !== confirm) {
      showError(t('authErrMismatch'));
      return;
    }

    try {
      catalog = await registerAccount(catalog, { handle, displayName, password, language, theme });
      window.location.href = 'index.html';
    } catch (err) {
      showError(err.message);
    }
  });
}

init();
