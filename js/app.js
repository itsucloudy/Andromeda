import { CATEGORIES, DEFAULT_SETTINGS, MEDIA_TYPE_MAP } from './constants.js';
import {
  addMediaItem,
  addSubmission,
  castHonestyVote,
  createAccount,
  deleteAccount,
  getActiveAccount,
  loadCatalog,
  resetCatalog,
  setActiveAccount,
  updateAccountSettings
} from './storage.js';
import { aggregateMedia } from './aggregator.js';
import { filterCatalog } from './filters.js';
import { setLanguage, t } from './i18n.js';
import {
  openSubmitDialog,
  populateStaticControls,
  renderAccountButton,
  renderAccountDialog,
  renderCatalog,
  renderDetailDialog,
  renderHeroMetrics,
  showToast,
  updateExcludeTagOptions,
  updateTypeFilterOptions
} from './ui.js';

let catalog = { schemaVersion: 3, activeAccount: null, accounts: [], media: [] };
let enrichedItems = [];
let viewMode = 'cards';
let resetArmed = false;
let resetTimer = null;
let deleteArmed = false;
let deleteTimer = null;
const summaryLangPrefs = {};

const filters = {
  group: 'all',
  type: 'all',
  search: '',
  maxAge: 'all',
  category: 'none',
  maxSeverity: 'low',
  excludeTag: 'none'
};

