# kompi-web

The Kompi landing page: one static page in plain HTML, CSS and a small script.
There is no build step and no runtime dependency.

```
site/                  everything that gets served
  index.html           the page and all copy
  styles/tokens.css    every colour, type, glow and demo illustration value
  styles/site.css      layout and components
  scripts/main.js      waitlist forms, hero demo, reveal effects (~9 KB)
  fonts/               Archivo and JetBrains Mono, Latin subset, OFL licensed
  assets/              images generated from brand/
brand/                 original brand files (KompiLogoNeon, KompiHeader, KompiLogo)
scripts/build-assets.py   regenerates site/assets from brand/
tests/landing.spec.js  Playwright suite (desktop and 375 px mobile)
```

## Run and test

```bash
npm install                 # Playwright and axe, for tests only
npm run serve               # http://127.0.0.1:4174
npm test                    # starts the server if it isn't running
npm run assets              # after replacing a file in brand/ (needs Pillow and NumPy)
```

Deploy by serving `site/` as static files.

## Behaviour

- Without JavaScript, or with `prefers-reduced-motion`, the hero shows a static
  final frame plus a written transcript, the aurora stops and the phrases appear
  in full.
- The hero demo pauses when it is off screen and has a visible pause button.
  "Watch it work" scrolls to it and restarts it.
- Waitlist forms POST JSON `{ "email", "source" }` to their `action` and show the
  outcome in a live region. Any 2xx response counts as success.

## Before launch

- **Waitlist endpoint:** `/api/waitlist` is a placeholder. Set the real URL in
  the `action` of both `form[data-waitlist]` elements in `site/index.html`.
- **Contact address:** the footer uses `hello@example.com`.
- **Founder note:** placeholder text, marked on the page.
- **Privacy:** the footer links to the on-page privacy section. A privacy
  policy page is needed before collecting emails.
- **Social image:** `og:image` is relative. Make it absolute once the domain is known.
