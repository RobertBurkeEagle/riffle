/**
 * Scoped Lucide icon refresh (PERF-002).
 * Vendored lucide.createIcons() always scans document; pause pending icons
 * outside the root so only the changed subtree is replaced.
 */

/**
 * @param {ParentNode | Document | Element | null | undefined} [root]
 */
export function refreshIcons(root) {
  const api = typeof globalThis !== 'undefined' ? globalThis.lucide : null;
  if (!api?.createIcons) return;

  const scope =
    root && typeof root.querySelectorAll === 'function' ? root : typeof document !== 'undefined' ? document : null;
  if (!scope) return;

  const targets = [...scope.querySelectorAll('[data-lucide]')];
  if (!targets.length) return;

  const targetSet = new Set(targets);
  const paused = [];
  if (typeof document !== 'undefined' && scope !== document && scope !== document.documentElement) {
    document.querySelectorAll('[data-lucide]').forEach((el) => {
      if (targetSet.has(el)) return;
      const name = el.getAttribute('data-lucide');
      if (!name) return;
      el.setAttribute('data-lucide-paused', name);
      el.removeAttribute('data-lucide');
      paused.push(el);
    });
  }

  try {
    api.createIcons();
  } finally {
    paused.forEach((el) => {
      const name = el.getAttribute('data-lucide-paused');
      if (name) el.setAttribute('data-lucide', name);
      el.removeAttribute('data-lucide-paused');
    });
  }
}
