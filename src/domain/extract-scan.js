/**
 * Image/PDF → text via vision / Tesseract / pdf.js, then chord extraction.
 * Ported from backend/chords.js for the main app module graph.
 */

import {
  extractChordsFromText,
  extractChordSymbols,
  extractionResultFromSymbols,
  normalizeChordList
} from './extract-text.js';

let ocrWorkerPromise = null;
const VISION_MIN_WIDTH = 1400;

function pdfjs() {
  return typeof window !== 'undefined' ? window.pdfjsLib : null;
}

function tesseract() {
  return typeof window !== 'undefined' ? window.Tesseract : null;
}

export function ensurePdfWorker() {
  const lib = pdfjs();
  if (lib?.GlobalWorkerOptions && !lib.GlobalWorkerOptions.workerSrc) {
    lib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
}

export function isAllowedLibraryFile(file) {
  if (!file?.name) return false;
  const name = file.name.toLowerCase();
  return (
    name.endsWith('.pdf') ||
    name.endsWith('.png') ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.webp') ||
    name.endsWith('.txt') ||
    (file.type || '').startsWith('image/') ||
    file.type === 'application/pdf' ||
    file.type === 'text/plain' ||
    file.type === 'image/webp'
  );
}

export function libraryFileType(file) {
  const name = String(file?.name || '').toLowerCase();
  if (name.endsWith('.pdf') || file?.type === 'application/pdf') return 'pdf';
  if (name.endsWith('.txt') || file?.type === 'text/plain') return 'text';
  return 'image';
}

function loadImageElement(source) {
  if (source instanceof HTMLCanvasElement) return Promise.resolve(source);
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = typeof source === 'string' ? source : URL.createObjectURL(source);
    img.onload = () => {
      if (typeof source !== 'string') URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => reject(new Error('Could not read this image.'));
    img.src = url;
  });
}

function drawSourceToCanvas(source, targetWidth) {
  return loadImageElement(source).then((img) => {
    const width = img.width || 1;
    const height = img.height || 1;
    let scale = 1;
    if (targetWidth && width < targetWidth) scale = targetWidth / width;
    if (width > 2400) scale = Math.min(scale, 2400 / width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  });
}

export function canvasForOcr(source) {
  return drawSourceToCanvas(source, 2000).then((canvas) => {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = image.data;
    const rowDark = [];
    const sample = 2;
    for (let y = 0; y < canvas.height; y++) {
      let dark = 0;
      let count = 0;
      for (let x = 0; x < canvas.width; x += sample) {
        const i = (y * canvas.width + x) * 4;
        if (data[i] < 80 && data[i + 1] < 80 && data[i + 2] < 80) dark++;
        count++;
      }
      rowDark[y] = count > 0 && dark / count > 0.62;
    }
    for (let y = 0; y < canvas.height; y++) {
      if (!rowDark[y]) continue;
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 255;
      }
    }
    let min = 255;
    let max = 0;
    for (let p = 0; p < data.length; p += 16) {
      if (data[p] < min) min = data[p];
      if (data[p] > max) max = data[p];
    }
    const range = Math.max(1, max - min);
    for (let p = 0; p < data.length; p += 4) {
      const value = Math.max(0, Math.min(255, ((data[p] - min) * 255) / range));
      data[p] = data[p + 1] = data[p + 2] = value;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  });
}

function canvasToVisionDataUrl(canvas) {
  // JPEG keeps payloads smaller and avoids occasional upstream token errors on PNG.
  return canvasToJpegDataUrl(canvas, 0.9);
}

/**
 * Upscale low-res sheet scans for vision chord extraction.
 * @param {Blob|File|HTMLCanvasElement|string} source
 * @returns {Promise<string>}
 */
export function canvasDataUrlForVision(source) {
  return drawSourceToCanvas(source, VISION_MIN_WIDTH).then(canvasToVisionDataUrl);
}

/**
 * Full page + lower crop helps catch late-page labels on multi-system sheets.
 * @param {Blob|File|HTMLCanvasElement|string} source
 * @returns {Promise<string[]>}
 */
export function visionDataUrlsFromSource(source) {
  return drawSourceToCanvas(source, VISION_MIN_WIDTH).then((canvas) => {
    const urls = [canvasToVisionDataUrl(canvas)];
    if (canvas.height > canvas.width * 0.85) {
      const y0 = Math.floor(canvas.height * 0.42);
      const crop = document.createElement('canvas');
      crop.width = canvas.width;
      crop.height = Math.max(1, canvas.height - y0);
      const ctx = crop.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, crop.width, crop.height);
      ctx.drawImage(
        canvas,
        0,
        y0,
        canvas.width,
        crop.height,
        0,
        0,
        crop.width,
        crop.height
      );
      urls.push(canvasToVisionDataUrl(crop));
    }
    return urls;
  });
}

/**
 * @param {string|string[]} imageDataUrlOrUrls
 * @param {{ retries?: number }} [opts]
 * @returns {Promise<string[]>}
 */
