# Moon — PDF editing and Smart Digital Workspace

**Moon** is a clean, high-contrast, local-first web workspace built with React, TypeScript, Tailwind CSS, Vite, `pdf-lib`, and `pdfjs-dist`.

- **Website:** [https://moon-digital-workspace.com](https://moon-digital-workspace.com)
- **Repository:** [https://github.com/aligdalgic21-wq/Moon](https://github.com/aligdalgic21-wq/Moon)

## Included Tools
- **MoonPDF**: Multi-page PDF viewer & editor with text annotations (6–100px custom font sizes), highlights, permanent redactions, freehand drawing/signatures, stamps, review notes, diagonal watermarks, page rotation/reordering/duplication/deletion, PDF merge, page split/extract, Images-to-PDF conversion, full-text search, and flattened PDF export.
- **MoonDoc**: Ribbon-driven document studio with 30 curated fonts, 6–100px custom font size picker (presets + manual input), headings/styles, tables, images, page setup (Letter/A4, margins, headers/footers), find & replace, review comments, themed templates, and export to PDF (plus one-click **Open in MoonPDF**), HTML, and Markdown.
- **MoonSlide**: Widescreen presentation studio with slide filmstrip, drag-and-resize text/shapes/images, 30 curated fonts, 6–100px typography controls, themed slide templates, transitions, speaker notes, live fullscreen Presentation Mode (with pointer & keyboard shortcuts), and PDF export.
- **MoonSheet**: Multi-tab spreadsheet workbook with formula evaluation (`SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `COUNTA`, `MEDIAN`, `IF`, `SUMIF`, `COUNTIF`, `ROUND`, `ABS`, `CONCAT`, `TODAY`, arithmetic & comparisons), drag-to-select cell ranges, number formatting, sorting, interactive Charts & Graphics Studio (Column, Bar, Line, Area, Pie, Donut, and Scatter charts with draggable/resizable sheet cards, multi-series selection, editorial color palettes, and PNG/SVG export), themed templates, and CSV import/export.
- **Productivity Utilities**: Command Palette (`Ctrl+K`), Quick Scratchpad sticky notes (`Ctrl+.`), Pomodoro Focus Timer, Keyboard Shortcuts guide, Settings page, and local auto-saving Workspace Vault.

## Privacy & Offline-First Design
- All documents, PDFs, annotations, folders, and settings stay **locally inside your browser** (`localStorage`, `IndexedDB`, and offline `Cache Storage`) and are never uploaded to remote servers.
- Works offline via a built-in Service Worker with portable `.json` workspace backup export/import in **Settings → Storage & Backup**.
- Legal pages are available at `/privacy`, `/terms`, `/legal`, and `/licenses`.
