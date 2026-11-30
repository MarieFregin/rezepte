# rezepte
Our family recipes as web pages, with one-tap ingredient import into the Bring! app.

Live: https://alfstable.github.io/rezepte/

## How it works
Bring's "import recipe" link hands Bring the URL of a public page. Bring's server fetches the page, reads the schema.org `Recipe` data in it and offers the ingredients in the app.

    https://api.getbring.com/rest/bringrecipes/deeplink?url=<URL-encoded page URL>&source=web&baseQuantity=<servings>&requestedQuantity=<servings>

Guide: https://sites.google.com/getbring.com/bring-import-dev-guide/web-to-app-integration
Checker: https://getbring.com/en/integration-check

## Adding a recipe
1. Copy `strassenmais-beef-bowls/` to a new folder `<slug>/` (lowercase, hyphens, no umlauts).
2. In `<slug>/index.html` update:
   - the JSON-LD block: `name`, `url`, `recipeYield`, times, `recipeIngredient`, `recipeInstructions`.
     Write each ingredient as `<amount> <unit> <German name>`, e.g. `800 g Süßkartoffeln`, `1 Bund Frühlingszwiebeln`; Bring splits it into item + amount and scales it.
     Pantry items without an amount (`Salz`) are fine.
   - the visible recipe text,
   - the Bring button `href` (URL-encoded page URL, `baseQuantity` = servings).
3. Optional: `<slug>/recipe.json` in Bring's own JSON format (`items: [{itemId, spec}]`). Fallback only: no scaling.
4. Add a card to the list in `/index.html`.

Layout: all pages share `assets/style.css` (phone-first, dark mode, print layout) and `assets/app.js` (tick-off ingredients/steps, print button, keep-screen-on). Step illustrations are drawn SVG symbols from `assets/icons.svg`, inlined at the top of each page and used as `<svg class="ill"><use href="#sear"/></svg>` (available: cut, marinate, fridge, dry, simmer, oven, sear, stir, pour, serve, mix, taste). Never copy photos from source sites onto this public site.
5. Push to `main`. GitHub Pages publishes within about a minute.

Print: every recipe must fit on one A4 page. Check with Playwright `page.pdf({format:'A4'})` and count pages before pushing; shorten text if it spills.
