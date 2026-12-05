import {
  CATEGORIES,
  DEFAULT_SETTINGS,
  EXCLUDE_PRESETS,
  FORMAT_UNIT_DEFAULTS,
  MEDIA_TYPES,
  SENSITIVITY_TAGS,
  SEVERITY_LEVELS,
  WATCH_STATUSES
} from './constants.js';
import { getCommunityStats, getHonestyStats, getStarStats, getTrustedLeaderboard } from './aggregator.js';
import { getTrackingMap } from './storage.js';
import { ageLabel, formatLabel, getLanguage, groupLabel, severityLabel, t, tagLabel } from './i18n.js';

let toastTimer = null;

export function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2400);
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isOwnerAccount(account) {
  return Boolean(account && (account.role === 'owner' || account.protected || account.handle === 'Creator/Owner'));
}

export function statusLabel(status) {
  const map = {
    watching: 'statusWatching',
    completed: 'statusCompleted',
    'on-hold': 'statusOnHold',
    dropped: 'statusDropped',
    none: 'statusNone'
  };
  return t(map[status] || 'statusNone');
}

export function unitLabelForFormat(mediaType) {
  const def = FORMAT_UNIT_DEFAULTS[mediaType] || { unitKey: 'unitEpisodes', defaultTotal: 12 };
  return t(def.unitKey);
}

export function normalizeSummaryMap(summary) {
  if (!summary) return {};
  if (typeof summary === 'string') return summary.trim() ? { en: summary.trim() } : {};
  const map = {};
  for (const [lang, text] of Object.entries(summary)) {
    if (text && String(text).trim()) map[lang.toLowerCase()] = String(text).trim();
  }
  return map;
}

export function resolveSummary(summary, preferredLang) {
  const map = normalizeSummaryMap(summary);
  const langs = Object.keys(map);
  if (!langs.length) return { lang: null, text: '', langs: [] };
  const uiLang = (document.documentElement.lang || 'en').toLowerCase();
  const chosen = (preferredLang && map[preferredLang])
    ? preferredLang
    : (map[uiLang] ? uiLang : langs[0]);
  return { lang: chosen, text: map[chosen], langs };
}

function renderSummaryBlock(item, preferredLang) {
  const { lang, text, langs } = resolveSummary(item.summary, preferredLang);
  if (!text) return '';
  const dirAttr = lang === 'ar' ? ' dir="rtl"' : ' dir="ltr"';
  const pills = langs.length
    ? `<div class="lang-pills">${langs
        .map(
          (code) => `<button type="button" class="lang-pill ${code === lang ? 'is-active' : ''}" data-summary-item="${escapeHtml(item.id)}" data-summary-lang="${escapeHtml(code)}">${escapeHtml(code)}</button>`
        )
        .join('')}</div>`
    : '';
  return `<div class="summary-block"><p class="muted"${dirAttr}>${escapeHtml(text)}</p>${pills}</div>`;
}

function formatCount(count, approximate, fallback = '') {
  if (count === null || count === undefined) return fallback;
  const prefix = approximate && count > 0 ? '~' : '';
  const unit = count === 1 ? t('sceneSingular') : t('scenePlural');
  return `${prefix}${count} ${unit}`;
}

function renderSeverityMeter(severity, rank) {
  if (rank < 0) return '';
  const filled = rank === 0 ? 1 : rank + 1;
  return `<div class="sev-meter" aria-hidden="true">${[0, 1, 2, 3]
    .map((i) => `<span class="sev-seg ${i < filled ? `on-${severity}` : ''}"></span>`)
    .join('')}</div>`;
}

function renderSeverityCell(cat) {
  const countText = formatCount(cat.avgCount, cat.hasApproximate);
  return `
    <span class="badge sev-${cat.severity}">${escapeHtml(severityLabel(cat.severity))}</span>
    ${renderSeverityMeter(cat.severity, cat.severityRank)}
    ${countText ? `<span class="count-sub">${escapeHtml(countText)}</span>` : ''}
  `;
}

function renderHonestyBadge(account) {
  const stats = getHonestyStats(account);
  const text = stats.rate === null ? t('honestyUnrated') : `${stats.rate}% ${t('honestyLabel')}`;
  const cls = isOwnerAccount(account) ? 'owner-badge' : `honesty-${stats.tier}`;
  return `<span class="badge ${cls}">${escapeHtml(text)}</span>`;
}

function renderStarControl(mediaId, currentRating, compact = false) {
  return `
    <div class="star-picker ${compact ? 'is-compact' : ''}" role="group" aria-label="${escapeHtml(t('starRatingHeading'))}">
      ${[1, 2, 3, 4, 5].map((star) => `
        <button
          type="button"
          class="star-btn ${star <= currentRating ? 'is-filled' : ''}"
          data-rate-star="${star}"
          data-media-id="${escapeHtml(mediaId)}"
          aria-label="${star} / 5"
          title="${star} / 5"
        >★</button>
      `).join('')}
    </div>
  `;
}

