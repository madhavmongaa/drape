# DRAPE — Editorial Lookbook Studio

An offline-first fashion archive, lookboard studio, outfit stylist, and lookbook exporter built with React 19, TypeScript, Konva, IndexedDB, and optional Gemini vision/styling.

## Features

- **Local Wardrobe Archive (`IndexedDB`)**: 12-piece starter wardrobe plus drag/drop, file picker, and clipboard paste uploads (JPG, PNG, WebP, HEIC fallback), sequential processing, 480 px thumbnails, and `deltaE` colour palette extraction.
- **Photo Cleanup**: Original (always preserved), 4:5 Framed with sampled border fill, and Web Worker Cutout with 1 px edge feathering and >95% / <5% background guardrails.
- **Editorial Board Canvas (`Konva`)**: `1080×1350` (4:5) and `1920×1080` (16:9) boards with aspect-locked corner resize, side-handle crop, `4°` rotation snap, `8 px` screen-space snap guides, inline double-click text editing, live auto-price (`₹` in JetBrains Mono), live weighted colour strip, and 4 auto-arrange magazine templates.
- **Offline + Gemini Stylist**: Parses natural-language briefs (`₹18k`, `1.2 lakh`, occasion, weather, earth tones/monochrome), scores 4- and 5-piece outfits locally, writes 3-sentence proportion/colour/weather reasons, and optionally upgrades tags and styling via `/api/analyze` and `/api/style` with strict validation and instant offline fallback.
- **Export, Lookbook & Sharing**: Offscreen `1×` / `2×` PNG export, full-screen swipe/keyboard `LookbookViewer`, compressed read-only share links (`?view=lookbook#s=...`), and `.drape.json` archive backup/import.

## Running Locally

```bash
npm install
npm run dev
```

Run checks and tests:

```bash
npm run check   # tsc --noEmit, Vitest unit tests, Vite production build
npm run e2e     # Playwright end-to-end suite against Vite preview
```

## Environment Variables (Optional)

Copy `.env.example` to `.env.local` if you want Gemini auto-tagging and AI styling. The app works completely offline without any key.

- `GEMINI_API_KEY` — Google Gemini API key (server-side only; never exposed to the browser)
- `GEMINI_MODEL` — Primary model (default `gemini-4-hydrogen`)
- `GEMINI_FALLBACK_MODEL` — Fallback model (default `gemini-3.5-flash-lite`)

## Photo Credits

The 12 starter garments use locally generated editorial placeholder swatches (`src/data/starter.ts`) so the app runs offline with zero external network requests.