export async function extractChordsViaVision(imageDataUrlOrUrls, opts = {}) {
  const urls = Array.isArray(imageDataUrlOrUrls)
    ? imageDataUrlOrUrls.filter(Boolean)
    : [imageDataUrlOrUrls].filter(Boolean);
  const retries = Math.max(1, Number(opts.retries) || 3);
  let lastErr = null;

  for (let attempt = 0; attempt < retries; attempt++) {
    let res;
    try {
      res = await fetch('/api/assistant/extract-chords', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          urls.length > 1 ? { imageDataUrls: urls } : { imageDataUrl: urls[0] }
        )
      });
    } catch {
      lastErr = new Error('Could not reach chord vision. Is the Riffle server running?');
      lastErr.code = 'NETWORK';
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      continue;
    }

    const raw = await res.text();
    let data = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = {};
    }

    if (!res.ok) {
      const looksLikeHtml = /^\s*</.test(raw || '');
      const message = looksLikeHtml
        ? 'Chord vision API not found. Restart with npm start.'
        : data?.error || 'Chord vision failed.';
      lastErr = new Error(typeof message === 'string' ? message : 'Chord vision failed.');
      lastErr.code = data?.code || `HTTP_${res.status}`;
      // Retry transient upstream failures.
      if (res.status >= 500 || /internal error/i.test(String(message))) {
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        continue;
      }
      throw lastErr;
    }

    return normalizeChordList(Array.isArray(data.chords) ? data.chords : []);
  }

  throw lastErr || new Error('Chord vision failed.');
}

function recognizeCanvas(worker, canvas, mode) {
  return worker
    .setParameters({ tessedit_pageseg_mode: mode })
    .then(() => worker.recognize(canvas))
    .then((result) => (result && result.data && result.data.text) || '');
}

export function recognizeImage(source) {
  const Tess = tesseract();
  if (!Tess) return Promise.reject(new Error('Chord reader failed to load (Tesseract).'));
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = Tess.createWorker('eng').catch((err) => {
      ocrWorkerPromise = null;
      throw err;
    });
  }
  return Promise.all([ocrWorkerPromise, canvasForOcr(source)]).then(([worker, canvas]) =>
    recognizeCanvas(worker, canvas, '11').then((sparseText) => {
      if (extractChordSymbols(sparseText).length >= 2) return sparseText;
      return recognizeCanvas(worker, canvas, '6').then((blockText) =>
        extractChordSymbols(blockText).length > extractChordSymbols(sparseText).length
          ? blockText
          : sparseText
      );
    })
  );
}

function linesFromPdfContent(content) {
  const buckets = [];
  content.items.forEach((item) => {
    if (!item.str || !String(item.str).trim()) return;
    const y = item.transform ? item.transform[5] : 0;
    const x = item.transform ? item.transform[4] : 0;
    let bucket = null;
    for (let i = 0; i < buckets.length; i++) {
      if (Math.abs(buckets[i].y - y) <= 4) {
        bucket = buckets[i];
        break;
      }
    }
    if (!bucket) {
      bucket = { y, items: [] };
      buckets.push(bucket);
    }
    bucket.items.push({ x, str: item.str });
  });
  buckets.sort((a, b) => b.y - a.y);
  return buckets
    .map((bucket) => {
      bucket.items.sort((a, b) => a.x - b.x);
      return bucket.items.map((item) => item.str).join(' ');
    })
    .join('\n');
}

export function embeddedTextFromPdf(file) {
  ensurePdfWorker();
  const lib = pdfjs();
  if (!lib) return Promise.reject(new Error('Chord reader failed to load (pdf.js).'));
  return file
    .arrayBuffer()
    .then((buffer) => lib.getDocument({ data: new Uint8Array(buffer) }).promise)
    .then((pdf) => {
      const pageCount = Math.min(pdf.numPages, 5);
      const collected = [];
      function readPage(index) {
        if (index > pageCount) return Promise.resolve(collected.join('\n'));
        return pdf.getPage(index).then((page) =>
          page.getTextContent().then((content) => {
            collected.push(linesFromPdfContent(content));
            return readPage(index + 1);
          })
        );
      }
      return readPage(1);
    });
}

export function textFromPdf(file) {
  return embeddedTextFromPdf(file).then((text) => {
    if (extractChordSymbols(text).length >= 2) return text;
    return pdfFirstPageCanvas(file)
      .then((canvas) => (canvas ? recognizeImage(canvas) : ''))
      .then((ocrText) =>
        extractChordSymbols(ocrText).length > extractChordSymbols(text).length ? ocrText : text
      );
  });
}

async function visionChordsFromSource(source) {
  try {
    const urls = await visionDataUrlsFromSource(source);
    // Separate calls merge more reliably than one multi-image prompt
    // (late-page labels like B7 were getting dropped).
    const batches = await Promise.all(
      urls.map((url) => extractChordsViaVision(url).catch(() => []))
    );
    return normalizeChordList(batches.flat());
  } catch {
    return [];
  }
}

async function pdfFirstPageCanvas(file) {
  ensurePdfWorker();
  const lib = pdfjs();
  if (!lib) return null;
  const buffer = await file.arrayBuffer();
  const pdf = await lib.getDocument({ data: new Uint8Array(buffer) }).promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 2.2 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas;
}

