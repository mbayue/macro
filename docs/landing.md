# Landing pages

The prerendered pages under `web/landing/src/` outside `app/`: home, privacy, terms and 404. `/app/` follows `DESIGN.md` instead; where the two disagree (display typeface, frosted glass cap, framing radius), these rules win on landing pages.

## Design

The home page follows the **Atmospheric Telemetry** direction (`#22`): Bayer-dithered Sanok bridge photography on warm cream (`#fdfff5`) in light mode and on deep evergreen (`#001e2b`) in dark mode (the hero and the closing section use dark grades of their plates), paired with an interactive embedded Macro Workbench and the **stage band** motif (four filled segments sized 1 : 2 : 4 : 8 for the four Stages: 25, 50, 100, 200 VUs). Legal and 404 pages stay clean editorial pages sharing the typography, color tokens, header, and compact single-row footer without full-bleed dithered backdrops.

House rules, checked in review (the mechanical ones also by `validateWebSource`, see Checks):

- **Typography:** `Space Grotesk 600` (self-hosted at `/landing/fonts/space-grotesk-600.woff2`, shared via `tokens.css`) for display headlines (`h1`, `h2`, `-0.036em` tracking); `Stack Sans Text` (`400` / `500`, with `strong, b` pinned to `500` and `font-synthesis-weight: none` to prevent faux-bolding) for body copy and UI controls; `Geist Mono 400` (`tabular-nums`, `/landing/fonts/geist-mono-400.woff2`) for telemetry readouts, identifiers, badges, and quotas.
- **Single deliberate accent:** Spring green (`#00ed64`) is reserved for the primary CTA (**Try the demo shop** / **Open Test Studio**) and the active **Safe Capacity** reading. Navigation marks stay monochrome, secondary buttons use `--surface` or `--ink`, and active tabs use tonal `surface-2`.
- **Two-tier radius & glass cap:** `--radius` (`6px`, plain `rounded`) for controls, KPI tiles, subpanels, and tags; `--radius-frame` (`12px`) for the legal-page header, workbench shell, and editorial plates. Frosted glass (`backdrop-filter: blur`) is capped at 2 elements: the legal-page header and the workbench frame.
- **Theme colour utilities only:** `bg surface surface-2 ink muted bar accent accent-ink accent-text accent-hover accent-ink-soft warn bad ui-bg ui-line ui-field white refusal forest`. New fixed colours become named tokens in `landing.css`.
- **Honest copy & evidence:** Plain words first. Only names a visitor meets as a screen or button in the app keep their `GLOSSARY.md` case (Test Studio, Capacity Report, Containment Probe, Approve & Run); "safe capacity", "breaking point" and "stage" are ordinary words. The builders' words (VUs, p95, egress, allowlist, Number Guard, Hybrid Inference and the like) stay off the page; `test/landing/wording.test.ts` checks the list. Every figure comes from real measured `run d28cacd6` on `yue.macro.my.id`. No em dash characters in copy.
- **Sanok bridge analogy:** All four Wikimedia Commons CC BY-SA 4.0 photos by Marsilar (`trucks`, `span`, `static`, `workers`) ship as lossless Bayer-dithered WebPs under `public/landing/img/dither/` (`src/sanok.ts`) and are credited in `SiteFooter`; the hero also credits its photo in place. `sanok-trucks-dark.webp` and `sanok-workers-dark.webp` are the dark-mode grades for the hero and the closing section, made by `scripts/dither-dark-plates.py`.

## Building blocks

- Stylesheet entry: `landing.css` (Tailwind v4 on `tokens.css`, declaring `Space Grotesk 600` and `Geist Mono 400`). Phone layout is the base; desktop goes under `split:` (860 px) or media queries in `@layer components`.
- `components/StageBand.tsx`: `<StageBand upTo size tone />`; `STAGE_SEGMENTS` is the single source of the 1 : 2 : 4 : 8 weights.
- `pages/Home.tsx` lists the 6 beats in page order:
  1. `Hero` (static HTML, only `ThemeToggle` hydrates): full-width dithered photo of trucks load-testing the Sanok bridge, one plate per theme switched in CSS for zero hydration flash. The copy sits in the sky and never over the trucks. Plain words only: product terms start in the next beat.
  2. `Workbench` (island): fixed-height (`520px` desktop) 3-tab interactive workbench (`Capacity Report` of run d28cacd6 with 4 KPIs, the run as the app's Load Deck (25 VUs a block, so the Stages stand 1 : 2 : 4 : 8 high like the stage band) and the `What happened` feed, 2-column `Test Studio` with the plan check, and `Containment Probe` with the five real probe checks; labels match the app, the green tag opens the real page behind each tab, `+` opens Test Studio, and the planned fifth Stage shows as not run) with a clickable left rail.
  3. `Pipeline` (island): the four steps of a test (`You describe it` -> `Rules check it` -> `It runs in a sandbox` -> `You get the answer`).
  4. `SanokProof` (island): 4 interactive Bayer-dithered Sanok bridge plates (fixed caption `min-height: 102px` to prevent height jumps) + what the AI does and does not do + the real `d28cacd6` response time per page (home page, catalog, product page).
  5. `LimitsFaq` (static HTML): two stacked sections: `#vd-limits` (early-access `$0` Self-host and Hosted cards with Bayer-dithered strips above a full-width demo shop vs. own site table) followed by `#vd-faq` (2x2 grid of 4 open product-specific FAQs with mono topic headers).
  6. `Close` (static HTML): dithered closing CTA backdrop + `SiteFooter` (compact single-row footer).
- Entrance motion: `data-reveal` (and `data-i` for stagger) handled by `reveal.ts`; content stays visible if the script fails. Motion uses transform and opacity only; `prefers-reduced-motion: reduce` disables press/entrance transforms.
- CSP: no `style=` or `<style>`. Dynamic geometry uses SVG attributes, or CSS custom properties set in an effect.
- Conditional classes are template literals; `cn()` lives in `/app/` and would pull clsx and tailwind-merge into the landing bundle.

## Checks

- `bun run build:web` runs `validateWebSource` and `validateWebDist` (`scripts/build-web-check.ts`): CSP, no `/app/` stylesheets on landing pages, landing class rules (no `#rrggbb` or `rounded-[...]` in class names, no em dashes), the `rounded` utility exists in the built CSS, and the weight budget (landing JS 24 KiB, CSS under 36 KiB per page).
- Renderer tests: `test/landing/`, in `bun run test:web`.
- Screenshots: `bun scripts/shots.ts --help` (headless Edge over CDP).
- Layout and accessibility: `bun run test:ui` (`scripts/ui-check.ts`, fixtures in `scripts/ui/`). CI runs it in the `ui` job; it checks 17 screens at 1440 and 390 px in both themes and at 870 px in the dark theme, with axe-core, overflow and console-error checks, on fixture responses with requests to other hosts blocked.
