# lamaPhotoResizer — lamaStudio.pk

A fully client-side (no server, no upload) bulk photo resizer, background filler, and
target-file-size compressor. Everything runs in the visitor's browser using the Canvas
API and [JSZip](https://stuk.github.io/jszip/).

## File structure

```
lamaPhotoResizer/
├── index.html      # Layout: topbar, settings sidebar, dropzone, preview grid
├── style.css        # Design system + responsive dashboard styling
├── app.js            # All logic: rendering, compression loop, presets, ZIP export
└── README.md         # This file
```

No build step, no `node_modules`, no bundler — it's plain HTML/CSS/JS plus one CDN
script tag for JSZip. That makes it trivial to host anywhere, including a static
folder on `lamaStudio.pk`.

## Running it locally

Because the app uses `fetch`-free, purely local file APIs, you can open `index.html`
directly by double-clicking it in most browsers. If your browser blocks local
`<script>` execution under `file://`, serve it with any static file server, e.g.:

```bash
cd lamaPhotoResizer
python3 -m http.server 8080
# then open http://localhost:8080 in your browser
```

or, with Node installed:

```bash
npx serve .
```

## Deploying to lamaStudio.pk

This is a static site — upload the four files above to any static host (shared
hosting `public_html`, Netlify, Vercel, GitHub Pages, Cloudflare Pages, etc.) and
point your domain at it. No environment variables or backend config needed.

## How the core features work

- **Bulk upload** — drag-and-drop or click-to-browse accepts multiple
  `.jpg/.jpeg/.png/.webp` files at once; each becomes a card in the preview grid.
- **Live before/after preview** — each card shows the original next to the processed
  result, with a spinner while it's being encoded and a stamp mark once it lands
  inside your target size.
- **Background fill** — the processed canvas is filled with your chosen color
  (White / Blue / Navy) before the photo is drawn on top, "contain-fit" (never
  cropped or stretched). Practically, this fill shows up in two situations:
  - **Transparent PNGs** — any transparent pixels are replaced by the solid color.
  - **Letterboxing** — if your target width/height ratio doesn't match the photo's
    original ratio, the fill color shows in the padding around the photo.
  - **Important honesty note:** this is a solid-color fill, not AI background
    *removal*. It doesn't detect and cut out a person from a busy background —
    that requires a machine-learning segmentation model, which is a meaningfully
    bigger feature (and typically needs a server or a large in-browser model) than
    a canvas fill. If you want true subject cutout + background replacement for
    ordinary photos (not just transparent PNGs), that's a good "v2" feature to
    scope separately — happy to help design that when you're ready.
- **Dimensions** — pick a document preset (passport, CNIC form, square ID, etc.) or
  enter custom width/height in pixels. "Lock aspect ratio" derives height from width
  and each photo's own original ratio instead of a fixed height.
- **Target file size compressor** — for JPEG/WebP output, the app binary-searches
  the encoder quality (0.02–0.97) for up to 9 rounds per photo until the resulting
  file lands inside your Min–Max KB range, keeping the closest result it finds even
  if the exact range isn't reachable. PNG is lossless (the browser ignores a
  "quality" value for PNG), so for PNG output the app reports the natural file size
  and flags it if it's outside your target range, rather than silently changing your
  requested pixel dimensions.
- **Presets** — "Save as my default" writes the current Background / Dimensions /
  Target size / Output format to `localStorage`. On every future visit (and for
  every new photo added in the same session) that configuration is loaded and
  applied automatically until you change and re-save it.
- **Export** — each card has its own "Download" button, and "Download all as .zip"
  bundles every processed photo (auto-renamed to avoid collisions) via JSZip.

## Packaging into a downloadable .zip

From the project's parent directory:

```bash
cd /path/to
zip -r lamaPhotoResizer.zip lamaPhotoResizer -x "*.DS_Store"
```

(On Windows, right-click the `lamaPhotoResizer` folder → "Send to" → "Compressed
(zipped) folder", or use `Compress-Archive`:
`Compress-Archive -Path lamaPhotoResizer -DestinationPath lamaPhotoResizer.zip`.)

## Browser support notes

- Uses `canvas.toBlob`, `URL.createObjectURL`, and CSS `color-mix()` — all
  supported in current Chrome, Edge, Firefox, and Safari.
- WebP output quality control works in all evergreen browsers; if you need to
  support very old browsers, prefer JPEG as the output format.