export function renderHeroMetrics(catalog) {
  const stats = getCommunityStats(catalog);
  const trackingMap = getTrackingMap(catalog);
  const trackedCount = Object.values(trackingMap).filter((e) => e.status && e.status !== 'none').length;

  const titlesEl = document.getElementById('stat-titles');
  const reportsEl = document.getElementById('stat-reports');
  const honestyEl = document.getElementById('stat-honesty');
  const trackedEl = document.getElementById('stat-tracked');

  if (titlesEl) titlesEl.textContent = stats.titles;
  if (reportsEl) reportsEl.textContent = stats.reports;
  if (honestyEl) honestyEl.textContent = stats.avgHonesty;
  if (trackedEl) trackedEl.textContent = trackedCount;
}

export function renderLangToggle() {
  const select = document.getElementById('lang-select');
  if (select) select.value = getLanguage();
}

export function renderAccountButton(account) {
  const btn = document.getElementById('btn-open-account');
  const loginLink = document.getElementById('link-auth-login');
  const signupLink = document.getElementById('link-auth-signup');
  const signedIn = Boolean(account);

  btn.hidden = !signedIn;
  if (loginLink) loginLink.hidden = signedIn;
  if (signupLink) signupLink.hidden = signedIn;

  btn.classList.toggle('btn-owner-account', isOwnerAccount(account));
  if (!account) return;
  const label = isOwnerAccount(account) ? t('ownerBadge') : `@${account.handle}`;
  btn.innerHTML = `<span>${escapeHtml(label)}</span> ${renderHonestyBadge(account)}`;
}

export function populateStaticControls() {
  const filterCat = document.getElementById('filter-category');
  const defaultCat = document.getElementById('setting-default-category');
  const prevFilterCat = filterCat.value || 'none';
  const prevDefaultCat = defaultCat.value || 'none';

  const catOptions = `<option value="none">${escapeHtml(t('noLimit'))}</option>` +
    CATEGORIES.map((cat) => `<option value="${cat.key}">${escapeHtml(t(`cat_${cat.key}`))}</option>`).join('');
  filterCat.innerHTML = catOptions;
  defaultCat.innerHTML = catOptions;
  filterCat.value = prevFilterCat;
  defaultCat.value = prevDefaultCat;

  const inputType = document.getElementById('input-media-type');
  const prevInputType = inputType.value || MEDIA_TYPES[0].value;
  inputType.innerHTML = MEDIA_TYPES.map(
    (mt) => `<option value="${mt.value}">${escapeHtml(formatLabel(mt.value))} (${escapeHtml(groupLabel(mt.group))})</option>`
  ).join('');
  inputType.value = prevInputType;

  const catInputs = document.getElementById('category-inputs');
  catInputs.innerHTML = CATEGORIES.map(
    (cat) => `
      <div class="category-row">
        <span class="category-name">${escapeHtml(t(`cat_${cat.key}`))}</span>
        <select data-cat-severity="${cat.key}" aria-label="${escapeHtml(t(`cat_${cat.key}`))}">
          <option value="">${escapeHtml(t('sevOptional'))}</option>
          ${SEVERITY_LEVELS.map((lvl) => `<option value="${lvl}">${escapeHtml(severityLabel(lvl))}</option>`).join('')}
        </select>
        <input type="number" min="0" placeholder="${escapeHtml(t('placeholderCount'))}" data-cat-count="${cat.key}">
        <label class="checkbox-inline">
          <input type="checkbox" data-cat-approx="${cat.key}">
          ${escapeHtml(t('labelApprox'))}
        </label>
        <input type="text" placeholder="${escapeHtml(t('placeholderNote'))}" data-cat-note="${cat.key}">
      </div>
    `
  ).join('');

  const tagBoxes = document.getElementById('tag-checkboxes');
  tagBoxes.innerHTML = SENSITIVITY_TAGS.map(
    (tag) => `
      <label class="tag-option">
        <input type="checkbox" name="sensitivity-tag" value="${tag.value}">
        <span>${escapeHtml(tagLabel(tag.value))}</span>
      </label>
    `
  ).join('');
}

export function updateTypeFilterOptions(group, selectedType) {
  const select = document.getElementById('filter-type');
  const types = group === 'all' ? MEDIA_TYPES : MEDIA_TYPES.filter((mt) => mt.group === group);
  select.innerHTML =
    `<option value="all">${escapeHtml(t('allFormats'))}</option>` +
    types.map((mt) => `<option value="${mt.value}">${escapeHtml(formatLabel(mt.value))}</option>`).join('');
  select.value = types.some((mt) => mt.value === selectedType) ? selectedType : 'all';
}

export function updateExcludeTagOptions(allItems, selectedValue) {
  const presetValues = new Set(SENSITIVITY_TAGS.map((tag) => tag.value));
  const extraTags = new Set();
  for (const item of allItems) {
    for (const tag of item.aggregated.tags) {
      if (!presetValues.has(tag)) extraTags.add(tag);
    }
  }

  const options = [
    `<option value="none">${escapeHtml(t('noTagExclusion'))}</option>`,
    `<optgroup label="${escapeHtml(t('optGroupPresets'))}">`,
    ...EXCLUDE_PRESETS.map((p) => `<option value="${p.value}">${escapeHtml(tagLabel(p.value))}</option>`),
    '</optgroup>',
    `<optgroup label="${escapeHtml(t('optGroupStandard'))}">`,
    ...SENSITIVITY_TAGS.map((tag) => `<option value="${tag.value}">${escapeHtml(tagLabel(tag.value))}</option>`),
    '</optgroup>'
  ];

  if (extraTags.size) {
    options.push(
      `<optgroup label="${escapeHtml(t('optGroupCustom'))}">`,
      ...[...extraTags].sort().map((tag) => `<option value="${escapeHtml(tag)}">${escapeHtml(tagLabel(tag))}</option>`),
      '</optgroup>'
    );
  }

  const html = options.join('');
  for (const id of ['filter-exclude-tag', 'setting-default-exclude']) {
    const select = document.getElementById(id);
    const prev = id === 'filter-exclude-tag' ? selectedValue : select.value;
    select.innerHTML = html;
    if ([...select.options].some((o) => o.value === prev)) select.value = prev;
  }
}

