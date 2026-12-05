import { initSkeinCanvas } from './skein.js';
import { CATEGORIES, DEFAULT_SETTINGS, MEDIA_TYPE_MAP } from './constants.js';
import {
  addMediaItem,
  addSubmission,
  castHonestyVote,
  deleteAccount,
  getActiveAccount,
  getTrackingEntry,
  getTrackingMap,
  loadCatalog,
  signOut,
  updateAccountSettings,
  updateTrackingEntry
} from './storage.js';
import { aggregateMedia } from './aggregator.js';
import { buildSearchBlob, filterCatalog } from './filters.js';
import { setLanguage, t } from './i18n.js';
import {
  appendCatalogItems,
  openSubmitDialog,
  populateStaticControls,
  renderAccountButton,
  renderAccountDialog,
  renderCatalog,
  renderDetailDialog,
  renderHeroMetrics,
  renderLangToggle,
  renderLeaderboardView,
  renderLandingTop3,
  renderWatchlistView,
  showToast,
  updateCardSummary,
  updateExcludeTagOptions,
  updateTypeFilterOptions
} from './ui.js';

const PAGE_SIZE = 36;

let catalog = { schemaVersion: 8, activeAccount: null, accounts: [], guestTracking: {}, media: [] };
let enrichedItems = [];
let filteredItems = [];
let renderedCount = 0;
let activeSection = 'landing';
let activeWatchlistTab = 'all';
let activeTop3Format = 'film';
let tutorialStep = 0;
let viewMode = 'cards';
let deleteArmed = false;
let deleteTimer = null;
let searchDebounceTimer = null;
const summaryLangPrefs = {};

