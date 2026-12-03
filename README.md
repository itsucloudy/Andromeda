# Andromeda

Andromeda is a community-run content advisory catalog for movies, shows, anime, games, and books. People use it to check what kind of content is inside a title before watching, playing, or reading it, and to submit their own breakdowns for others.

This project was made with **Gemini Neon**. Everything runs in the browser with plain HTML, CSS, and ES-module JavaScript, backed by a local JSON seed file and `localStorage`.

## What it tracks

The starter catalog in `data/seed.json` ships with 160 titles, split evenly at 20 per format:

- Visual: Film, TV Series, Anime
- Interactive: Video Game
- Written: Book, Novel, Manga, Manhwa

Each title is rated across five content categories: nudity or sexual content, LGBTQ+ themes, political or ideological messaging, violence, and profanity. When submitting a report, a contributor can pick a severity level (`None`, `Low`, `Moderate`, `High`), enter an exact or approximate scene count, add a short context note, or combine all three.

Titles also carry age suitability ratings (`All Ages`, `13+`, `16+`, `18+`) and optional religious or cultural sensitivity tags. Built-in flags cover Islamic considerations (music, modesty, alcohol or intoxicants, magic or occult) and Christian considerations (profanity, magic or occult, false-messiah themes, graphic violence), plus any custom tags contributors type in.

## Accounts and honesty ratings

Andromeda includes a separate login and signup page (`auth.html`) alongside an in-app preferences dialog. Passwords are hashed client-side with SHA-256 (falling back to FNV-1a in contexts where `crypto.subtle` is unavailable).

Every contributor account has an honesty percentage calculated from community votes on their reports. When signed in, you can open any title's detail view and mark another user's submission as **Accurate** or **Dispute** to adjust their score live.

The catalog includes 13 seeded accounts: 12 regular member accounts and a protected `Creator/Owner` account. `Creator/Owner` authored the baseline reports across the 160 seed titles, displays in gold on cards and report lists, and cannot be deleted. Member accounts can be deleted at any time from the Account & Preferences dialog using a two-click confirmation button, and anyone can browse or submit anonymously as a Guest.

## Languages, themes, and personal defaults

The interface supports both English (`LTR`) and Arabic (`RTL`). Clicking the language button in the top bar (or changing it in account settings) switches navigation, filters, format names, severity badges, sensitivity tags, and form labels while keeping original title names untouched. In Arabic mode, the stylesheet loads the Thmanyah font family (`Thmanyah Sans` and `Thmanyah Serif Display`) and resets letter spacing so connected Arabic script renders cleanly.

Title summaries can be stored in multiple languages. Each card and detail modal shows small language pills (such as `en` or `ar`) whenever a creator has provided more than one description, and the submission form lets you add English, Arabic, and an optional extra language code.

Each account saves its own preferences in `localStorage`:

- UI language (`en` or `ar`)
- Theme (`paper`, `sepia`, `high-contrast`, or `ink`)
- Default filters (media group, max age, category severity ceiling, and excluded tag or preset)

When you sign in or click **My Defaults**, those saved filters apply right away. You can also toggle the main catalog between **Cards** mode (the default) and **List** mode, filter with the quick-filter pills below the search bar, or export the entire live catalog and submission history to `andromeda-catalog.json` from the footer.

## Project layout

If you are hosting or running the standalone files locally, arrange them like this:

```text
andromeda/
├── index.html
├── auth.html
├── README.md
├── css/
│   ├── reset.css
│   └── styles.css
├── data/
│   └── seed.json
└── js/
    ├── aggregator.js
    ├── app.js
    ├── auth.js
    ├── constants.js
    ├── filters.js
    ├── i18n.js
    ├── storage.js
    └── ui.js
```

## Running it locally

Because the app uses ES modules (`<script type="module">`) and loads `data/seed.json` with `fetch`, opening `index.html` directly over `file://` will trigger browser CORS restrictions. Serve the folder with any local static server instead:

```bash
cd andromeda
python3 -m http.server 8000
```

Then visit `http://localhost:8000` in your browser.
