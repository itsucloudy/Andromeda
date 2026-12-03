import { DEFAULT_SETTINGS } from './constants.js';
import {
  authenticateAccount,
  getActiveAccount,
  loadCatalog,
  registerAccount,
  signOut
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
  document.getElementById('auth-lang-toggle').textContent = lang === 'ar' ? 'English' : 'العربية';
  document.getElementById('signup-language').value = lang;
}

async function init() {
  catalog = await loadCatalog();
  const active = getActiveAccount(catalog);
  const settings = active?.settings || DEFAULT_SETTINGS;

  document.documentElement.dataset.theme = settings.theme || 'paper';
  applyLang(settings.language || 'en');

  const params = new URLSearchParams(window.location.search);
  setMode(params.get('mode') === 'signup' ? 'signup' : 'login');

  document.getElementById('auth-lang-toggle').addEventListener('click', () => {
    applyLang(currentLang === 'ar' ? 'en' : 'ar');
  });

  document.querySelector('.auth-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-auth-tab]');
    if (tab) setMode(tab.dataset.authTab);
  });

  document.getElementById('btn-guest-continue').addEventListener('click', () => {
    catalog = signOut(catalog);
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
