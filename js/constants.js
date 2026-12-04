export const STORAGE_KEY = 'andromeda_catalog_v8';
export const DB_NAME = 'andromeda_db';
export const DB_STORE = 'catalog';

export const MEDIA_TYPES = [
  { value: 'film', label: 'Film', group: 'visual' },
  { value: 'tv-series', label: 'TV Series', group: 'visual' },
  { value: 'anime', label: 'Anime', group: 'visual' },
  { value: 'video-game', label: 'Video Game', group: 'interactive' },
  { value: 'book', label: 'Book', group: 'written' },
  { value: 'novel', label: 'Novel', group: 'written' },
  { value: 'manga', label: 'Manga', group: 'written' },
  { value: 'manhwa', label: 'Manhwa', group: 'written' }
];

export const MEDIA_TYPE_MAP = Object.fromEntries(MEDIA_TYPES.map((t) => [t.value, t]));

export const CATALOG_DATA_FILES = MEDIA_TYPES.map((t) => `./data/${t.value}.json`);

export const AGE_RANK = { 'All Ages': 0, '13+': 1, '16+': 2, '18+': 3 };
export const SEVERITY_LEVELS = ['none', 'low', 'moderate', 'high'];
export const SEVERITY_RANK = { none: 0, low: 1, moderate: 2, high: 3 };

export const WATCH_STATUSES = [
  { value: 'watching', labelKey: 'statusWatching' },
  { value: 'completed', labelKey: 'statusCompleted' },
  { value: 'on-hold', labelKey: 'statusOnHold' },
  { value: 'dropped', labelKey: 'statusDropped' }
];

export const FORMAT_UNIT_DEFAULTS = {
  film: { unitKey: 'unitWatches', defaultTotal: 1 },
  'tv-series': { unitKey: 'unitEpisodes', defaultTotal: 12 },
  anime: { unitKey: 'unitEpisodes', defaultTotal: 12 },
  'video-game': { unitKey: 'unitPercent', defaultTotal: 100 },
  book: { unitKey: 'unitPages', defaultTotal: 300 },
  novel: { unitKey: 'unitPages', defaultTotal: 320 },
  manga: { unitKey: 'unitChapters', defaultTotal: 50 },
  manhwa: { unitKey: 'unitChapters', defaultTotal: 60 }
};

export const CATEGORIES = [
  { key: 'nudity_sexual', label: 'Nudity / Sexual Content' },
  { key: 'lgbtq_themes', label: 'LGBTQ+ Themes' },
  { key: 'political_ideological', label: 'Political / Ideological' },
  { key: 'violence', label: 'Violence' },
  { key: 'profanity', label: 'Profanity' }
];

export const SENSITIVITY_TAGS = [
  { value: 'islamic:music', label: 'Islamic: Music' },
  { value: 'islamic:modesty', label: 'Islamic: Modesty' },
  { value: 'islamic:alcohol', label: 'Islamic: Alcohol / Intoxicants' },
  { value: 'islamic:magic-occult', label: 'Islamic: Magic / Occult' },
  { value: 'christian:profanity', label: 'Christian: Profanity / Blasphemy' },
  { value: 'christian:magic-occult', label: 'Christian: Magic / Occult' },
  { value: 'christian:false-messiah-themes', label: 'Christian: False Messiah Themes' },
  { value: 'christian:violence', label: 'Christian: Graphic Violence' }
];

export const EXCLUDE_PRESETS = [
  { value: 'preset:islamic-all', label: 'Preset: Exclude All Islamic Flags' },
  { value: 'preset:christian-all', label: 'Preset: Exclude All Christian Flags' }
];

export const DEFAULT_SETTINGS = {
  language: 'en',
  theme: 'ink',
  defaults: {
    group: 'all',
    maxAge: 'all',
    category: 'none',
    maxSeverity: 'low',
    excludeTag: 'none'
  }
};
