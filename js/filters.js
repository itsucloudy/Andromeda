import { AGE_RANK, SEVERITY_RANK } from './constants.js';

export function filterCatalog(items, filters) {
  const query = filters.search.trim().toLowerCase();

  return items.filter((item) => {
    if (filters.group !== 'all' && item.mediaGroup !== filters.group) return false;
    if (filters.type !== 'all' && item.mediaType !== filters.type) return false;

    if (filters.maxAge !== 'all') {
      const itemAge = AGE_RANK[item.ageRating] ?? 99;
      if (itemAge > AGE_RANK[filters.maxAge]) return false;
    }

    if (filters.category !== 'none') {
      const cat = item.aggregated.categories[filters.category];
      const maxRank = SEVERITY_RANK[filters.maxSeverity];
      if (!cat || cat.severityRank === -1 || cat.severityRank > maxRank) return false;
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
      const summaryText = typeof item.summary === 'string'
        ? item.summary
        : Object.values(item.summary || {}).join(' ');
      const haystack = [item.title, String(item.year), item.mediaType, summaryText, ...item.aggregated.tags]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}
