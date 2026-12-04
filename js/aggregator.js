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

export function getStarStats(catalog, mediaId) {
  const scores = [];
  for (const acc of catalog.accounts || []) {
    const r = acc.tracking?.[mediaId]?.rating;
    if (typeof r === 'number' && r >= 1 && r <= 5) scores.push(r);
  }
  const guestR = catalog.guestTracking?.[mediaId]?.rating;
  if (typeof guestR === 'number' && guestR >= 1 && guestR <= 5) scores.push(guestR);
  if (!scores.length) return { avg: null, count: 0 };
  const avg = Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
  return { avg, count: scores.length };
}

export function getTrustedLeaderboard(catalog) {
  const subCounts = {};
  for (const item of catalog.media || []) {
    for (const sub of item.submissions || []) {
      const h = (sub.contributor || '').toLowerCase();
      if (h) subCounts[h] = (subCounts[h] || 0) + 1;
    }
  }

  return (catalog.accounts || [])
    .map((acc) => {
      const honesty = getHonestyStats(acc);
      const reports = subCounts[acc.handle.toLowerCase()] || 0;
      const trackingEntries = Object.values(acc.tracking || {});
      const ratingsCount = trackingEntries.filter((e) => (e.rating || 0) > 0).length;
      const trackedCount = trackingEntries.filter((e) => e.status && e.status !== 'none').length;
      const notesCount = trackingEntries.filter((e) => e.note && e.note.trim()).length;

      // Transparent composite Trust Score:
      // Verified accuracy carries the highest weight, followed by reports submitted and engagement.
      const accuracyPoints = honesty.accurate * 12 - honesty.disputed * 10;
      const honestyBonus = honesty.rate !== null ? Math.round(honesty.rate * 0.5) : 0;
      const contributionPoints = reports * 8;
      const engagementPoints = ratingsCount * 2 + trackedCount + notesCount * 2;
      const trustScore = Math.max(0, accuracyPoints + honestyBonus + contributionPoints + engagementPoints);

      return {
        account: acc,
        honesty,
        reports,
        ratingsCount,
        trackedCount,
        notesCount,
        trustScore
      };
    })
    .sort((a, b) => {
      if (b.trustScore !== a.trustScore) return b.trustScore - a.trustScore;
      if ((b.honesty.rate ?? -1) !== (a.honesty.rate ?? -1)) return (b.honesty.rate ?? -1) - (a.honesty.rate ?? -1);
      return b.reports - a.reports;
    });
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
