# Vendored browser libraries

Pinned copies used by `riffle_web_app.html` / `src/domain/extract-scan.js` (BAD-003).

| Path | Source | Version |
|------|--------|---------|
| `pdfjs/pdf.min.js` | pdf.js | 3.11.174 |
| `pdfjs/pdf.worker.min.js` | pdf.js worker | 3.11.174 |
| `tesseract/tesseract.min.js` | tesseract.js | 5.1.1 |
| `tesseract/worker.min.js` | tesseract.js worker | 5.1.1 |
| `tesseract/tesseract-core-lstm.wasm.js` | tesseract.js-core (LSTM) | matching 5.x |
| `tesseract/lang/eng.traineddata.gz` | `@tesseract.js-data/eng` best_int | 4.0.0_best_int |

Do not load these from CDN in the app shell.