function renderCardHtml(item, preferredLang, trackingEntry, starStats) {
  const typeLabel = formatLabel(item.mediaType);
  const cats = item.aggregated.categories;
  const tagsHtml = item.aggregated.tags.length
    ? item.aggregated.tags.map((tag) => `<span class="tag-chip">${escapeHtml(tagLabel(tag))}</span>`).join('')
    : '<span class="muted">—</span>';

  const status = trackingEntry?.status && trackingEntry.status !== 'none' ? trackingEntry.status : null;
  const statusPill = status
    ? `<span class="badge status-badge status-${escapeHtml(status)}">${escapeHtml(statusLabel(status))}</span>`
    : '';
  const starBadge = starStats?.avg
    ? `<span class="star-pill" title="${escapeHtml(t('communityRating'))}">★ ${starStats.avg}</span>`
    : '';

  return `
    <article class="media-card" data-card-id="${escapeHtml(item.id)}">
      <div class="card-head">
        <div>
          <button type="button" class="title-btn" dir="ltr" data-open-detail="${escapeHtml(item.id)}">
            ${escapeHtml(item.title)}
          </button>
          <div class="card-meta-row">
            <span>${escapeHtml(typeLabel)}</span>
            <span>·</span>
            <span>${escapeHtml(item.year)}</span>
            <span>·</span>
            <span>${item.aggregated.submissionCount} ${escapeHtml(t('colReports'))}</span>
            ${starBadge}
          </div>
        </div>
        <div class="card-head-badges">
          ${statusPill}
          <span class="age-badge">${escapeHtml(ageLabel(item.ageRating))}</span>
        </div>
      </div>
      ${renderSummaryBlock(item, preferredLang)}
      <div class="card-cats">
        ${CATEGORIES.map((c) => {
          const agg = cats[c.key];
          const countText = formatCount(agg.avgCount, agg.hasApproximate);
          return `
            <div class="card-cat-cell">
              <span class="card-cat-label">${escapeHtml(t(`cat_${c.key}`))}</span>
              <span class="badge sev-${agg.severity}">${escapeHtml(severityLabel(agg.severity))}</span>
              ${renderSeverityMeter(agg.severity, agg.severityRank)}
              ${countText ? `<span class="count-sub">${escapeHtml(countText)}</span>` : ''}
            </div>
          `;
        }).join('')}
      </div>
      <div class="card-footer">
        <div class="tag-list">${tagsHtml}</div>
        <div class="card-footer-actions">
          ${!status ? `<button type="button" class="btn btn-ghost btn-sm" data-quick-track="${escapeHtml(item.id)}">${escapeHtml(t('btnAddToList'))}</button>` : ''}
          <button type="button" class="btn btn-sm" data-open-detail="${escapeHtml(item.id)}">${escapeHtml(t('btnDetails'))}</button>
        </div>
      </div>
    </article>
  `;
}

function renderRowHtml(item, preferredLang, trackingEntry, starStats) {
  const typeLabel = formatLabel(item.mediaType);
  const cats = item.aggregated.categories;
  const { text: summaryText, lang: summaryLang } = resolveSummary(item.summary, preferredLang);
  const dirAttr = summaryLang === 'ar' ? ' dir="rtl"' : ' dir="ltr"';
  const tagsHtml = item.aggregated.tags.length
    ? item.aggregated.tags.map((tag) => `<span class="tag-chip">${escapeHtml(tagLabel(tag))}</span>`).join('')
    : '<span class="muted">—</span>';

  const status = trackingEntry?.status && trackingEntry.status !== 'none' ? trackingEntry.status : null;
  const statusPill = status
    ? ` <span class="badge status-badge status-${escapeHtml(status)}">${escapeHtml(statusLabel(status))}</span>`
    : '';
  const starText = starStats?.avg ? ` <span class="star-pill">★ ${starStats.avg}</span>` : '';

  return `
    <tr data-row-id="${escapeHtml(item.id)}">
      <td class="title-cell">
        <button type="button" class="title-btn" dir="ltr" data-open-detail="${escapeHtml(item.id)}">
          ${escapeHtml(item.title)}
        </button>
        <span class="title-year">${escapeHtml(item.year)}</span>${statusPill}${starText}
        ${summaryText ? `<div class="title-summary"${dirAttr}>${escapeHtml(summaryText)}</div>` : ''}
      </td>
      <td class="type-label">${escapeHtml(typeLabel)}</td>
      <td><span class="age-badge">${escapeHtml(ageLabel(item.ageRating))}</span></td>
      ${CATEGORIES.map((c) => `<td>${renderSeverityCell(cats[c.key])}</td>`).join('')}
      <td><div class="tag-list">${tagsHtml}</div></td>
      <td class="reports-cell">${item.aggregated.submissionCount}</td>
    </tr>
  `;
}

