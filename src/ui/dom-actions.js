/**
 * Delegated UI actions (SPAG-002).
 * Static markup and dynamic templates use data-action / data-args instead of inline JS.
 */

/** @type {Map<string, Function>} */
const registry = new Map();

/**
 * @param {Record<string, Function>} map
 */
export function registerDomActions(map) {
  Object.entries(map || {}).forEach(([name, fn]) => {
    if (typeof fn === 'function') registry.set(name, fn);
  });
}

/**
 * @param {string} raw
 * @returns {unknown[]}
 */
function parseArgs(raw) {
  if (raw == null || raw === '') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [raw];
  }
}

/**
 * @param {Event} event
 * @param {string} type
 */
function dispatchFromEvent(event, type) {
  const el =
    event.target instanceof Element
      ? event.target.closest(`[data-action][data-on="${type}"], [data-action]:not([data-on])`)
      : null;
  if (!el) return;
  const on = el.getAttribute('data-on');
  if (on && on !== type) return;
  if (!on && type !== 'click') return;

  const name = el.getAttribute('data-action');
  if (!name) return;
  const fn = registry.get(name);
  if (typeof fn !== 'function') return;

  if (el.hasAttribute('data-stop')) event.stopPropagation();
  if (el.hasAttribute('data-prevent') || type === 'submit') event.preventDefault();

  const from = el.getAttribute('data-args-from');
  let args = parseArgs(el.getAttribute('data-args'));
  if (from === 'value' && event.target && 'value' in event.target) {
    args = [event.target.value];
  } else if (from === 'event') {
    args = [event, ...args];
  }

  // Submit/file-change handlers that expect the event object.
  if ((type === 'submit' || type === 'change' || type === 'input') && args.length === 0) {
    fn(event);
  } else {
    fn(...args);
  }
}

/**
 * @param {ParentNode | Document} [root]
 */
export function bindDomActions(root = document) {
  root.addEventListener('click', (event) => dispatchFromEvent(event, 'click'));
  root.addEventListener('submit', (event) => dispatchFromEvent(event, 'submit'));
  root.addEventListener('change', (event) => dispatchFromEvent(event, 'change'));
  root.addEventListener('input', (event) => dispatchFromEvent(event, 'input'));
}
