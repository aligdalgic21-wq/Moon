# Moon — PDF editing and Smart Digital Workspace

**Moon** is a clean, high-contrast web workspace built with React, TypeScript, Tailwind CSS, Vite, `pdf-lib`, and `pdfjs-dist`, ready for both **Netlify** and **Cloudflare Workers**.

## Included Tools
- **MoonPDF**: Multi-page PDF viewer & editor with text annotations (6–100px custom font sizes), highlights, permanent redactions, freehand drawing/signatures, stamps, review notes, diagonal watermarks, page rotation/reordering/duplication/deletion, PDF merge, page split/extract, Images-to-PDF conversion, full-text search, and flattened PDF export.
- **MoonDoc**: Ribbon-driven document studio with 30 curated fonts, 6–100px custom font size picker (presets + manual input), headings/styles, tables, images, page setup (Letter/A4, margins, headers/footers), find & replace, review comments, themed templates, and export to PDF (plus one-click **Open in MoonPDF**), HTML, and Markdown.
- **MoonSlide**: Widescreen presentation studio with slide filmstrip, drag-and-resize text/shapes/images, 30 curated fonts, 6–100px typography controls, themed slide templates, transitions, speaker notes, live fullscreen Presentation Mode (with pointer & keyboard shortcuts), and PDF export.
- **MoonSheet**: Multi-tab spreadsheet workbook with formula evaluation (`SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `COUNTA`, `MEDIAN`, `IF`, `SUMIF`, `COUNTIF`, `ROUND`, `ABS`, `CONCAT`, `TODAY`, arithmetic & comparisons), drag-to-select cell ranges, number formatting, sorting, interactive Charts & Graphics Studio (Column, Bar, Line, Area, Pie, Donut, and Scatter charts with draggable/resizable sheet cards, multi-series selection, editorial color palettes, and PNG/SVG export), themed templates, and CSV import/export.
- **Productivity Utilities**: Command Palette (`Ctrl+K`), Quick Scratchpad sticky notes (`Ctrl+.`), Pomodoro Focus Timer, Keyboard Shortcuts guide, Settings page, and local auto-saving Workspace Vault.

## Local Development
```bash
npm install
npm run dev
```

## Deploying to Cloudflare Workers
- Configured with `cloudflare.config.ts`, `@cloudflare/vite-plugin`, Workers Static Assets (`single-page-application` fallback), `/api/health` Worker route (`worker/index.ts`), and full Workers Observability (logs & traces).
- Build and verify locally:
```bash
npm run cf:build
npx cf deploy --dry-run
```
- Deploy live:
```bash
npx cf auth login
npm run cf:deploy
```
- `.cloudflare/` is listed in `.gitignore` so local build output and state are never committed.

## Deploying to Netlify
- **Build command:** `npm run build`
- **Publish directory:** `dist`
- Configured in `netlify.toml` with SPA routing, security headers, and `esbuild` function bundling.
- `.netlify/` is listed in `.gitignore` so linking local state is never committed.