function updateLoadMoreBar(shownCount, matchedCount) {
  const bar = document.getElementById('load-more-bar');
  const status = document.getElementById('load-more-status');
  const btn = document.getElementById('btn-load-more');
  if (!bar) return;
  const remaining = matchedCount - shownCount;
  if (remaining <= 0) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  if (status) status.textContent = `${shownCount} / ${matchedCount}`;
  if (btn) btn.textContent = `+ ${t('btnLoadMore')} (${Math.min(36, remaining)})`;
}

export function updateCardSummary(item, preferredLang) {
  const card = document.querySelector(`[data-card-id="${CSS.escape(item.id)}"]`);
  if (card) {
    const oldBlock = card.querySelector('.summary-block');
    if (oldBlock) oldBlock.outerHTML = renderSummaryBlock(item, preferredLang);
  }
  const row = document.querySelector(`[data-row-id="${CSS.escape(item.id)}"]`);
  if (row) {
    const sumEl = row.querySelector('.title-summary');
    const { text, lang } = resolveSummary(item.summary, preferredLang);
    if (sumEl && text) {
      sumEl.dir = lang === 'ar' ? 'rtl' : 'ltr';
      sumEl.textContent = text;
    }
  }
}

export function renderCatalog(slice, matchedCount, totalCount, viewMode, summaryLangPrefs = {}, catalog = null) {
  const tbody = document.getElementById('catalog-body');
  const emptyState = document.getElementById('empty-state');
  const tableContainer = document.getElementById('table-container');
  const cardsContainer = document.getElementById('cards-container');
  const countEl = document.getElementById('results-count');
  const trackingMap = catalog ? getTrackingMap(catalog) : {};

  countEl.textContent = matchedCount === totalCount
    ? `${totalCount}`
    : `${matchedCount} / ${totalCount}`;

  cardsContainer.hidden = viewMode !== 'cards';
  tableContainer.hidden = viewMode !== 'list';

  if (!slice.length) {
    tbody.innerHTML = '';
    cardsContainer.innerHTML = `<p class="empty-state">${escapeHtml(t('emptyState'))}</p>`;
    emptyState.hidden = false;
    updateLoadMoreBar(0, 0);
    return;
  }

  emptyState.hidden = true;

  if (viewMode === 'cards') {
    tbody.innerHTML = '';
    cardsContainer.innerHTML = slice
      .map((item) => renderCardHtml(item, summaryLangPrefs[item.id], trackingMap[item.id], catalog ? getStarStats(catalog, item.id) : null))
      .join('');
  } else {
    cardsContainer.innerHTML = '';
    tbody.innerHTML = slice
      .map((item) => renderRowHtml(item, summaryLangPrefs[item.id], trackingMap[item.id], catalog ? getStarStats(catalog, item.id) : null))
      .join('');
  }

  updateLoadMoreBar(slice.length, matchedCount);
}

export function appendCatalogItems(slice, shownCount, matchedCount, viewMode, summaryLangPrefs = {}, catalog = null) {
  if (!slice.length) return;
  const trackingMap = catalog ? getTrackingMap(catalog) : {};
  if (viewMode === 'cards') {
    const cardsContainer = document.getElementById('cards-container');
    cardsContainer.insertAdjacentHTML(
      'beforeend',
      slice
        .map((item) => renderCardHtml(item, summaryLangPrefs[item.id], trackingMap[item.id], catalog ? getStarStats(catalog, item.id) : null))
        .join('')
    );
  } else {
    const tbody = document.getElementById('catalog-body');
    tbody.insertAdjacentHTML(
      'beforeend',
      slice
        .map((item) => renderRowHtml(item, summaryLangPrefs[item.id], trackingMap[item.id], catalog ? getStarStats(catalog, item.id) : null))
        .join('')
    );
  }
  updateLoadMoreBar(shownCount, matchedCount);
}

