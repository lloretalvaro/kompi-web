# Working on kompi-web

Static landing page for Kompi (macOS voice control by Kompi Labs). See README.md.

- Plain HTML/CSS/JS in `site/`. Keep it dependency free; npm packages are for tests only.
- All colours, type and glow values live in `site/styles/tokens.css`. Surfaces stay opaque:
  no glass, blur or translucency on panels.
- Claims must match measured facts from the app repo (`../kompi-app/docs`). Never invent
  user counts, testimonials, ratings, press or pricing.
- Status-line text is lowercase monospace, like the app's overlay.
- Respect reduced motion and keep the hero demo readable at 375 px.
- Run `npm test` (desktop and mobile, includes axe) before pushing to `main`.
- Pushing to `main` deploys https://kompilabs.com automatically through GitHub Actions and
  Coolify. Never deploy manually or restart production yourself; check the Actions run instead.
