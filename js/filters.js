import { AGE_RANK, SEVERITY_RANK } from './constants.js';

export function buildSearchBlob(item) {
  const summaryText = typeof item.summary === 'string'
    ? item.summary
    : Object.values(item.summary || {}).join(' ');
  const tags = item.aggregated?.tags || [];
  return `${item.title} ${item.year} ${item.mediaType} ${summaryText} ${tags.join(' ')}`.toLowerCase();
}

export function filterCatalog(items, filters, trackingMap = {}) {
  const query = filters.search.trim().toLowerCase();
  const maxAgeRank = filters.maxAge === 'all' ? null : AGE_RANK[filters.maxAge];
  const maxSevRank = filters.category === 'none' ? null : SEVERITY_RANK[filters.maxSeverity];
  const watchStatus = filters.watchStatus || 'all';

  return items.filter((item) => {
    if (filters.group !== 'all' && item.mediaGroup !== filters.group) return false;
    if (filters.type !== 'all' && item.mediaType !== filters.type) return false;

    if (watchStatus !== 'all') {
      const entryStatus = trackingMap[item.id]?.status || 'none';
      if (entryStatus !== watchStatus) return false;
    }

    if (maxAgeRank !== null) {
      const itemAge = AGE_RANK[item.ageRating] ?? 99;
      if (itemAge > maxAgeRank) return false;
    }

    if (maxSevRank !== null) {
      const cat = item.aggregated.categories[filters.category];
      if (!cat || cat.severityRank === -1 || cat.severityRank > maxSevRank) return false;
    }

    if (filters.excludeTag !== 'none') {
      const tags = item.aggregated.tags;
      if (filters.excludeTag === 'preset:islamic-all') {
        if (tags.some((t) => t.startsWith('islamic:'))) return false;
      } else if (filters.excludeTag === 'preset:christian-all') {
        if (tags.some((t) => t.startsWith('christian:'))) return false;
      } else if (tags.includes(filters.excludeTag)) {
        return false;
      }
    }

    if (query) {
      const haystack = item._searchBlob || buildSearchBlob(item);
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}