export function renderWatchlistView(catalog, enrichedItems, activeTab = 'all') {
  const tabsEl = document.getElementById('watchlist-tabs');
  const listEl = document.getElementById('watchlist-container');
  if (!tabsEl || !listEl) return;

  const trackingMap = getTrackingMap(catalog);
  const itemMap = Object.fromEntries(enrichedItems.map((m) => [m.id, m]));

  const trackedRows = Object.entries(trackingMap)
    .filter(([, entry]) => entry && entry.status && entry.status !== 'none')
    .map(([mediaId, entry]) => ({ item: itemMap[mediaId], entry }))
    .filter((row) => Boolean(row.item))
    .sort((a, b) => (b.entry.updatedAt || '').localeCompare(a.entry.updatedAt || ''));

  const counts = {
    all: trackedRows.length,
    watching: trackedRows.filter((r) => r.entry.status === 'watching').length,
    completed: trackedRows.filter((r) => r.entry.status === 'completed').length,
    'on-hold': trackedRows.filter((r) => r.entry.status === 'on-hold').length,
    dropped: trackedRows.filter((r) => r.entry.status === 'dropped').length
  };

  const tabDefs = [
    { value: 'all', label: t('watchlistAll') },
    ...WATCH_STATUSES.map((s) => ({ value: s.value, label: t(s.labelKey) }))
  ];

  tabsEl.innerHTML = tabDefs.map((tab) => `
    <button type="button" class="watchlist-tab ${tab.value === activeTab ? 'is-active' : ''}" data-watchlist-tab="${escapeHtml(tab.value)}">
      <span>${escapeHtml(tab.label)}</span>
      <span class="tab-count">${counts[tab.value]}</span>
    </button>
  `).join('');

  const visible = activeTab === 'all'
    ? trackedRows
    : trackedRows.filter((r) => r.entry.status === activeTab);

  if (!visible.length) {
    listEl.innerHTML = `<p class="empty-state">${escapeHtml(t('watchlistEmpty'))}</p>`;
    return;
  }

  listEl.innerHTML = visible.map(({ item, entry }) => {
    const unit = unitLabelForFormat(item.mediaType);
    const total = entry.totalUnits || 0;
    const progress = entry.progress || 0;
    const pct = total > 0 ? Math.min(100, Math.round((progress / total) * 100)) : 0;
    const notePreview = entry.note && entry.note.trim()
      ? `<p class="watchlist-note-preview">"${escapeHtml(entry.note.trim().slice(0, 140))}${entry.note.trim().length > 140 ? '…' : ''}"</p>`
      : '';

    return `
      <article class="watchlist-card status-border-${escapeHtml(entry.status)}" data-wl-id="${escapeHtml(item.id)}">
        <div class="watchlist-main">
          <div class="watchlist-title-row">
            <button type="button" class="title-btn" dir="ltr" data-open-detail="${escapeHtml(item.id)}">${escapeHtml(item.title)}</button>
            <span class="muted">${escapeHtml(formatLabel(item.mediaType))} · ${escapeHtml(item.year)}</span>
          </div>
          <div class="progress-track-wrap">
            <div class="progress-bar"><span class="progress-fill fill-${escapeHtml(entry.status)}" style="width:${pct}%"></span></div>
            <span class="progress-pct">${total > 0 ? `${pct}%` : '—'}</span>
          </div>
          ${notePreview}
        </div>

        <div class="watchlist-controls">
          <select class="wl-status-select" data-wl-status="${escapeHtml(item.id)}" aria-label="${escapeHtml(t('labelStatus'))}">
            <option value="none">${escapeHtml(t('statusNone'))}</option>
            ${WATCH_STATUSES.map((s) => `<option value="${s.value}" ${entry.status === s.value ? 'selected' : ''}>${escapeHtml(t(s.labelKey))}</option>`).join('')}
          </select>

          <div class="progress-stepper">
            <button type="button" class="btn btn-sm" data-wl-step="-1" data-media-id="${escapeHtml(item.id)}" aria-label="-1">−</button>
            <span class="progress-readout">${progress}${total > 0 ? ` / ${total}` : ''} ${escapeHtml(unit)}</span>
            <button type="button" class="btn btn-sm btn-primary" data-wl-step="1" data-media-id="${escapeHtml(item.id)}" aria-label="+1">+1</button>
          </div>

          ${renderStarControl(item.id, entry.rating || 0, true)}
        </div>
      </article>
    `;
  }).join('');
}

export function renderLeaderboardView(catalog) {
  const podiumEl = document.getElementById('leaderboard-podium');
  const tableWrap = document.getElementById('leaderboard-table-wrap');
  if (!podiumEl || !tableWrap) return;

  const ranked = getTrustedLeaderboard(catalog);

  if (!ranked.length) {
    podiumEl.innerHTML = '';
    tableWrap.innerHTML = `<p class="empty-state">${escapeHtml(t('leaderboardEmpty'))}</p>`;
    return;
  }

  const top3 = ranked.slice(0, 3);
  podiumEl.innerHTML = top3.map((row, idx) => {
    const rankNum = idx + 1;
    const isOwner = isOwnerAccount(row.account);
    const tierClass = rankNum === 1 ? 'podium-gold' : rankNum === 2 ? 'podium-silver' : 'podium-bronze';
    return `
      <article class="podium-card ${tierClass}">
        <div class="podium-rank">#0${rankNum}</div>
        <div class="podium-identity">
          <strong>${escapeHtml(isOwner ? t('ownerBadge') : row.account.displayName)}</strong>
          <span class="muted">@${escapeHtml(row.account.handle)}</span>
        </div>
        <div class="podium-badges">
          ${isOwner ? `<span class="badge owner-badge">${escapeHtml(t('ownerBadge'))}</span>` : ''}
          ${renderHonestyBadge(row.account)}
        </div>
        <div class="podium-stats">
          <div><span class="muted">${escapeHtml(t('colTrustScore'))}</span><strong>${row.trustScore}</strong></div>
          <div><span class="muted">${escapeHtml(t('colReports'))}</span><strong>${row.reports}</strong></div>
          <div><span class="muted">${escapeHtml(t('colRatings'))}</span><strong>${row.ratingsCount}</strong></div>
        </div>
      </article>
    `;
  }).join('');

  tableWrap.innerHTML = `
    <table class="catalog-table leaderboard-table">
      <thead>
        <tr>
          <th>${escapeHtml(t('colRank'))}</th>
          <th>${escapeHtml(t('colAccount'))}</th>
          <th>${escapeHtml(t('colHonesty'))}</th>
          <th>${escapeHtml(t('colReports'))}</th>
          <th>${escapeHtml(t('colRatings'))}</th>
          <th>${escapeHtml(t('colTracked'))}</th>
          <th>${escapeHtml(t('colTrustScore'))}</th>
        </tr>
      </thead>
      <tbody>
        ${ranked.map((row, idx) => {
          const isOwner = isOwnerAccount(row.account);
          return `
            <tr>
              <td class="rank-cell">#${idx + 1}</td>
              <td>
                <strong>${escapeHtml(isOwner ? t('ownerBadge') : row.account.displayName)}</strong>
                <span class="muted"> @${escapeHtml(row.account.handle)}</span>
                ${isOwner ? ` <span class="badge owner-badge">${escapeHtml(t('ownerBadge'))}</span>` : ''}
              </td>
              <td>${renderHonestyBadge(row.account)} <span class="muted">(${row.honesty.accurate}/${row.honesty.total})</span></td>
              <td>${row.reports}</td>
              <td>${row.ratingsCount}</td>
              <td>${row.trackedCount}</td>
              <td class="trust-score-cell">${row.trustScore}</td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
}

