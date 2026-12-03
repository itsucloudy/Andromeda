import { CATEGORIES, SEVERITY_LEVELS, SEVERITY_RANK } from './constants.js';

export function getHonestyStats(account) {
  if (!account || !account.honesty) {
    return { rate: null, accurate: 0, disputed: 0, total: 0, tier: 'unrated' };
  }
  const { accurate = 0, disputed = 0 } = account.honesty;
  const total = accurate + disputed;
  if (total === 0) return { rate: null, accurate: 0, disputed: 0, total: 0, tier: 'unrated' };
  const rate = Math.round((accurate / total) * 100);
  const tier = rate >= 85 ? 'high' : rate >= 60 ? 'mid' : 'low';
  return { rate, accurate, disputed, total, tier };
}

export function getCommunityStats(catalog) {
  const titles = catalog.media.length;
  const reports = catalog.media.reduce((sum, m) => sum + (m.submissions?.length || 0), 0);
  const rated = catalog.accounts.map(getHonestyStats).filter((s) => s.rate !== null);
  const avgHonesty = rated.length
    ? `${Math.round(rated.reduce((s, r) => s + r.rate, 0) / rated.length)}%`
    : '—';
  return { titles, reports, avgHonesty };
}

export function aggregateMedia(item) {
  const submissions = item.submissions || [];
  const categories = {};
  const tagCounts = {};

  for (const { key } of CATEGORIES) {
    const ranks = [];
    const counts = [];
    let hasApproximate = false;
    const notes = [];

    for (const sub of submissions) {
      const entry = sub.categories?.[key];
      if (!entry) continue;
      if (entry.severity && entry.severity in SEVERITY_RANK) ranks.push(SEVERITY_RANK[entry.severity]);
      if (typeof entry.sceneCount === 'number' && !Number.isNaN(entry.sceneCount)) {
        counts.push(entry.sceneCount);
        if (entry.approximate) hasApproximate = true;
      }
      if (entry.note && entry.note.trim()) {
        notes.push({ contributor: sub.contributor || 'Anonymous', note: entry.note.trim() });
      }
    }

    const severityRank = ranks.length ? Math.round(ranks.reduce((a, b) => a + b, 0) / ranks.length) : -1;
    const avgCount = counts.length ? Math.round(counts.reduce((a, b) => a + b, 0) / counts.length) : null;
    if (counts.length > 1 && new Set(counts).size > 1) hasApproximate = true;

    categories[key] = {
      severity: severityRank >= 0 ? SEVERITY_LEVELS[severityRank] : 'unrated',
      severityRank,
      avgCount,
      hasApproximate,
      notes
    };
  }

  for (const sub of submissions) {
    for (const tag of sub.sensitivityTags || []) {
      const clean = tag.trim().toLowerCase();
      if (clean) tagCounts[clean] = (tagCounts[clean] || 0) + 1;
    }
  }

  return {
    ...item,
    aggregated: {
      categories,
      tags: Object.keys(tagCounts).sort(),
      tagCounts,
      submissionCount: submissions.length
    }
  };
}
