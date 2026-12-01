/**
 * Image/PDF → text via Tesseract / pdf.js, then chord extraction.
 * Ported from backend/chords.js for the main app module graph.
 */

import { extractChordsFromText, extractChordSymbols } from './extract-text.js';

let ocrWorkerPromise = null;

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

export function canvasForOcr(source) {
  return loadImageElement(source).then((img) => {
    const width = img.width;
    const height = img.height;
    let scale = 1;
    if (width < 1600) scale = Math.min(3, 1600 / Math.max(width, 1));
    if (width > 2200) scale = 2200 / width;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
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

export function textFromPdf(file) {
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
      return readPage(1).then((text) => {
        if (extractChordSymbols(text).length >= 2) return text;
        return pdf
          .getPage(1)
          .then((page) => {
            const viewport = page.getViewport({ scale: 2 });
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            return page.render({ canvasContext: ctx, viewport }).promise.then(() =>
              recognizeImage(canvas)
            );
          })
          .then((ocrText) =>
            extractChordSymbols(ocrText).length > extractChordSymbols(text).length ? ocrText : text
          );
      });
    });
}

/**
 * @param {File} file
 * @returns {Promise<{ text: string, result: ReturnType<typeof extractChordsFromText> }>}
 */
export async function detectChordsFromFile(file) {
  const type = libraryFileType(file);
  let text = '';
  if (type === 'text') {
    text = await file.text();
  } else if (type === 'pdf') {
    text = await textFromPdf(file);
  } else {
    text = await recognizeImage(file);
  }
  return { text, result: extractChordsFromText(text) };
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
