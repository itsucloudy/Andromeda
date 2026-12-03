import {
  CATEGORIES,
  DEFAULT_SETTINGS,
  EXCLUDE_PRESETS,
  MEDIA_TYPES,
  SENSITIVITY_TAGS,
  SEVERITY_LEVELS
} from './constants.js';
import { getCommunityStats, getHonestyStats } from './aggregator.js';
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

export function renderHeroMetrics(catalog) {
  const stats = getCommunityStats(catalog);
  document.getElementById('stat-titles').textContent = stats.titles;
  document.getElementById('stat-reports').textContent = stats.reports;
  document.getElementById('stat-honesty').textContent = stats.avgHonesty;
}

export function renderLangToggle() {
  const btn = document.getElementById('btn-lang-toggle');
  if (btn) btn.textContent = getLanguage() === 'ar' ? 'English' : 'العربية';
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

export function renderCatalog(items, totalCount, viewMode, summaryLangPrefs = {}) {
  const tbody = document.getElementById('catalog-body');
  const emptyState = document.getElementById('empty-state');
  const tableContainer = document.getElementById('table-container');
  const cardsContainer = document.getElementById('cards-container');
  const countEl = document.getElementById('results-count');

  countEl.textContent = items.length === totalCount
    ? `${totalCount}`
    : `${items.length} / ${totalCount}`;

  cardsContainer.hidden = viewMode !== 'cards';
  tableContainer.hidden = viewMode !== 'list';

  if (!items.length) {
    tbody.innerHTML = '';
    cardsContainer.innerHTML = `<p class="empty-state">${escapeHtml(t('emptyState'))}</p>`;
    emptyState.hidden = false;
    return;
  }

  emptyState.hidden = true;

  cardsContainer.innerHTML = items.map((item) => {
    const typeLabel = formatLabel(item.mediaType);
    const cats = item.aggregated.categories;
    const tagsHtml = item.aggregated.tags.length
      ? item.aggregated.tags.map((tag) => `<span class="tag-chip">${escapeHtml(tagLabel(tag))}</span>`).join('')
      : '<span class="muted">—</span>';

    return `
      <article class="media-card">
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
            </div>
          </div>
          <span class="age-badge">${escapeHtml(ageLabel(item.ageRating))}</span>
        </div>
        ${renderSummaryBlock(item, summaryLangPrefs[item.id])}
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
          <button type="button" class="btn btn-sm" data-open-detail="${escapeHtml(item.id)}">${escapeHtml(t('btnDetails'))}</button>
        </div>
      </article>
    `;
  }).join('');

  tbody.innerHTML = items.map((item) => {
    const typeLabel = formatLabel(item.mediaType);
    const cats = item.aggregated.categories;
    const { text: summaryText, lang: summaryLang } = resolveSummary(item.summary, summaryLangPrefs[item.id]);
    const dirAttr = summaryLang === 'ar' ? ' dir="rtl"' : ' dir="ltr"';
    const tagsHtml = item.aggregated.tags.length
      ? item.aggregated.tags.map((tag) => `<span class="tag-chip">${escapeHtml(tagLabel(tag))}</span>`).join('')
      : '<span class="muted">—</span>';

    return `
      <tr>
        <td class="title-cell">
          <button type="button" class="title-btn" dir="ltr" data-open-detail="${escapeHtml(item.id)}">
            ${escapeHtml(item.title)}
          </button>
          <span class="title-year">${escapeHtml(item.year)}</span>
          ${summaryText ? `<div class="title-summary"${dirAttr}>${escapeHtml(summaryText)}</div>` : ''}
        </td>
        <td class="type-label">${escapeHtml(typeLabel)}</td>
        <td><span class="age-badge">${escapeHtml(ageLabel(item.ageRating))}</span></td>
        ${CATEGORIES.map((c) => `<td>${renderSeverityCell(cats[c.key])}</td>`).join('')}
        <td><div class="tag-list">${tagsHtml}</div></td>
        <td class="reports-cell">${item.aggregated.submissionCount}</td>
      </tr>
    `;
  }).join('');
}

export function renderDetailDialog(item, accounts, activeAccount, preferredLang) {
  const dialog = document.getElementById('detail-dialog');
  const typeLabel = formatLabel(item.mediaType);
  const accountMap = Object.fromEntries(accounts.map((a) => [a.handle, a]));

  document.getElementById('detail-title').textContent = `${item.title} (${item.year})`;
  document.getElementById('detail-meta').textContent =
    `${typeLabel} · ${ageLabel(item.ageRating)} · ${item.aggregated.submissionCount} ${t('colReports')}`;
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
      const entry = sub.categories?.[c.key];
      if (!entry) return '';
      const parts = [];
      if (entry.severity) parts.push(severityLabel(entry.severity));
      const cnt = formatCount(entry.sceneCount, entry.approximate);
      if (cnt) parts.push(cnt);
      if (entry.note) parts.push(escapeHtml(entry.note));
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
  document.getElementById('setting-theme').value = s.theme || 'paper';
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
