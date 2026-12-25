# Maries Rezepte

My favourite recipes as a small website: made for the phone at the stove, prints on one A4 page, and sends the ingredients to the Bring! app with one tap.

Live: https://mariefregin.github.io/rezepte/

## What the site does
- **Home page**: photo grid (the drawn dish icon when a recipe has no photo), search by dish or ingredient (`tomat` finds everything with tomatoes), filter by category or tag. Search and filters end up in the URL, so a filtered list can be shared.
- **Recipe page**: tick off ingredients and steps (remembered on the device), change the number of servings (quantities and the Bring link follow), tap a time like `10–15 Min.` to start a timer that rings, keep the screen on while cooking, print.
- **Bring import**: every page carries schema.org `Recipe` data. Bring's server reads it from the page URL:

      https://api.getbring.com/rest/bringrecipes/deeplink?url=<URL-encoded page>&source=web&baseQuantity=<servings>&requestedQuantity=<servings>

  Guide: https://sites.google.com/getbring.com/bring-import-dev-guide/web-to-app-integration · Checker: https://getbring.com/en/integration-check

## How it is built
Every recipe is one JSON file in `recipes/`. `tools/build.mjs` turns them into the HTML pages, so all pages share one design and the visible recipe and the Bring data can never drift apart.

    recipes/<slug>.json   source of truth, one per recipe   <- edit these
    tools/build.mjs       builds <slug>/index.html, index.html, 404.html, sitemap.xml
    tools/check.mjs       checks every page: one A4 page, Bring data, phone width, no JS errors
    assets/style.css      all styles (phone first, dark mode, print)
    assets/app.js         recipe page: tick-off, servings, timers, screen on, print
    assets/home.js        home page: search and tags
    assets/icons.svg      drawn step illustrations (only the used ones are inlined per page)

The generated `index.html` files are committed, because GitHub Pages serves `main` as it is. Never edit them by hand; edit the JSON and rebuild.

## Adding a recipe
1. Create `recipes/<slug>.json` (lowercase, hyphens, no umlauts: `kaesespaetzle`). Use the format below as a start.
2. If it has a hero photo (`assets/photos/<slug>.jpg`, 16:9, 1200 px wide): `python3 tools/thumbs.py` makes the 4:3 overview thumbnail.
3. `node tools/build.mjs` (no install needed). It stops with a clear message if something is missing or wrong.
4. `node tools/check.mjs` (needs Playwright). Every recipe must print on **one** A4 page; shorten text if it spills.
5. Commit everything and push to `main`. GitHub Pages publishes within about a minute.

### Recipe file format
```jsonc
{
  "name": "Coq au Vin",
  "short": "One line for the card on the home page.",
  "lead": "One or two sentences under the title.",
  "description": "For search engines and Bring. Mention the source: 'Nach RecipeTin Eats, angepasst.'",
  "added": "2026-11-30",                 // newest recipes come first on the home page
  "icon": "pot",                         // dish illustration, see icons below
  "servings": 4,
  "printPages": 2,                       // optional: allow more than one A4 page
  "yield": { "one": "Blech", "many": "Bleche", "note": "ca. 70 Stück" },  // optional: count trays etc. instead of portions
  "time": { "prep": 20, "cook": 90, "active": 50, "extra": "+ über Nacht marinieren" },  // minutes; extra optional
  "category": "Hauptgericht",
  "cuisine": "Französisch",
  "tags": ["Geflügel", "Gäste", "Am Vortag"],   // "Schnell" is added automatically for ≤ 45 min
  "nutrition": { "calories": 495, "protein": 42 },  // optional, per serving
  "early": "Shown as 'Früh anfangen' box: marinating, soaking, resting, dough.",  // optional
  "ingredients": [
    { "group": "Marinade", "items": [
      { "q": "4", "name": "Hähnchenoberkeulen", "note": "mit Haut und Knochen" },
      { "q": "3–4 Zweige", "name": "Thymian", "bring": "1 Bund Thymian" },
      { "q": "ca. 1 l", "name": "heißes Wasser", "bring": false },
      { "name": "Salz, Pfeffer", "bring": ["Salz", "Pfeffer"] }
    ]}
  ],
  "steps": [
    { "icon": "sear", "title": "Hähnchen anbraten, mittelhohe Hitze.", "text": "Hautseite [2–3 Min.] bis tief goldbraun." }
  ],
  "side": "Kartoffelpüree.",             // optional
  "sideRecipe": "naan",                  // optional: slug of a recipe on the site, linked after the side
  "drink": "Trockener Spätburgunder.",   // optional
  "notes": ["Small print under the recipe."],  // optional
  "source": { "title": "Coq au Vin", "by": "RecipeTin Eats", "url": "https://…", "remark": "Original für 6 Portionen" },
  "photo": { "src": "assets/photos/<slug>.jpg", "alt": "…", "credit": "Wer das Foto gemacht hat", "href": "https://…" },  // optional hero photo, 1200 px wide, 16:9
  "video": { "youtube": "hJswLfXL_GA", "name": "Coq au Vin" }   // optional, loads only when opened
}
```

Rules:
- **Quantities** (`q`): number first, then unit: `350 g`, `2 EL`, `1 Bund`, `ca. 1 l`, `3–4 Zweige`, `je 1 TL`, `½ Bund`. They scale with the servings.
- **Bring line**: by default `q + name` (e.g. `800 g Süßkartoffeln`), German supermarket names. Use `"bring"` when the shopping item differs (a string, a list, or `false` to leave it out).
- **Optional**: `"optional": true` on a group or an item adds ` (optional)` to its Bring lines, so it can be spotted and unticked in Bring's import screen (Bring has no ingredient sections). Name the group e.g. `"Toppings (optional)"` so the page says it too.
- **Steps**: start with the action and the heat or doneness cue. `[ … ]` marks a time; times up to 6 hours become tappable timers.
- **Illustrations**: drawn SVGs only. A hero `photo` is optional and only when chosen on purpose; always credit it. Step icons: `cut marinate fridge dry simmer oven sear stir pour serve mix taste roll spread waffle-iron soak aubergine ice-bath whisk loaf-tin springform blind-bake water-bath mango lemongrass rice`. Dish icons: `pasta bowl pot tray waffle panna-cotta dip marble-cake lime-cake mango-curry`. New ones go into `assets/icons.svg` (64×64, classes `i-o` line, `i-s` fill, `i-a` accent).
- **Source**: always credit with a link. For a printed cookbook use `{ "title": "…", "book": "Buchtitel", "page": 18 }` instead of `url`.

### Who we cook for
- Ludwigsburg, cooking for me and my family; shopping in German supermarkets, so German product names in Bring.
- **Allergies: no onions (also no shallots, spring onions) and no sun-dried tomatoes.** The build refuses them. Adapt recipes instead of dropping them, and say so in `notes`.
- **Not spicy.** Leave out or strongly reduce chili, cayenne, hot curry paste etc.; name the change in `notes`.
- Drink suggestion: white wine where it fits.

Font: Bitter (SIL Open Font License), self-hosted in `assets/fonts/` so no request goes to Google.
