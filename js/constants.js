export const STORAGE_KEY = 'andromeda_catalog_v5';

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

export const AGE_RANK = { 'All Ages': 0, '13+': 1, '16+': 2, '18+': 3 };
export const SEVERITY_LEVELS = ['none', 'low', 'moderate', 'high'];
export const SEVERITY_RANK = { none: 0, low: 1, moderate: 2, high: 3 };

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
  theme: 'paper',
  defaults: {
    group: 'all',
    maxAge: 'all',
    category: 'none',
    maxSeverity: 'low',
    excludeTag: 'none'
  }
};