export function renderDetailDialog(item, catalog, activeAccount, preferredLang) {
  const dialog = document.getElementById('detail-dialog');
  const accounts = catalog.accounts || [];
  const typeLabel = formatLabel(item.mediaType);
  const accountMap = Object.fromEntries(accounts.map((a) => [a.handle, a]));

  const trackingMap = getTrackingMap(catalog);
  const defaults = FORMAT_UNIT_DEFAULTS[item.mediaType] || { defaultTotal: 12 };
  const entry = trackingMap[item.id] || {
    status: 'none',
    progress: 0,
    totalUnits: defaults.defaultTotal,
    rating: 0,
    note: '',
    updatedAt: null
  };
  const starStats = getStarStats(catalog, item.id);
  const unit = unitLabelForFormat(item.mediaType);
  const pct = entry.totalUnits > 0 ? Math.min(100, Math.round((entry.progress / entry.totalUnits) * 100)) : 0;

  document.getElementById('detail-title').textContent = `${item.title} (${item.year})`;
  document.getElementById('detail-meta').textContent =
    `${typeLabel} · ${ageLabel(item.ageRating)} · ${item.aggregated.submissionCount} ${t('colReports')}${starStats.avg ? ` · ★ ${starStats.avg} (${starStats.count})` : ''}`;
  document.getElementById('btn-rate-existing').dataset.mediaId = item.id;

  const cats = item.aggregated.categories;
  const tagChips = item.aggregated.tags.length
    ? item.aggregated.tags
        .map((tag) => `<span class="tag-chip">${escapeHtml(tagLabel(tag))} (${item.aggregated.tagCounts[tag]})</span>`)
        .join('')
    : '<span class="muted">—</span>';

  const submissionsHtml = item.submissions.map((sub) => {
    const date = sub.submittedAt ? sub.submittedAt.slice(0, 10) : '';
    const authorAcc = accountMap[sub.contributor] || null;
    const isOwner = isOwnerAccount(authorAcc);
    const activeHandle = activeAccount?.handle || null;
    const myVote = activeHandle ? sub.votes?.[activeHandle] : null;
    const canVote = Boolean(activeHandle && authorAcc && activeHandle !== authorAcc.handle);

    const notes = CATEGORIES.map((c) => {
      const catEntry = sub.categories?.[c.key];
      if (!catEntry) return '';
      const parts = [];
      if (catEntry.severity) parts.push(severityLabel(catEntry.severity));
      const cnt = formatCount(catEntry.sceneCount, catEntry.approximate);
      if (cnt) parts.push(cnt);
      if (catEntry.note) parts.push(escapeHtml(catEntry.note));
      if (!parts.length) return '';
      return `<li><strong>${escapeHtml(t(`cat_${c.key}`))}:</strong> ${parts.join(' — ')}</li>`;
    }).filter(Boolean).join('');

    return `
      <article class="submission-card ${isOwner ? 'is-owner' : ''}">
        <div class="submission-header">
          <span class="submission-author">
            ${isOwner ? escapeHtml(t('ownerBadge')) : `@${escapeHtml(sub.contributor || t('placeholderAnonymous'))}`}
            ${isOwner ? `<span class="badge owner-badge">${escapeHtml(t('ownerBadge'))}</span>` : ''}
            ${authorAcc ? renderHonestyBadge(authorAcc) : ''}
          </span>
          <span>${escapeHtml(date)}</span>
        </div>
        ${notes ? `<ul class="submission-notes">${notes}</ul>` : '<p class="muted">—</p>'}
        ${authorAcc ? `
          <div class="submission-footer">
            <span class="muted">${getHonestyStats(authorAcc).accurate} / ${getHonestyStats(authorAcc).total}</span>
            <div class="vote-group">
              <button
                type="button"
                class="btn btn-sm btn-vote ${myVote === 'accurate' ? 'is-selected' : ''}"
                data-vote="accurate"
                data-media-id="${escapeHtml(item.id)}"
                data-sub-id="${escapeHtml(sub.id)}"
                ${canVote ? '' : 'disabled'}
              >${escapeHtml(t('voteAccurate'))}</button>
              <button
                type="button"
                class="btn btn-sm btn-vote ${myVote === 'disputed' ? 'is-selected' : ''}"
                data-vote="disputed"
                data-media-id="${escapeHtml(item.id)}"
                data-sub-id="${escapeHtml(sub.id)}"
                ${canVote ? '' : 'disabled'}
              >${escapeHtml(t('voteDispute'))}</button>
            </div>
          </div>
        ` : ''}
      </article>
    `;
  }).join('');

  document.getElementById('detail-body').innerHTML = `
    <div class="detail-summary">${renderSummaryBlock(item, preferredLang)}</div>

    <section class="detail-section tracking-panel" data-tracking-media="${escapeHtml(item.id)}">
      <h3>${escapeHtml(t('trackingHeading'))}</h3>
      <div class="tracking-grid">
        <label class="field">
          <span>${escapeHtml(t('labelStatus'))}</span>
          <select id="detail-watch-status" data-detail-status="${escapeHtml(item.id)}">
            <option value="none" ${entry.status === 'none' ? 'selected' : ''}>${escapeHtml(t('statusNone'))}</option>
            ${WATCH_STATUSES.map((s) => `<option value="${s.value}" ${entry.status === s.value ? 'selected' : ''}>${escapeHtml(t(s.labelKey))}</option>`).join('')}
          </select>
        </label>

        <div class="field">
          <span>${escapeHtml(t('labelProgress'))} (${escapeHtml(unit)})</span>
          <div class="progress-inputs-row">
            <button type="button" class="btn btn-sm" data-detail-step="-1" data-media-id="${escapeHtml(item.id)}">−</button>
            <input type="number" min="0" id="detail-progress-input" value="${entry.progress}" data-detail-progress="${escapeHtml(item.id)}">
            <span class="muted">/</span>
            <input type="number" min="0" id="detail-total-input" value="${entry.totalUnits}" data-detail-total="${escapeHtml(item.id)}" title="${escapeHtml(t('labelTotalUnits'))}">
            <button type="button" class="btn btn-sm btn-primary" data-detail-step="1" data-media-id="${escapeHtml(item.id)}">+1</button>
          </div>
        </div>

        <div class="field">
          <span>${escapeHtml(t('starRatingHeading'))}</span>
          <div class="star-summary-row">
            ${renderStarControl(item.id, entry.rating || 0, false)}
            <span class="muted star-meta-text">
              ${entry.rating ? `${t('yourRating')}: ${entry.rating}/5` : t('notRatedYet')}
              ${starStats.avg ? ` · ${t('communityRating')}: ★ ${starStats.avg} (${starStats.count})` : ''}
            </span>
          </div>
        </div>
      </div>

      <div class="progress-track-wrap detail-progress-wrap">
        <div class="progress-bar"><span class="progress-fill fill-${escapeHtml(entry.status || 'none')}" style="width:${pct}%"></span></div>
        <span class="progress-pct">${entry.totalUnits > 0 ? `${pct}%` : '—'}</span>
      </div>

      <div class="private-notes-box">
        <div class="private-notes-head">
          <label for="detail-personal-note"><strong>${escapeHtml(t('personalNotesHeading'))}</strong></label>
          <span class="badge private-badge">${escapeHtml(t('privateNoteBadge'))}</span>
        </div>
        <textarea id="detail-personal-note" rows="3" placeholder="${escapeHtml(t('personalNotesPlaceholder'))}">${escapeHtml(entry.note || '')}</textarea>
        <div class="private-notes-footer">
          <span class="muted">${entry.updatedAt ? entry.updatedAt.slice(0, 10) : ''}</span>
          <button type="button" class="btn btn-primary btn-sm" data-save-note="${escapeHtml(item.id)}">${escapeHtml(t('btnSaveNote'))}</button>
        </div>
      </div>
    </section>

    <section class="detail-section">
      <h3>${escapeHtml(t('breakdownHeading'))}</h3>
      <table class="detail-table">
        <thead>
          <tr>
            <th>${escapeHtml(t('colCategory'))}</th>
            <th>${escapeHtml(t('colConsensus'))}</th>
            <th>${escapeHtml(t('colAvgCount'))}</th>
            <th>${escapeHtml(t('colNotes'))}</th>
          </tr>
        </thead>
        <tbody>
          ${CATEGORIES.map((c) => {
            const agg = cats[c.key];
            const notesList = agg.notes.length
              ? agg.notes.map((n) => escapeHtml(n.note)).join(' · ')
              : '<span class="muted">—</span>';
            return `
              <tr>
                <td><strong>${escapeHtml(t(`cat_${c.key}`))}</strong></td>
                <td>
                  <span class="badge sev-${agg.severity}">${escapeHtml(severityLabel(agg.severity))}</span>
                  ${renderSeverityMeter(agg.severity, agg.severityRank)}
                </td>
                <td>${escapeHtml(formatCount(agg.avgCount, agg.hasApproximate, '—'))}</td>
                <td>${notesList}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </section>

    <section class="detail-section">
      <h3>${escapeHtml(t('flagsHeading'))}</h3>
      <div class="tag-list">${tagChips}</div>
    </section>

    <section class="detail-section">
      <h3>${escapeHtml(t('submissionsHeading'))} (${item.submissions.length})</h3>
      ${submissionsHtml}
    </section>
  `;

  if (!dialog.open) dialog.showModal();
}

export function openSubmitDialog(targetItem, activeAccount) {
  const dialog = document.getElementById('submit-dialog');
  const form = document.getElementById('submission-form');
  const titleFields = document.getElementById('title-fields');
  const targetInput = document.getElementById('form-target-id');
  const heading = document.getElementById('submit-dialog-title');
  const contribInput = document.getElementById('input-contributor');

  form.reset();

  if (activeAccount) {
    contribInput.value = activeAccount.handle;
    contribInput.readOnly = true;
  } else {
    contribInput.value = '';
    contribInput.readOnly = false;
  }

  if (targetItem) {
    targetInput.value = targetItem.id;
    heading.textContent = `${t('btnAddRating')} — ${targetItem.title}`;
    titleFields.hidden = true;
    titleFields.disabled = true;
  } else {
    targetInput.value = '';
    heading.textContent = t('btnSubmitTitle');
    titleFields.hidden = false;
    titleFields.disabled = false;
  }

  dialog.showModal();
}

export function renderAccountDialog(accounts, activeAccount) {
  const dialog = document.getElementById('account-dialog');
  const summary = document.getElementById('account-honesty-summary');
  const settingsForm = document.getElementById('settings-form');
  const deleteBtn = document.getElementById('btn-delete-account');
  const signOutBtn = document.getElementById('btn-sign-out');
  const isOwner = isOwnerAccount(activeAccount);

  summary.classList.toggle('is-owner', isOwner);
  if (activeAccount) {
    const stats = getHonestyStats(activeAccount);
    summary.innerHTML = `
      <span><strong>${escapeHtml(isOwner ? t('ownerBadge') : activeAccount.displayName)}</strong> (${stats.accurate}/${stats.total})</span>
      <span>${isOwner ? `<span class="badge owner-badge">${escapeHtml(t('ownerBadge'))}</span> ` : ''}${renderHonestyBadge(activeAccount)}</span>
    `;
  } else {
    summary.innerHTML = `<span class="muted">${escapeHtml(t('guestLabel'))}</span>`;
  }

  const s = activeAccount?.settings || DEFAULT_SETTINGS;
  document.getElementById('setting-language').value = s.language || 'en';
  document.getElementById('setting-theme').value = s.theme || 'ink';
  document.getElementById('setting-default-group').value = s.defaults?.group || 'all';
  document.getElementById('setting-default-age').value = s.defaults?.maxAge || 'all';
  document.getElementById('setting-default-category').value = s.defaults?.category || 'none';
  document.getElementById('setting-default-severity').value = s.defaults?.maxSeverity || 'low';
  document.getElementById('setting-default-exclude').value = s.defaults?.excludeTag || 'none';

  settingsForm.querySelector('button[type="submit"]').disabled = !activeAccount;
  if (signOutBtn) signOutBtn.disabled = !activeAccount;
  deleteBtn.disabled = !activeAccount || isOwner;
  deleteBtn.textContent = isOwner ? t('protectedAccount') : t('btnDeleteAccount');
  deleteBtn.classList.remove('btn-danger-confirm');

  if (!dialog.open) dialog.showModal();
}

export function renderLandingTop3(enrichedItems, catalog, activeFormat = 'film') {
  const tabsEl = document.getElementById('landing-top3-tabs');
  const gridEl = document.getElementById('landing-top3-grid');
  if (!tabsEl || !gridEl) return;

  tabsEl.innerHTML = MEDIA_TYPES.map((m) => `
    <button type="button" class="top3-tab ${m.value === activeFormat ? 'is-active' : ''}" data-top3-format="${escapeHtml(m.value)}" role="tab" aria-selected="${m.value === activeFormat}">
      ${escapeHtml(formatLabel(m.value))}
    </button>
  `).join('');

  const candidates = enrichedItems
    .filter((item) => item.mediaType === activeFormat)
    .map((item, idx) => {
      const stars = catalog ? getStarStats(catalog, item.id) : { average: 0, count: 0 };
      const score = (stars.average * 20) + (stars.count * 6) + (item.aggregated.submissionCount * 4);
      return { item, stars, score, idx };
    })
    .sort((a, b) => (b.score - a.score) || (a.idx - b.idx))
    .slice(0, 3);

  if (!candidates.length) {
    gridEl.innerHTML = `<p class="muted">${escapeHtml(t('emptyState'))}</p>`;
    return;
  }

  gridEl.innerHTML = candidates.map(({ item, stars }, i) => {
    const rankNum = i + 1;
    const summaryInfo = resolveSummary(item, null);
    const starBadge = stars.count > 0
      ? `<span class="star-pill">★ ${stars.average.toFixed(1)}</span>`
      : `<span class="age-badge">${escapeHtml(ageLabel(item.ageRating))}</span>`;
    return `
      <button type="button" class="top3-card top3-rank-${rankNum}" data-open-detail="${escapeHtml(item.id)}">
        <div class="top3-card-head">
          <span class="top3-rank">#${rankNum}</span>
          <div class="card-head-badges">
            <span class="title-year">${escapeHtml(item.year)}</span>
            ${starBadge}
          </div>
        </div>
        <strong class="top3-card-title">${escapeHtml(item.title)}</strong>
        <p class="top3-card-summary">${escapeHtml(summaryInfo.text)}</p>
      </button>
    `;
  }).join('');
}