/**
 * @param {File} file
 * @returns {Promise<{ text: string, result: ReturnType<typeof extractChordsFromText>, source?: string }>}
 */
export async function detectChordsFromFile(file) {
  const type = libraryFileType(file);
  if (type === 'text') {
    const text = await file.text();
    return { text, result: extractChordsFromText(text), source: 'text' };
  }

  // Prefer vision for scans — Tesseract alone fails on dense low-res sheet music.
  if (type === 'image') {
    const visionChords = await visionChordsFromSource(file);
    if (visionChords.length) {
      return {
        text: visionChords.join(' '),
        result: extractionResultFromSymbols(visionChords),
        source: 'vision'
      };
    }
    const text = await recognizeImage(file);
    return { text, result: extractChordsFromText(text), source: 'ocr' };
  }

  // PDF: embedded text → vision on page 1 → OCR.
  const embeddedText = await embeddedTextFromPdf(file).catch(() => '');
  const embeddedResult = extractChordsFromText(embeddedText);
  if (embeddedResult.status === 'ok' && embeddedResult.candidates.length >= 2) {
    return { text: embeddedText, result: embeddedResult, source: 'pdf-text' };
  }

  const pageCanvas = await pdfFirstPageCanvas(file).catch(() => null);
  if (pageCanvas) {
    const visionChords = await visionChordsFromSource(pageCanvas);
    if (visionChords.length) {
      return {
        text: visionChords.join(' '),
        result: extractionResultFromSymbols(visionChords),
        source: 'vision'
      };
    }
    const ocrText = await recognizeImage(pageCanvas).catch(() => '');
    const ocrResult = extractChordsFromText(ocrText);
    if (ocrResult.candidates.length > embeddedResult.candidates.length) {
      return { text: ocrText, result: ocrResult, source: 'ocr' };
    }
  }

  return {
    text: embeddedText || '',
    result: embeddedResult,
    source: 'pdf-text'
  };
}

/**
 * Read file as data URL when under cap.
 * @param {File} file
 * @param {number} cap
 */
export function readFileAsDataUrl(file, cap) {
  if (file.size > cap) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {number} [quality]
 */
function canvasToJpegDataUrl(canvas, quality = 0.72) {
  try {
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    return canvas.toDataURL('image/png');
  }
}

/**
 * Render PDF pages to JPEG data URLs for in-app preview / fullscreen.
 * @param {File} file
 * @param {{ maxPages?: number, maxBytes?: number, scale?: number }} [opts]
 * @returns {Promise<string[]>}
 */
export async function renderPdfPagesAsDataUrls(file, opts = {}) {
  ensurePdfWorker();
  const lib = pdfjs();
  if (!lib) throw new Error('Chord reader failed to load (pdf.js).');
  const maxPages = Math.max(1, Number(opts.maxPages) || 12);
  const maxBytes = Number(opts.maxBytes) || Math.floor(4 * 1024 * 1024);
  const scale = Number(opts.scale) || 1.35;
  const buffer = await file.arrayBuffer();
  const pdf = await lib.getDocument({ data: new Uint8Array(buffer) }).promise;
  const pageCount = Math.min(pdf.numPages, maxPages);
  const pages = [];
  let totalBytes = 0;

  for (let index = 1; index <= pageCount; index++) {
    const page = await pdf.getPage(index);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    let quality = 0.72;
    let dataUrl = canvasToJpegDataUrl(canvas, quality);
    let bytes = Math.ceil(((dataUrl.split(',')[1] || '').length * 3) / 4);
    while (bytes > 650_000 && quality > 0.4) {
      quality -= 0.1;
      dataUrl = canvasToJpegDataUrl(canvas, quality);
      bytes = Math.ceil(((dataUrl.split(',')[1] || '').length * 3) / 4);
    }
    if (totalBytes + bytes > maxBytes) break;
    pages.push(dataUrl);
    totalBytes += bytes;
  }
  return pages;
}

/**
 * @param {File} file
 * @param {number} [cap]
 */
export async function readImageAsPreviewDataUrl(file, cap = Math.floor(1.5 * 1024 * 1024)) {
  if (!file) return null;
  if (file.size <= cap) {
    return readFileAsDataUrl(file, cap);
  }
  const img = await loadImageElement(file);
  const maxEdge = 1600;
  const scale = Math.min(1, maxEdge / Math.max(img.width, img.height, 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvasToJpegDataUrl(canvas, 0.75);
}

/**
 * Build preview page data URLs for an imported library file.
 * @param {File} file
 * @param {{ maxPages?: number, maxBytes?: number }} [opts]
 */
export async function mediaPagesFromFile(file, opts = {}) {
  const type = libraryFileType(file);
  if (type === 'pdf') {
    return renderPdfPagesAsDataUrls(file, opts);
  }
  if (type === 'image') {
    const url = await readImageAsPreviewDataUrl(file);
    return url ? [url] : [];
  }
  return [];
}