const filters = {
  group: 'all',
  type: 'all',
  search: '',
  maxAge: 'all',
  category: 'none',
  maxSeverity: 'low',
  excludeTag: 'none',
  watchStatus: 'all'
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

function setActiveSection(section) {
  activeSection = section;
  const sections = ['landing', 'home', 'watchlist', 'leaderboard'];
  for (const s of sections) {
    const el = document.getElementById(`${s}-view`);
    if (el) el.hidden = s !== section;
  }
  document.querySelectorAll('.primary-nav [data-section], #mobile-thumb-nav [data-section]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.section === section);
  });

  if (section === 'home') {
    renderFilteredView(true);
  } else if (section === 'watchlist') {
    renderWatchlistView(catalog, enrichedItems, activeWatchlistTab);
  } else if (section === 'leaderboard') {
    renderLeaderboardView(catalog);
  } else {
    renderHeroMetrics(catalog);
    renderLandingTop3(enrichedItems, catalog, activeTop3Format);
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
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
  document.querySelectorAll('.group-tabs .nav-tab').forEach((tab) =>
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
  const wsSelect = document.getElementById('filter-watch-status');
  if (wsSelect) wsSelect.value = filters.watchStatus;
  syncQuickPills();
}

function getGuestLang() {
  try { return localStorage.getItem('andromeda_guest_lang') || 'en'; } catch { return 'en'; }
}

function setGuestLang(lang) {
  try { localStorage.setItem('andromeda_guest_lang', lang); } catch { /* ignore */ }
}

function applyAccountEnvironment(applyDefaults = true) {
  const account = getActiveAccount(catalog);
  const settings = account?.settings || DEFAULT_SETTINGS;
  const lang = account ? (settings.language || 'en') : getGuestLang();

  document.documentElement.dataset.theme = settings.theme || 'cosmos';
  setLanguage(lang);
  populateStaticControls();
  renderLangToggle();
  renderAccountButton(account);

  if (applyDefaults) {
    Object.assign(filters, {
      group: settings.defaults?.group || 'all',
      type: 'all',
      search: '',
      maxAge: settings.defaults?.maxAge || 'all',
      category: settings.defaults?.category || 'none',
      maxSeverity: settings.defaults?.maxSeverity || 'low',
      excludeTag: settings.defaults?.excludeTag || 'none',
      watchStatus: 'all'
    });
  }
  syncFilterControls();
}

function rebuildEnriched() {
  enrichedItems = catalog.media.map((raw) => {
    const agg = aggregateMedia(raw);
    agg._searchBlob = buildSearchBlob(agg);
    return agg;
  });
  updateExcludeTagOptions(enrichedItems, filters.excludeTag);
  renderHeroMetrics(catalog);
  renderAccountButton(getActiveAccount(catalog));
}

function renderFilteredView(resetPage = true) {
  syncQuickPills();
  filteredItems = filterCatalog(enrichedItems, filters, getTrackingMap(catalog));
  renderedCount = resetPage
    ? Math.min(PAGE_SIZE, filteredItems.length)
    : Math.min(Math.max(renderedCount, PAGE_SIZE), filteredItems.length);
  renderCatalog(
    filteredItems.slice(0, renderedCount),
    filteredItems.length,
    enrichedItems.length,
    viewMode,
    summaryLangPrefs,
    catalog
  );
}

function renderActiveView(resetPage = false) {
  renderHeroMetrics(catalog);
  if (activeSection === 'landing') {
    renderLandingTop3(enrichedItems, catalog, activeTop3Format);
  } else if (activeSection === 'home') {
    renderFilteredView(resetPage);
  } else if (activeSection === 'watchlist') {
    renderWatchlistView(catalog, enrichedItems, activeWatchlistTab);
  } else if (activeSection === 'leaderboard') {
    renderLeaderboardView(catalog);
  }
}

function loadMoreItems() {
  if (renderedCount >= filteredItems.length) return;
  const nextEnd = Math.min(renderedCount + PAGE_SIZE, filteredItems.length);
  const slice = filteredItems.slice(renderedCount, nextEnd);
  renderedCount = nextEnd;
  appendCatalogItems(slice, renderedCount, filteredItems.length, viewMode, summaryLangPrefs, catalog);
}

function refreshAll(resetPage = false) {
  rebuildEnriched();
  renderActiveView(resetPage);
}

function applyTrackingPatch(mediaId, patch, toastOverride = null, reopenDetail = false) {
  const item = enrichedItems.find((m) => m.id === mediaId);
  if (!item) return;

  const { catalog: nextCatalog, autoStatusReason } = updateTrackingEntry(catalog, mediaId, item.mediaType, patch);
  catalog = nextCatalog;
  renderActiveView(false);

  if (reopenDetail) {
    renderDetailDialog(item, catalog, getActiveAccount(catalog), summaryLangPrefs[item.id]);
  }

  if (autoStatusReason === 'completed') {
    showToast(t('toastAutoCompleted'));
  } else if (autoStatusReason === 'watching') {
    showToast(t('toastAutoWatching'));
  } else if (toastOverride) {
    showToast(toastOverride);
  }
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
  for (const code of ['en', 'ar', 'fr', 'es', 'tr', 'ja']) {
    const el = document.getElementById(`input-summary-${code}`);
    const val = el ? el.value.trim() : '';
    if (val) summary[code] = val;
  }
  const extraCode = document.getElementById('input-summary-extra-lang').value.trim().toLowerCase();
  const extraText = document.getElementById('input-summary-extra-text').value.trim();
  if (extraCode && extraText) summary[extraCode] = extraText;
  return summary;
}


const TUTORIAL_STEPS = [
  { titleKey: 'tutStep1Title', bodyKey: 'tutStep1Body' },
  { titleKey: 'tutStep2Title', bodyKey: 'tutStep2Body' },
  { titleKey: 'tutStep3Title', bodyKey: 'tutStep3Body' },
  { titleKey: 'tutStep4Title', bodyKey: 'tutStep4Body' }
];

function renderTutorialStep() {
  const step = TUTORIAL_STEPS[tutorialStep] || TUTORIAL_STEPS[0];
  const badge = document.getElementById('tutorial-step-badge');
  const titleEl = document.getElementById('tutorial-step-title');
  const bodyEl = document.getElementById('tutorial-step-body');
  const dotsEl = document.getElementById('tutorial-dots');
  const backBtn = document.getElementById('btn-tutorial-back');
  const nextBtn = document.getElementById('btn-tutorial-next');

  if (badge) badge.textContent = `0${tutorialStep + 1} / 0${TUTORIAL_STEPS.length}`;
  if (titleEl) titleEl.textContent = t(step.titleKey);
  if (bodyEl) bodyEl.textContent = t(step.bodyKey);
  if (dotsEl) {
    dotsEl.innerHTML = TUTORIAL_STEPS.map((_, idx) =>
      `<span class="tutorial-dot ${idx === tutorialStep ? 'is-active' : ''}"></span>`
    ).join('');
  }
  if (backBtn) backBtn.disabled = tutorialStep === 0;
  if (nextBtn) {
    nextBtn.textContent = t(tutorialStep === TUTORIAL_STEPS.length - 1 ? 'tutorialDone' : 'tutorialNext');
  }
}

function markTutorialDone() {
  const acct = getActiveAccount(catalog);
  const key = acct ? `andromeda_tutorial_done_${acct.handle}` : 'andromeda_tutorial_done_guest';
  try { localStorage.setItem(key, '1'); } catch { /* ignore */ }
}

function openTutorial(force = false) {
  const dlg = document.getElementById('tutorial-dialog');
  if (!dlg) return;
  const acct = getActiveAccount(catalog);
  if (!force) {
    if (!acct) return;
    try {
      if (localStorage.getItem(`andromeda_tutorial_done_${acct.handle}`) === '1') return;
    } catch { /* ignore */ }
  }
  tutorialStep = 0;
  renderTutorialStep();
  if (!dlg.open) dlg.showModal();
}

function bindEvents() {
  document.getElementById('btn-brand-landing').addEventListener('click', () => {
    setActiveSection('landing');
  });

  // Mobile Bottom Thumb Navigation
  const thumbNav = document.getElementById('mobile-thumb-nav');
  if (thumbNav) {
    thumbNav.addEventListener('click', (e) => {
      const addBtn = e.target.closest('#btn-mobile-add');
      if (addBtn) {
        openSubmissionDialog(null);
        return;
      }
      const btn = e.target.closest('[data-section]');
      if (btn) setActiveSection(btn.dataset.section);
    });
  }

  // Landing Top-3 showcase tabs & card clicks
  const top3Tabs = document.getElementById('landing-top3-tabs');
  if (top3Tabs) {
    top3Tabs.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-top3-format]');
      if (!tab) return;
      activeTop3Format = tab.dataset.top3Format;
      renderLandingTop3(enrichedItems, catalog, activeTop3Format);
    });
  }

  const top3Grid = document.getElementById('landing-top3-grid');
  if (top3Grid) {
    top3Grid.addEventListener('click', (e) => {
      const card = e.target.closest('[data-open-detail]');
      if (!card) return;
      const item = enrichedItems.find((m) => m.id === card.dataset.openDetail);
      if (item) openDetailForItem(item);
    });
  }

  // Tutorial modal navigation & replay button
  const replayTut = document.getElementById('btn-replay-tutorial');
  if (replayTut) {
    replayTut.addEventListener('click', () => {
      document.getElementById('account-dialog')?.close();
      openTutorial(true);
    });
  }
  const tutSkip = document.getElementById('btn-tutorial-skip');
  if (tutSkip) {
    tutSkip.addEventListener('click', () => {
      markTutorialDone();
      document.getElementById('tutorial-dialog')?.close();
    });
  }
  const tutBack = document.getElementById('btn-tutorial-back');
  if (tutBack) {
    tutBack.addEventListener('click', () => {
      if (tutorialStep > 0) {
        tutorialStep -= 1;
        renderTutorialStep();
      }
    });
  }
  const tutNext = document.getElementById('btn-tutorial-next');
  if (tutNext) {
    tutNext.addEventListener('click', () => {
      if (tutorialStep < TUTORIAL_STEPS.length - 1) {
        tutorialStep += 1;
        renderTutorialStep();
      } else {
        markTutorialDone();
        document.getElementById('tutorial-dialog')?.close();
      }
    });
  }

  document.querySelector('.primary-nav').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-section]');
    if (!btn) return;
    setActiveSection(btn.dataset.section);
  });

  document.getElementById('btn-landing-explore').addEventListener('click', () => {
    filters.search = '';
    filters.group = 'all';
    filters.type = 'all';
    syncFilterControls();
    setActiveSection('home');
  });

  document.getElementById('landing-search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = document.getElementById('landing-search-input').value.trim();
    filters.search = q;
    syncFilterControls();
    setActiveSection('home');
  });

  document.addEventListener('click', (e) => {
    const jumpSection = e.target.closest('[data-jump-section]');
    if (jumpSection) {
      setActiveSection(jumpSection.dataset.jumpSection);
      return;
    }
    const jumpGroup = e.target.closest('[data-jump-group]');
    if (jumpGroup) {
      filters.group = jumpGroup.dataset.jumpGroup;
      filters.type = 'all';
      syncFilterControls();
      setActiveSection('home');
    }
  });

  document.getElementById('lang-select').addEventListener('change', (e) => {
    const nextLang = e.target.value;
    for (const k of Object.keys(summaryLangPrefs)) delete summaryLangPrefs[k];
    const active = getActiveAccount(catalog);
    if (active) {
      const nextSettings = { ...(active.settings || DEFAULT_SETTINGS), language: nextLang };
      catalog = updateAccountSettings(catalog, active.handle, nextSettings);
    } else {
      setGuestLang(nextLang);
    }
    applyAccountEnvironment(false);
    updateExcludeTagOptions(enrichedItems, filters.excludeTag);
    if (document.getElementById('tutorial-dialog')?.open) renderTutorialStep();
    renderActiveView(false);
  });

  document.querySelector('.group-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('.nav-tab');
    if (!tab) return;
    filters.group = tab.dataset.group;
    filters.type = 'all';
    syncFilterControls();
    renderFilteredView(true);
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
    renderFilteredView(true);
  });

  document.querySelector('.view-toggle').addEventListener('click', (e) => {
    const btn = e.target.closest('.view-btn');
    if (!btn) return;
    viewMode = btn.dataset.view;
    document.querySelectorAll('.view-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
    renderFilteredView(false);
  });

  document.getElementById('filter-search').addEventListener('input', (e) => {
    filters.search = e.target.value;
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => renderFilteredView(true), 140);
  });

  document.getElementById('filter-type').addEventListener('change', (e) => {
    filters.type = e.target.value;
    renderFilteredView(true);
  });

  document.getElementById('filter-age').addEventListener('change', (e) => {
    filters.maxAge = e.target.value;
    renderFilteredView(true);
  });

  document.getElementById('filter-category').addEventListener('change', (e) => {
    filters.category = e.target.value;
    document.getElementById('filter-max-severity').disabled = filters.category === 'none';
    renderFilteredView(true);
  });

  document.getElementById('filter-max-severity').addEventListener('change', (e) => {
    filters.maxSeverity = e.target.value;
    renderFilteredView(true);
  });

  document.getElementById('filter-exclude-tag').addEventListener('change', (e) => {
    filters.excludeTag = e.target.value;
    renderFilteredView(true);
  });

  document.getElementById('filter-watch-status').addEventListener('change', (e) => {
    filters.watchStatus = e.target.value;
    renderFilteredView(true);
  });

  document.getElementById('btn-apply-defaults').addEventListener('click', () => {
    applyAccountEnvironment(true);
    renderFilteredView(true);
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
      excludeTag: 'none',
      watchStatus: 'all'
    });
    syncFilterControls();
    renderFilteredView(true);
  });

  document.getElementById('btn-load-more').addEventListener('click', loadMoreItems);

  // Catalog cards & table interactions
  for (const containerId of ['catalog-body', 'cards-container']) {
    document.getElementById(containerId).addEventListener('click', (e) => {
      const quickTrack = e.target.closest('[data-quick-track]');
      if (quickTrack) {
        applyTrackingPatch(quickTrack.dataset.quickTrack, { status: 'watching' }, t('toastTrackingUpdated'), false);
        return;
      }
      const langBtn = e.target.closest('[data-summary-lang]');
      if (langBtn) {
        const itemId = langBtn.dataset.summaryItem;
        const lang = langBtn.dataset.summaryLang;
        summaryLangPrefs[itemId] = lang;
        const item = enrichedItems.find((m) => m.id === itemId);
        if (item) updateCardSummary(item, lang);
        return;
      }
      const btn = e.target.closest('[data-open-detail]');
      if (!btn) return;
      const item = enrichedItems.find((m) => m.id === btn.dataset.openDetail);
      if (item) renderDetailDialog(item, catalog, getActiveAccount(catalog), summaryLangPrefs[item.id]);
    });
  }

  // Watchlist tabs & inline controls
  document.getElementById('watchlist-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-watchlist-tab]');
    if (!tab) return;
    activeWatchlistTab = tab.dataset.watchlistTab;
    renderWatchlistView(catalog, enrichedItems, activeWatchlistTab);
  });

  document.getElementById('watchlist-container').addEventListener('click', (e) => {
    const stepBtn = e.target.closest('[data-wl-step]');
    if (stepBtn) {
      const mediaId = stepBtn.dataset.mediaId;
      const delta = parseInt(stepBtn.dataset.wlStep, 10);
      const cur = getTrackingEntry(catalog, mediaId)?.progress || 0;
      applyTrackingPatch(mediaId, { progress: Math.max(0, cur + delta) }, null, false);
      return;
    }
    const starBtn = e.target.closest('[data-rate-star]');
    if (starBtn) {
      const mediaId = starBtn.dataset.mediaId;
      const clicked = parseInt(starBtn.dataset.rateStar, 10);
      const cur = getTrackingEntry(catalog, mediaId)?.rating || 0;
      applyTrackingPatch(mediaId, { rating: cur === clicked ? 0 : clicked }, t('toastRatingSaved'), false);
      return;
    }
    const openBtn = e.target.closest('[data-open-detail]');
    if (openBtn) {
      const item = enrichedItems.find((m) => m.id === openBtn.dataset.openDetail);
      if (item) renderDetailDialog(item, catalog, getActiveAccount(catalog), summaryLangPrefs[item.id]);
    }
  });

  document.getElementById('watchlist-container').addEventListener('change', (e) => {
    const sel = e.target.closest('[data-wl-status]');
    if (!sel) return;
    applyTrackingPatch(sel.dataset.wlStatus, { status: sel.value }, t('toastTrackingUpdated'), false);
  });

  // Detail dialog interactions (tracking, progress, stars, private notes, summary lang, honesty votes)
  const detailBody = document.getElementById('detail-body');

  detailBody.addEventListener('click', (e) => {
    const stepBtn = e.target.closest('[data-detail-step]');
    if (stepBtn) {
      const mediaId = stepBtn.dataset.mediaId;
      const delta = parseInt(stepBtn.dataset.detailStep, 10);
      const cur = parseInt(document.getElementById('detail-progress-input')?.value, 10) || 0;
      const total = parseInt(document.getElementById('detail-total-input')?.value, 10) || 0;
      applyTrackingPatch(mediaId, { progress: Math.max(0, cur + delta), totalUnits: total }, null, true);
      return;
    }
    const starBtn = e.target.closest('[data-rate-star]');
    if (starBtn) {
      const mediaId = starBtn.dataset.mediaId;
      const clicked = parseInt(starBtn.dataset.rateStar, 10);
      const cur = getTrackingEntry(catalog, mediaId)?.rating || 0;
      applyTrackingPatch(mediaId, { rating: cur === clicked ? 0 : clicked }, t('toastRatingSaved'), true);
      return;
    }
    const saveNoteBtn = e.target.closest('[data-save-note]');
    if (saveNoteBtn) {
      const mediaId = saveNoteBtn.dataset.saveNote;
      const note = document.getElementById('detail-personal-note')?.value || '';
      applyTrackingPatch(mediaId, { note }, t('toastNoteSaved'), true);
      return;
    }
    const langBtn = e.target.closest('[data-summary-lang]');
    if (langBtn) {
      const itemId = langBtn.dataset.summaryItem;
      const lang = langBtn.dataset.summaryLang;
      summaryLangPrefs[itemId] = lang;
      const item = enrichedItems.find((m) => m.id === itemId);
      if (item) {
        renderDetailDialog(item, catalog, getActiveAccount(catalog), lang);
        updateCardSummary(item, lang);
      }
      return;
    }
    const btn = e.target.closest('[data-vote]');
    if (!btn || btn.disabled) return;
    const active = getActiveAccount(catalog);
    if (!active) return;

    catalog = castHonestyVote(catalog, btn.dataset.mediaId, btn.dataset.subId, active.handle, btn.dataset.vote);
    refreshAll(false);
    const updated = enrichedItems.find((m) => m.id === btn.dataset.mediaId);
    if (updated) renderDetailDialog(updated, catalog, getActiveAccount(catalog), summaryLangPrefs[updated.id]);
  });

  detailBody.addEventListener('change', (e) => {
    const statusSel = e.target.closest('[data-detail-status]');
    if (statusSel) {
      applyTrackingPatch(statusSel.dataset.detailStatus, { status: statusSel.value }, t('toastTrackingUpdated'), true);
      return;
    }
    const progInput = e.target.closest('[data-detail-progress]');
    if (progInput) {
      const mediaId = progInput.dataset.detailProgress;
      const total = parseInt(document.getElementById('detail-total-input')?.value, 10) || 0;
      applyTrackingPatch(mediaId, { progress: parseInt(progInput.value, 10) || 0, totalUnits: total }, null, true);
      return;
    }
    const totalInput = e.target.closest('[data-detail-total]');
    if (totalInput) {
      const mediaId = totalInput.dataset.detailTotal;
      const progress = parseInt(document.getElementById('detail-progress-input')?.value, 10) || 0;
      applyTrackingPatch(mediaId, { progress, totalUnits: parseInt(totalInput.value, 10) || 0 }, null, true);
    }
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

  document.getElementById('btn-sign-out').addEventListener('click', () => {
    disarmDelete();
    catalog = signOut(catalog);
    applyAccountEnvironment(true);
    refreshAll(true);
    document.getElementById('account-dialog').close();
    showToast(t('toastSignedOut'));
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
    refreshAll(true);
    document.getElementById('account-dialog').close();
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

    for (const k of Object.keys(summaryLangPrefs)) delete summaryLangPrefs[k];
    catalog = updateAccountSettings(catalog, active.handle, settings);
    applyAccountEnvironment(true);
    refreshAll(true);
    document.getElementById('account-dialog').close();
    showToast(t('toastSettings'));
  });

  document.getElementById('btn-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(catalog, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'andromeda-catalog.json';
    a.click();
    URL.revokeObjectURL(url);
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
      refreshAll(false);
      document.getElementById('submit-dialog').close();
      const updated = enrichedItems.find((m) => m.id === targetId);
      if (updated) renderDetailDialog(updated, catalog, getActiveAccount(catalog), summaryLangPrefs[updated.id]);
      showToast(t('toastSaved'));
      return;
    }

    const title = document.getElementById('input-title').value.trim();
    const year = parseInt(document.getElementById('input-year').value, 10);
    const mediaType = document.getElementById('input-media-type').value;
    const ageRating = document.getElementById('input-age-rating').value;
    const summary = readSummaryMapFromForm();
    if (!summary.en) {
      showToast('English description is required.');
      return;
    }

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

    refreshAll(true);
    document.getElementById('submit-dialog').close();
    showToast(t('toastSaved'));
  });
}

async function init() {
  initSkeinCanvas('skein-canvas');
  populateStaticControls();
  updateTypeFilterOptions('all', 'all');
  bindEvents();

  try {
    catalog = await loadCatalog();
    applyAccountEnvironment(true);
    rebuildEnriched();
    setActiveSection('landing');
    openTutorial(false);
  } catch (err) {
    setActiveSection('home');
    document.getElementById('empty-state').hidden = false;
    document.getElementById('empty-state').textContent =
      `Could not load Andromeda catalog (${err.message}).`;
  }
}

init();
