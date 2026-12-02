/**
 * Canvas editor for a single sheet-music page (draw / highlight / erase / crop).
 * Base sheet and user marks stay on separate layers so erase only removes ink.
 */

/**
 * @param {HTMLCanvasElement} canvas display canvas
 * @param {{ onDirty?: () => void }} [opts]
 */
export function createSheetPageEditor(canvas, opts = {}) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const baseLayer = document.createElement('canvas');
  const inkLayer = document.createElement('canvas');
  const highlightLayer = document.createElement('canvas');
  const baseCtx = baseLayer.getContext('2d', { willReadFrequently: true });
  const inkCtx = inkLayer.getContext('2d', { willReadFrequently: true });
  const highlightCtx = highlightLayer.getContext('2d', { willReadFrequently: true });

  let tool = 'draw';
  let color = '#000000';
  /** Brush size multiplier, 0.25–3 (1 = default). */
  let brushScale = 1;
  let interactive = false;
  let drawing = false;
  let lastX = 0;
  let lastY = 0;
  /** @type {Array<{ ink: ImageData, highlight: ImageData, width: number, height: number, base?: ImageData }>} */
  let undoStack = [];
  /** Crop frame in bitmap coords: left/top/right/bottom */
  let cropBox = null;
  /** @type {string|null} */
  let cropHandle = null;
  let dirty = false;

  function markDirty() {
    dirty = true;
    opts.onDirty?.();
  }

  function resizeLayers(width, height) {
    for (const layer of [baseLayer, inkLayer, highlightLayer, canvas]) {
      layer.width = width;
      layer.height = height;
    }
  }

  function composite() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(baseLayer, 0, 0);
    // Fixed transparency — overlapping highlight strokes don't get darker.
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.drawImage(highlightLayer, 0, 0);
    ctx.restore();
    ctx.drawImage(inkLayer, 0, 0);
    if (tool === 'crop' && cropBox) drawCropChrome();
  }

  function pushUndo() {
    try {
      undoStack.push({
        width: canvas.width,
        height: canvas.height,
        ink: inkCtx.getImageData(0, 0, inkLayer.width, inkLayer.height),
        highlight: highlightCtx.getImageData(
          0,
          0,
          highlightLayer.width,
          highlightLayer.height
        ),
        base: baseCtx.getImageData(0, 0, baseLayer.width, baseLayer.height)
      });
      if (undoStack.length > 24) undoStack.shift();
    } catch {
      // ignore quota errors on huge canvases
    }
  }

  function pointerPos(event) {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width);
    const cssH = Math.max(1, rect.height);
    const bitmapW = Math.max(1, canvas.width);
    const bitmapH = Math.max(1, canvas.height);
    const fit = Math.min(cssW / bitmapW, cssH / bitmapH);
    const drawnW = bitmapW * fit;
    const drawnH = bitmapH * fit;
    const offsetX = (cssW - drawnW) / 2;
    const offsetY = (cssH - drawnH) / 2;
    return {
      x: ((event.clientX - rect.left) - offsetX) / fit,
      y: ((event.clientY - rect.top) - offsetY) / fit,
      fit
    };
  }

  function handleHitSize() {
    return Math.max(18, Math.min(canvas.width, canvas.height) * 0.03);
  }

  function hitCropHandle(x, y) {
    if (!cropBox) return null;
    const { left, top, right, bottom } = cropBox;
    const hs = handleHitSize();
    const near = (a, b) => Math.abs(a - b) <= hs;
    const inX = x >= left - hs && x <= right + hs;
    const inY = y >= top - hs && y <= bottom + hs;
    if (!inX || !inY) return null;
    const onL = near(x, left);
    const onR = near(x, right);
    const onT = near(y, top);
    const onB = near(y, bottom);
    if (onT && onL) return 'nw';
    if (onT && onR) return 'ne';
    if (onB && onL) return 'sw';
    if (onB && onR) return 'se';
    if (onT) return 'n';
    if (onB) return 's';
    if (onL) return 'w';
    if (onR) return 'e';
    return null;
  }

  function cursorForHandle(handle) {
    switch (handle) {
      case 'n':
      case 's':
        return 'ns-resize';
      case 'e':
      case 'w':
        return 'ew-resize';
      case 'ne':
      case 'sw':
        return 'nesw-resize';
      case 'nw':
      case 'se':
        return 'nwse-resize';
      default:
        return 'crosshair';
    }
  }

  function ensureCropBox() {
    if (!cropBox) {
      cropBox = {
        left: 0,
        top: 0,
        right: canvas.width,
        bottom: canvas.height
      };
    }
  }

  function drawCropChrome() {
    if (!cropBox) return;
    const { left, top, right, bottom } = cropBox;
    const w = right - left;
    const h = bottom - top;
    ctx.save();
    ctx.fillStyle = 'rgba(28, 23, 18, 0.45)';
    ctx.fillRect(0, 0, canvas.width, top);
    ctx.fillRect(0, bottom, canvas.width, canvas.height - bottom);
    ctx.fillRect(0, top, left, h);
    ctx.fillRect(right, top, canvas.width - right, h);
    ctx.strokeStyle = '#d4894a';
    ctx.lineWidth = Math.max(2, canvas.width * 0.0025);
    ctx.setLineDash([]);
    ctx.strokeRect(left + 0.5, top + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
    const hs = Math.max(10, handleHitSize() * 0.45);
    const handles = [
      [left, top],
      [(left + right) / 2, top],
      [right, top],
      [right, (top + bottom) / 2],
      [right, bottom],
      [(left + right) / 2, bottom],
      [left, bottom],
      [left, (top + bottom) / 2]
    ];
    ctx.fillStyle = '#f3eee6';
    ctx.strokeStyle = '#d4894a';
    for (const [hx, hy] of handles) {
      ctx.beginPath();
      ctx.rect(hx - hs / 2, hy - hs / 2, hs, hs);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * @param {string|HTMLImageElement|HTMLCanvasElement} source
   */
  async function load(source) {
    const img = typeof source === 'string' ? await loadImage(source) : source;
    const width = Math.max(1, img.naturalWidth || img.width || 1);
    const height = Math.max(1, img.naturalHeight || img.height || 1);
    resizeLayers(width, height);
    baseCtx.fillStyle = '#ffffff';
    baseCtx.fillRect(0, 0, width, height);
    baseCtx.drawImage(img, 0, 0, width, height);
    inkCtx.clearRect(0, 0, width, height);
    highlightCtx.clearRect(0, 0, width, height);
    undoStack = [];
    cropBox = null;
    cropHandle = null;
    dirty = false;
    pushUndo();
    dirty = false;
    composite();
  }

  function setTool(next) {
    if (tool === 'crop' && next !== 'crop' && cropBox) {
      // Leaving crop without applying keeps current image; clear frame.
      cropBox = null;
      cropHandle = null;
    }
    tool = next;
    if (tool === 'crop') {
      ensureCropBox();
    } else {
      cropBox = null;
      cropHandle = null;
    }
    syncCursor();
    composite();
  }

  function setColor(next) {
    if (!next) return;
    color = String(next);
  }

  function setBrushScale(next) {
    const value = Number(next);
    brushScale = Number.isFinite(value) ? Math.min(3, Math.max(0.25, value)) : 1;
  }

  function setInteractive(enabled) {
    interactive = Boolean(enabled);
    drawing = false;
    cropHandle = null;
    if (!interactive) {
      // Keep crop frame only while actively editing with crop tool.
      if (tool !== 'crop') cropBox = null;
    }
    syncCursor();
    composite();
  }

  function syncCursor(hoverHandle = null) {
    if (!interactive) {
      canvas.style.cursor = '';
      return;
    }
    if (tool === 'crop') {
      canvas.style.cursor = cursorForHandle(hoverHandle || cropHandle);
      return;
    }
    canvas.style.cursor = tool === 'erase' ? 'cell' : 'crosshair';
  }

  function brushWidthPx() {
    const longEdge = Math.max(canvas.width, canvas.height, 1);
    const unit = longEdge * 0.01;
    if (tool === 'highlight') return Math.max(6, unit * 2.4 * brushScale);
    if (tool === 'erase') return Math.max(6, unit * 2.1 * brushScale);
    return Math.max(2, unit * brushScale);
  }

  function paintOn(targetCtx, x0, y0, x1, y1, { color: strokeColor, width, erase = false }) {
    targetCtx.save();
    targetCtx.lineCap = 'round';
    targetCtx.lineJoin = 'round';
    targetCtx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
    targetCtx.strokeStyle = strokeColor;
    targetCtx.fillStyle = strokeColor;
    targetCtx.lineWidth = width;
    if (x0 === x1 && y0 === y1) {
      targetCtx.beginPath();
      targetCtx.arc(x0, y0, width / 2, 0, Math.PI * 2);
      targetCtx.fill();
    } else {
      targetCtx.beginPath();
      targetCtx.moveTo(x0, y0);
      targetCtx.lineTo(x1, y1);
      targetCtx.stroke();
    }
    targetCtx.restore();
  }

  function paintStroke(x0, y0, x1, y1) {
    const width = brushWidthPx();
    if (tool === 'erase') {
      // Erase only user marks (ink + highlights), never the sheet.
      paintOn(inkCtx, x0, y0, x1, y1, { color: '#000', width, erase: true });
      paintOn(highlightCtx, x0, y0, x1, y1, { color: '#000', width, erase: true });
    } else if (tool === 'highlight') {
      // Opaque strokes on highlight layer; display alpha is applied once in composite().
      paintOn(highlightCtx, x0, y0, x1, y1, { color, width, erase: false });
    } else {
      paintOn(inkCtx, x0, y0, x1, y1, { color, width, erase: false });
    }
    composite();
  }

  function applyCropBox() {
    if (!cropBox) return;
    const left = Math.max(0, Math.floor(Math.min(cropBox.left, cropBox.right)));
    const top = Math.max(0, Math.floor(Math.min(cropBox.top, cropBox.bottom)));
    const right = Math.min(canvas.width, Math.ceil(Math.max(cropBox.left, cropBox.right)));
    const bottom = Math.min(canvas.height, Math.ceil(Math.max(cropBox.top, cropBox.bottom)));
    const w = right - left;
    const h = bottom - top;
    if (w < 8 || h < 8) {
      cropBox = { left: 0, top: 0, right: canvas.width, bottom: canvas.height };
      composite();
      return;
    }
    if (left === 0 && top === 0 && w === canvas.width && h === canvas.height) {
      composite();
      return;
    }
    pushUndo();
    const baseData = baseCtx.getImageData(left, top, w, h);
    const inkData = inkCtx.getImageData(left, top, w, h);
    const highlightData = highlightCtx.getImageData(left, top, w, h);
    resizeLayers(w, h);
    baseCtx.putImageData(baseData, 0, 0);
    inkCtx.putImageData(inkData, 0, 0);
    highlightCtx.putImageData(highlightData, 0, 0);
    cropBox = { left: 0, top: 0, right: w, bottom: h };
    markDirty();
    composite();
  }

  function moveCropHandle(x, y) {
    if (!cropBox || !cropHandle) return;
    const minSize = 24;
    let { left, top, right, bottom } = cropBox;
    if (cropHandle.includes('n')) top = Math.min(bottom - minSize, Math.max(0, y));
    if (cropHandle.includes('s')) bottom = Math.max(top + minSize, Math.min(canvas.height, y));
    if (cropHandle.includes('w')) left = Math.min(right - minSize, Math.max(0, x));
    if (cropHandle.includes('e')) right = Math.max(left + minSize, Math.min(canvas.width, x));
    cropBox = { left, top, right, bottom };
    composite();
  }

  function onPointerDown(event) {
    if (!interactive) return;
    if (event.button != null && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const { x, y } = pointerPos(event);
    if (tool === 'crop') {
      ensureCropBox();
      cropHandle = hitCropHandle(x, y);
      if (!cropHandle) {
        syncCursor();
        return;
      }
      drawing = true;
      syncCursor(cropHandle);
      canvas.setPointerCapture?.(event.pointerId);
      return;
    }
    pushUndo();
    drawing = true;
    lastX = x;
    lastY = y;
    paintStroke(x, y, x, y);
    markDirty();
    canvas.setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event) {
    if (!interactive) return;
    const { x, y } = pointerPos(event);
    if (!drawing) {
      if (tool === 'crop') {
        ensureCropBox();
        syncCursor(hitCropHandle(x, y));
      }
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (tool === 'crop' && cropHandle) {
      moveCropHandle(x, y);
      return;
    }
    paintStroke(lastX, lastY, x, y);
    lastX = x;
    lastY = y;
    markDirty();
  }

  function onPointerUp(event) {
    if (!interactive) return;
    if (!drawing) return;
    event.preventDefault();
    event.stopPropagation();
    drawing = false;
    try {
      canvas.releasePointerCapture?.(event.pointerId);
    } catch {
      // ignore
    }
    if (tool === 'crop' && cropHandle) {
      cropHandle = null;
      applyCropBox();
      syncCursor();
    }
  }

  function undo() {
    if (undoStack.length < 2) return false;
    undoStack.pop();
    const prev = undoStack[undoStack.length - 1];
    if (!prev) return false;
    if (prev.width !== canvas.width || prev.height !== canvas.height) {
      resizeLayers(prev.width, prev.height);
    }
    if (prev.base) baseCtx.putImageData(prev.base, 0, 0);
    inkCtx.putImageData(prev.ink, 0, 0);
    highlightCtx.putImageData(prev.highlight, 0, 0);
    cropBox = tool === 'crop' ? { left: 0, top: 0, right: canvas.width, bottom: canvas.height } : null;
    markDirty();
    composite();
    return true;
  }

  function clearMarks() {
    pushUndo();
    inkCtx.clearRect(0, 0, inkLayer.width, inkLayer.height);
    highlightCtx.clearRect(0, 0, highlightLayer.width, highlightLayer.height);
    markDirty();
    composite();
  }

  function exportJpeg(quality = 0.92) {
    // Flatten without crop chrome.
    const wasCrop = tool === 'crop';
    const savedBox = cropBox;
    cropBox = null;
    composite();
    let dataUrl;
    try {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    } catch {
      dataUrl = canvas.toDataURL('image/png');
    }
    cropBox = savedBox;
    if (wasCrop) composite();
    return dataUrl;
  }

  function isDirty() {
    return dirty;
  }

  function bind() {
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
  }

  function unbind() {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
  }

  bind();

  return {
    load,
    setTool,
    setColor,
    setBrushScale,
    setInteractive,
    undo,
    clearMarks,
    exportJpeg,
    isDirty,
    destroy: unbind,
    get tool() {
      return tool;
    },
    get color() {
      return color;
    },
    get interactive() {
      return interactive;
    }
  };
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load sheet page for editing.'));
    img.src = src;
  });
}
