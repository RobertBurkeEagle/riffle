/**
 * Shared HTML escaping (DUP-003 / PAT-003).
 * Use escapeHtmlText for text nodes / element bodies;
 * escapeAttrHtml for attribute values.
 */

/**
 * @param {unknown} value
 */
export function escapeHtmlText(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * @param {unknown} value
 */
export function escapeAttrHtml(value = '') {
  return escapeHtmlText(value).replace(/'/g, '&#39;');
}

/** @deprecated Prefer escapeHtmlText / escapeAttrHtml — alias kept for call-site clarity. */
export function escapeHtml(value = '') {
  return escapeHtmlText(value);
}

/**
 * Escape a value for embedding inside a single-quoted JS string in HTML attributes.
 * Prefer data-action + data-args (JSON) over inline JS handlers.
 * @param {unknown} value
 */
export function escapeJsString(value = '') {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r');
}

/**
 * Build data-action / data-args attributes for delegated handlers (SPAG-002).
 * @param {string} name
 * @param {...unknown} args
 */
export function dataAction(name, ...args) {
  const safeName = escapeAttrHtml(name);
  if (!args.length) return `data-action="${safeName}"`;
  return `data-action="${safeName}" data-args="${escapeAttrHtml(JSON.stringify(args))}"`;
}