function slugify(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function disarmDelete() {
  deleteArmed = false;
  clearTimeout(deleteTimer);
  const btn = document.getElementById('btn-delete-account');
  const active = getActiveAccount(catalog);
  const isProtected = Boolean(active && (active.protected || active.role === 'owner'));
  if (btn) {
    btn.textContent = isProtected ? t('protectedAccount') : t('btnDeleteAccount');
    btn.classList.remove('btn-danger-confirm');
  }
}

function syncQuickPills() {
  document.querySelectorAll('[data-quick]').forEach((btn) => {
    const q = btn.dataset.quick;
    const active =
      (q === 'all-ages' && filters.maxAge === 'All Ages') ||
      (q === 'no-nudity' && filters.category === 'nudity_sexual' && filters.maxSeverity === 'none') ||
      (q === 'exclude-islamic' && filters.excludeTag === 'preset:islamic-all') ||
      (q === 'exclude-christian' && filters.excludeTag === 'preset:christian-all');
    btn.classList.toggle('is-active', active);
  });
}

function syncFilterControls() {
  document.querySelectorAll('.nav-tab').forEach((tab) =>
    tab.classList.toggle('is-active', tab.dataset.group === filters.group)
  );
  updateTypeFilterOptions(filters.group, filters.type);
  document.getElementById('filter-search').value = filters.search;
  document.getElementById('filter-age').value = filters.maxAge;
  document.getElementById('filter-category').value = filters.category;

  const sevSelect = document.getElementById('filter-max-severity');
  sevSelect.value = filters.maxSeverity;
  sevSelect.disabled = filters.category === 'none';

  document.getElementById('filter-exclude-tag').value = filters.excludeTag;
  syncQuickPills();
}

function applyAccountEnvironment(applyDefaults = true) {
  const account = getActiveAccount(catalog);
  const settings = account?.settings || DEFAULT_SETTINGS;

  document.documentElement.dataset.theme = settings.theme || 'paper';
  setLanguage(settings.language || 'en');
  renderAccountButton(account);

  if (applyDefaults) {
    Object.assign(filters, {
      group: settings.defaults?.group || 'all',
      type: 'all',
      search: '',
      maxAge: settings.defaults?.maxAge || 'all',
      category: settings.defaults?.category || 'none',
      maxSeverity: settings.defaults?.maxSeverity || 'low',
      excludeTag: settings.defaults?.excludeTag || 'none'
    });
  }
  syncFilterControls();
}

function refreshView() {
  enrichedItems = catalog.media.map(aggregateMedia);
  updateExcludeTagOptions(enrichedItems, filters.excludeTag);
  renderHeroMetrics(catalog);
  renderAccountButton(getActiveAccount(catalog));
  syncQuickPills();
  const visible = filterCatalog(enrichedItems, filters);
  renderCatalog(visible, enrichedItems.length, viewMode, summaryLangPrefs);
}

function readSubmissionFromForm() {
  const categories = {};
  let hasAnyInput = false;

  for (const { key } of CATEGORIES) {
    const severityVal = document.querySelector(`[data-cat-severity="${key}"]`).value || null;
    const countRaw = document.querySelector(`[data-cat-count="${key}"]`).value.trim();
    const sceneCount = countRaw === '' ? null : Math.max(0, parseInt(countRaw, 10));
    const approximate = document.querySelector(`[data-cat-approx="${key}"]`).checked;
    const note = document.querySelector(`[data-cat-note="${key}"]`).value.trim();

    if (severityVal !== null || sceneCount !== null || note) hasAnyInput = true;
    categories[key] = { severity: severityVal, sceneCount, approximate, note };
  }

  const checkedTags = [...document.querySelectorAll('input[name="sensitivity-tag"]:checked')].map((el) => el.value);
  const customTags = document.getElementById('input-custom-tags').value
    .split(',')
    .map((tag) => tag.trim().toLowerCase().replace(/\s+/g, '-'))
    .filter(Boolean)
    .map((tag) => (tag.includes(':') ? tag : `custom:${tag}`));

  const sensitivityTags = [...new Set([...checkedTags, ...customTags])];
  if (sensitivityTags.length) hasAnyInput = true;
  if (!hasAnyInput) return null;

  const activeAccount = getActiveAccount(catalog);
  return {
    id: `sub-${Date.now()}`,
    contributor: activeAccount
      ? activeAccount.handle
      : (document.getElementById('input-contributor').value.trim() || 'Anonymous'),
    submittedAt: new Date().toISOString(),
    votes: {},
    categories,
    sensitivityTags
  };
}

function readSummaryMapFromForm() {
  const summary = {};
  const en = document.getElementById('input-summary-en').value.trim();
  const ar = document.getElementById('input-summary-ar').value.trim();
  const extraCode = document.getElementById('input-summary-extra-lang').value.trim().toLowerCase();
  const extraText = document.getElementById('input-summary-extra-text').value.trim();
  if (en) summary.en = en;
  if (ar) summary.ar = ar;
  if (extraCode && extraText) summary[extraCode] = extraText;
  return summary;
}

function bindEvents() {
  document.querySelector('.nav-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('.nav-tab');
    if (!tab) return;
    filters.group = tab.dataset.group;
    filters.type = 'all';
    syncFilterControls();
    refreshView();
  });

  document.getElementById('quick-pills').addEventListener('click', (e) => {
    const pill = e.target.closest('[data-quick]');
    if (!pill) return;
    const q = pill.dataset.quick;
    if (q === 'all-ages') {
      filters.maxAge = filters.maxAge === 'All Ages' ? 'all' : 'All Ages';
    } else if (q === 'no-nudity') {
      const isOn = filters.category === 'nudity_sexual' && filters.maxSeverity === 'none';
      filters.category = isOn ? 'none' : 'nudity_sexual';
      filters.maxSeverity = isOn ? 'low' : 'none';
    } else if (q === 'exclude-islamic') {
      filters.excludeTag = filters.excludeTag === 'preset:islamic-all' ? 'none' : 'preset:islamic-all';
    } else if (q === 'exclude-christian') {
      filters.excludeTag = filters.excludeTag === 'preset:christian-all' ? 'none' : 'preset:christian-all';
    }
    syncFilterControls();
    refreshView();
  });

  document.querySelector('.view-toggle').addEventListener('click', (e) => {
    const btn = e.target.closest('.view-btn');
    if (!btn) return;
    viewMode = btn.dataset.view;
    document.querySelectorAll('.view-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
    refreshView();
  });

  document.getElementById('filter-search').addEventListener('input', (e) => {
    filters.search = e.target.value;
    refreshView();
  });

  document.getElementById('filter-type').addEventListener('change', (e) => {
    filters.type = e.target.value;
    refreshView();
  });

  document.getElementById('filter-age').addEventListener('change', (e) => {
    filters.maxAge = e.target.value;
    refreshView();
  });

  document.getElementById('filter-category').addEventListener('change', (e) => {
    filters.category = e.target.value;
    document.getElementById('filter-max-severity').disabled = filters.category === 'none';
    refreshView();
  });

  document.getElementById('filter-max-severity').addEventListener('change', (e) => {
    filters.maxSeverity = e.target.value;
    refreshView();
  });

  document.getElementById('filter-exclude-tag').addEventListener('change', (e) => {
    filters.excludeTag = e.target.value;
    refreshView();
  });

  document.getElementById('btn-apply-defaults').addEventListener('click', () => {
    applyAccountEnvironment(true);
    refreshView();
    showToast(t('toastSettings'));
  });

  document.getElementById('btn-clear-filters').addEventListener('click', () => {
    Object.assign(filters, {
      group: 'all',
      type: 'all',
      search: '',
      maxAge: 'all',
      category: 'none',
      maxSeverity: 'low',
      excludeTag: 'none'
    });
    syncFilterControls();
    refreshView();
  });

  for (const containerId of ['catalog-body', 'cards-container']) {
    document.getElementById(containerId).addEventListener('click', (e) => {
      const langBtn = e.target.closest('[data-summary-lang]');
      if (langBtn) {
        summaryLangPrefs[langBtn.dataset.summaryItem] = langBtn.dataset.summaryLang;
        refreshView();
        return;
      }
      const btn = e.target.closest('[data-open-detail]');
      if (!btn) return;
      const item = enrichedItems.find((m) => m.id === btn.dataset.openDetail);
      if (item) renderDetailDialog(item, catalog.accounts, getActiveAccount(catalog), summaryLangPrefs[item.id]);
    });
  }

  document.getElementById('detail-body').addEventListener('click', (e) => {
    const langBtn = e.target.closest('[data-summary-lang]');
    if (langBtn) {
      summaryLangPrefs[langBtn.dataset.summaryItem] = langBtn.dataset.summaryLang;
      const item = enrichedItems.find((m) => m.id === langBtn.dataset.summaryItem);
      if (item) renderDetailDialog(item, catalog.accounts, getActiveAccount(catalog), summaryLangPrefs[item.id]);
      refreshView();
      return;
    }
    const btn = e.target.closest('[data-vote]');
    if (!btn || btn.disabled) return;
    const active = getActiveAccount(catalog);
    if (!active) return;

    catalog = castHonestyVote(catalog, btn.dataset.mediaId, btn.dataset.subId, active.handle, btn.dataset.vote);
    refreshView();
    const updated = enrichedItems.find((m) => m.id === btn.dataset.mediaId);
    if (updated) renderDetailDialog(updated, catalog.accounts, getActiveAccount(catalog), summaryLangPrefs[updated.id]);
  });

  document.getElementById('btn-open-new-title').addEventListener('click', () => {
    openSubmitDialog(null, getActiveAccount(catalog));
  });

  document.getElementById('btn-rate-existing').addEventListener('click', (e) => {
    const item = enrichedItems.find((m) => m.id === e.currentTarget.dataset.mediaId);
    if (item) openSubmitDialog(item, getActiveAccount(catalog));
  });

  document.getElementById('btn-open-account').addEventListener('click', () => {
    disarmDelete();
    renderAccountDialog(catalog.accounts, getActiveAccount(catalog));
  });

  document.getElementById('account-switcher').addEventListener('change', (e) => {
    disarmDelete();
    catalog = setActiveAccount(catalog, e.target.value || null);
    applyAccountEnvironment(true);
    refreshView();
    renderAccountDialog(catalog.accounts, getActiveAccount(catalog));
  });

  document.getElementById('btn-delete-account').addEventListener('click', (e) => {
    const active = getActiveAccount(catalog);
    if (!active || active.protected || active.role === 'owner') return;
    const btn = e.currentTarget;
    if (!deleteArmed) {
      deleteArmed = true;
      btn.textContent = t('btnConfirmDelete');
      btn.classList.add('btn-danger-confirm');
      clearTimeout(deleteTimer);
      deleteTimer = setTimeout(disarmDelete, 3500);
      return;
    }
    disarmDelete();
    catalog = deleteAccount(catalog, active.handle);
    applyAccountEnvironment(true);
    refreshView();
    renderAccountDialog(catalog.accounts, getActiveAccount(catalog));
    showToast(t('toastAccountDeleted'));
  });

  document.getElementById('settings-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const active = getActiveAccount(catalog);
    if (!active) return;

    const settings = {
      language: document.getElementById('setting-language').value,
      theme: document.getElementById('setting-theme').value,
      defaults: {
        group: document.getElementById('setting-default-group').value,
        maxAge: document.getElementById('setting-default-age').value,
        category: document.getElementById('setting-default-category').value,
        maxSeverity: document.getElementById('setting-default-severity').value,
        excludeTag: document.getElementById('setting-default-exclude').value
      }
    };

    catalog = updateAccountSettings(catalog, active.handle, settings);
    applyAccountEnvironment(true);
    refreshView();
    document.getElementById('account-dialog').close();
    showToast(t('toastSettings'));
  });

  document.getElementById('create-account-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const handle = document.getElementById('new-account-handle').value;
    const name = document.getElementById('new-account-name').value;
    try {
      disarmDelete();
      catalog = createAccount(catalog, handle, name);
      e.target.reset();
      applyAccountEnvironment(true);
      refreshView();
      renderAccountDialog(catalog.accounts, getActiveAccount(catalog));
      showToast(t('toastSaved'));
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('btn-reset-data').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    if (!resetArmed) {
      resetArmed = true;
      btn.textContent = t('btnConfirmReset');
      btn.classList.add('btn-danger-confirm');
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => {
        resetArmed = false;
        btn.textContent = t('btnReset');
        btn.classList.remove('btn-danger-confirm');
      }, 3500);
      return;
    }
    resetArmed = false;
    clearTimeout(resetTimer);
    btn.textContent = t('btnReset');
    btn.classList.remove('btn-danger-confirm');
    catalog = await resetCatalog();
    applyAccountEnvironment(true);
    refreshView();
    showToast(t('toastReset'));
  });

  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      disarmDelete();
      btn.closest('dialog').close();
    });
  });

  document.getElementById('submission-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const submission = readSubmissionFromForm();
    if (!submission) {
      showToast(t('toastEmptyForm'));
      return;
    }

    const targetId = document.getElementById('form-target-id').value;
    if (targetId) {
      catalog = addSubmission(catalog, targetId, submission);
      refreshView();
      document.getElementById('submit-dialog').close();
      const updated = enrichedItems.find((m) => m.id === targetId);
      if (updated) renderDetailDialog(updated, catalog.accounts, getActiveAccount(catalog), summaryLangPrefs[updated.id]);
      showToast(t('toastSaved'));
      return;
    }

    const title = document.getElementById('input-title').value.trim();
    const year = parseInt(document.getElementById('input-year').value, 10);
    const mediaType = document.getElementById('input-media-type').value;
    const ageRating = document.getElementById('input-age-rating').value;
    const summary = readSummaryMapFromForm();

    let id = `${slugify(title)}-${year}`;
    if (catalog.media.some((m) => m.id === id)) id = `${id}-${Date.now().toString(36)}`;

    catalog = addMediaItem(catalog, {
      id,
      title,
      year,
      mediaGroup: MEDIA_TYPE_MAP[mediaType].group,
      mediaType,
      ageRating,
      summary,
      submissions: [submission]
    });

    refreshView();
    document.getElementById('submit-dialog').close();
    showToast(t('toastSaved'));
  });
}

async function init() {
  populateStaticControls();
  updateTypeFilterOptions('all', 'all');
  bindEvents();

  try {
    catalog = await loadCatalog();
    enrichedItems = catalog.media.map(aggregateMedia);
    updateExcludeTagOptions(enrichedItems, 'none');
    applyAccountEnvironment(true);
    refreshView();
  } catch (err) {
    document.getElementById('empty-state').hidden = false;
    document.getElementById('empty-state').textContent =
      `Could not load Andromeda catalog (${err.message}).`;
  }
}

init();
