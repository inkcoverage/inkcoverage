# InkCoverage.app

Free, open-source PDF ink coverage analyzer for flexo, offset and digital prepress. Measures average coverage for each CMYK and spot-color channel over a page or selected area, with Copy, CSV and PDF reports. A separate ink-limit check reports the highest rendered total and area above a chosen limit, with heatmap/overlay and selectable inks. Channel previews support isolation and black display. Results are estimates; the tool does not certify print readiness or calculate ink mass/cost.

Version 2.0 is available at https://inkcoverage.app in seven languages. Inspect PDF adds a read-only estimator's viewer for object dimensions, original fill/outline inks and actual PDF layer visibility. The separate https://beta.inkcoverage.app is an independently managed staging service.

## Local preview

Use Python 3.12 and Ghostscript 10.08.1. Create a virtual environment and install requirements.txt. No production connection is required for development.

Set `GS_EXECUTABLE` to the Ghostscript executable and `TEMP_DIR` to a writable temporary root. Run `uvicorn app:app --host 127.0.0.1 --port 8001 --workers 1 --no-proxy-headers --no-access-log --limit-concurrency 32`. Open http://127.0.0.1:8001. The Linux ARM64 image requires Python 3.12.15 or later in the 3.12 series and Ghostscript 10.08.1.

Compose, when available, binds loopback port 8000 with one non-root worker, static mounted read-only and resource limits. `.env.example` lists application environment defaults; Python does not load it automatically. Compose currently interpolates only TRUSTED_PROXY_IPS from `.env`; its other settings are explicit in docker-compose.yml.

## Behavior

- English, Spanish, Portuguese, Simplified Chinese, German, French and Ukrainian routes render welcome content before JavaScript. All seven languages include About, FAQ, Contact and Privacy pages, Help and exports. Real language links support direct URLs/new tabs; ordinary clicks preserve the open PDF, selection and results.
- Original dark desktop three-pane design and stacked mobile workflow. Desktop panes fit between the header and footer and scroll internally when needed. Fit/150%/200%/500%, scrolling, hand mode and Spacebar panning only change the view. Test-file captions remain below the preview. Known spot swatches use the document's colour definition; unavailable colours retain the neutral marker.
- Results belong to their document/page/selection. Choose proportional crops, exact fixed rectangles, explicit TrimBox or inspector bounds. Undo can restore the prior measured selection. Selection changes clear readings; unmeasured pages show no result. Matching completed results survive source expiry for export.
- Analyze opens a Current page / All pages / Page range dialog, with explicit batch outcomes, stop, selective retry and resume. Page size is shown before cropping; mm/in applies to both page and selection sizes.
- Inspect PDF, beside the zoom controls, opens the current page with Layers on the left and object properties on the right. Hover/click vector shapes, text boxes or images for page-aligned dimensions (excluding stroke thickness), readable source ink definitions and outline thickness. Eye controls render real layer visibility; hidden objects cannot be selected. Text is selectable as metric boxes with source fill/outline inks; dimensions exclude outline thickness and may differ from the original editor’s text frame. Unsupported text encodings/fonts contribute to the partial-inspection notice. Transparency, gradients, images and unsupported colours show warnings. The inspector preserves the main crop/results and is an estimating helper rather than preflight. New inspections/layer renders use the preview allowance and source-expiry rules; a small in-memory cache avoids repeat requests.
- Exports include measured pages, dimensions/position in mm or inches, available declared profiles, warnings and incomplete-batch notes. Filenames identify actual measured groups. CSV has comma separators, decimal-point numbers, UTF-8 BOM and quoted text; select those settings in regional spreadsheet import dialogs.
- Defaults: uploads 50 MiB/100 pages; by-IP rolling hourly quotas 10 uploads, 120 previews, 30 analyses. Busy/failed admitted work may count. Quotas are shared by IP in one worker's memory.
- Preview/analysis access expires 600 seconds after upload. An HttpOnly cookie binds each new upload to its browser. Close clears only the browser view. Delete from server revokes access and schedules removal after active work finishes. Cleanup runs on startup/every 60 seconds, protects active workers and retries failures; physical deletion may follow expiry. Rendering, time, disk and concurrency bounds also apply; workload.py defines them.
- RGB/unknown warnings and declared profiles are informational, not output-profile selection. Average coverage uses antialiased separations at up to 600 dpi, adapting to raster limits with a default floor of 72 dpi. TAC and previews use separate sampling. Fine marks can still differ from geometric area and press output.
- Local fonts/assets; optional Google Analytics loads only after consent, with advertising features disabled. Language/units and the analytics choice are browser preferences; PDFs/results are not saved in localStorage. See the translated privacy pages for provider/contact/operational limitations.

## Source and verification

app.py serves API/public routes. workload.py, lifetime.py, outcomes.py, pdf_colors.py and localization.py provide workload limits, source leases, private aggregate outcomes, bounded colour inspection and initial translation rendering. heatmap.py and channel_preview.py provide ink-limit and separation-mask images. static/index.html contains the UI and shared JSON translation catalog: keep it valid JSON. Both server/browser use that catalog; `data-i18n-html` strings are trusted application markup, never PDF data. Supporting pages are translated static HTML. Current integration scripts are add-seven-languages.py and prepare-main-release.py. Earlier session generators describe historical transformations.

Run `python -m unittest discover -s tests` with Ghostscript available and `node --test tests/analytics*.mjs` for consent/workflow checks. Inspector-specific browser checks are in `scripts/pdf-inspector-browser-check.cjs`; generate their owned sample with `scripts/build-inspector-fixture.py`. Run `node scripts/accuracy-browser-check.cjs` with TEST_BASE_URL set to the local server for batch, numeric selection, deletion and export checks. Tests use synthetic PDF fixtures. Locale/support integration scripts are `scripts/localize-pdf-inspector.py` and `scripts/update-inspector-support.py`. Older generators record historical transformations; review their assumptions before replaying them over the current catalog.

## Release

Build the complete backend/static bundle with the Dockerfile. Keep one worker, use a writable temporary volume, and configure request/resource limits and a verified reverse-proxy peer before accepting traffic. The supplied deploy/compose-main.yml is a reference for the resource-bounded service; adapt its image name and loopback port to your environment. Verify the deployed source, TLS route, privacy/cleanup, main PDF workflow and rollback before releasing.

## License

AGPL-3.0; Ghostscript is used under its AGPL license. Source: https://github.com/inkcoverage/inkcoverage.
