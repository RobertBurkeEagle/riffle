/**
 * Text chord-chart extraction → ExtractionResult.
 * Chord-text heuristics (formerly in removed legacy backend/chords.js), normalized via chord-catalog.
 */

import { normalizeSymbol, parseChordSymbol } from './chord-catalog.js';

export const CHORD_TOKEN =
  /^([A-G])(#|b)?(?:maj|min|dim|aug|sus|add|m)?(?:\d{1,2})?(?:(?:#|b)\d{1,2})?(?:sus[24])?(?:add\d{1,2})?(?:\/[A-G](?:#|b)?)?$/i;

export function cleanToken(raw) {
  let token = String(raw || '')
    .replace(/[♯]/g, '#')
    .replace(/[♭]/g, 'b')
    .replace(/[Δ∆]/g, 'maj')
    .replace(/°/g, 'dim')
    .replace(/ø/g, 'm7b5')
    .replace(/^[([{"'%]+|[)\]}"'*,.:;]+$/g, '')
    .replace(/\*+$/g, '');
  token = token.replace(/^([A-GH](?:#|b)?)\+/i, '$1aug');
  token = token.replace(/^([A-GH](?:#|b)?)-/i, '$1m');
  token = token.replace(/^H(?=[#b]|m|maj|min|dim|sus|add|aug|\d)/i, 'B');
  token = token.replace(/mai(?=\d)/i, 'maj');
  return token;
}

export function isNoChordMarker(token) {
  return /^N\.?C\.?$/i.test(String(token || '').trim());
}

export function mergeChordTokens(tokens) {
  const merged = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const next = tokens[i + 1] || '';
    if (
      /^[A-G](?:#|b)?$/i.test(token) &&
      /^(?:m|min|minor|maj|major|maj7|m7|7|sus2|sus4|dim|aug|add9)$/i.test(next)
    ) {
      let quality = next.toLowerCase();
      if (quality === 'minor' || quality === 'min') quality = 'm';
      if (quality === 'major') quality = 'maj';
      merged.push(token + quality);
      i += 1;
    } else {
      merged.push(token);
    }
  }
  return merged;
}

function isRichChord(token) {
  return token.length > 1 && /[0-9#b]|maj|min|dim|aug|sus|add|m|\//i.test(token.slice(1));
}

function isSimpleLetterChord(token) {
  return /^[A-G](?:#|b)?$/i.test(token);
}

function isLyricChordWord(token) {
  // Only lowercase a/am look like lyric words; uppercase A/Am are chord labels.
  return token === 'a' || token === 'am';
}

export function collapseChordChanges(chords) {
  const changes = [];
  for (const chord of chords || []) {
    if (changes.length && changes[changes.length - 1] === chord) continue;
    changes.push(chord);
  }
  return changes;
}

/**
 * Raw ordered chord symbols from chart text (catalog-normalized when possible).
 * @param {string} text
 * @returns {string[]}
 */
export function extractChordSymbols(text) {
  const strong = [];
  const cleanSimple = [];
  String(text || '')
    .split(/\n/)
    .forEach((line) => {
      const tokens = mergeChordTokens(
        line
          .split(/[\s,;|]+/)
          .map(cleanToken)
          .filter(Boolean)
          .filter((token) => !isNoChordMarker(token))
      );
      const parsed = tokens.map((token) => {
        if (!CHORD_TOKEN.test(token)) return '';
        const normalized = normalizeSymbol(token);
        return parseChordSymbol(normalized) ? normalized : '';
      });
      const chordCount = parsed.filter(Boolean).length;
      const hasLyricWord = tokens.some((token, index) => !parsed[index] && /[A-Za-z]/.test(token));
      const wordCount = tokens.filter((token) => /[A-Za-z]/.test(token)).length || tokens.length;
      const lineHasSeveral = chordCount >= 2;
      const mostlyChords = lineHasSeveral && wordCount > 0 && chordCount / wordCount >= 0.45;
      const lineChords = [];
      parsed.forEach((chord, index) => {
        if (!chord) return;
        const token = tokens[index];
        if (isLyricChordWord(token) && hasLyricWord) return;
        const soloSimple = tokens.length === 1 && isSimpleLetterChord(token) && /^[A-G]/.test(token);
        if (/^[a-g]/.test(token) && !mostlyChords && !lineHasSeveral) return;
        if (mostlyChords || lineHasSeveral || isRichChord(token) || soloSimple) {
          lineChords.push({ chord, simple: isSimpleLetterChord(token) });
        }
      });
      if (!lineChords.length) return;
      const onlySimple = lineChords.every((item) => item.simple);
      if (lineHasSeveral || !onlySimple) {
        lineChords.forEach((item) => strong.push(item.chord));
      } else if (tokens.length === 1) {
        cleanSimple.push(lineChords[0].chord);
      }
    });
  if (strong.length) return collapseChordChanges(strong.concat(cleanSimple));
  return collapseChordChanges(cleanSimple);
}

/**
 * Normalize a list of raw chord labels (e.g. vision JSON) into unique catalog symbols.
 * @param {string[]} rawSymbols
 * @returns {string[]}
 */
export function normalizeChordList(rawSymbols) {
  const out = [];
  const seen = new Set();
  for (const raw of rawSymbols || []) {
    const cleaned = cleanToken(raw);
    if (!cleaned || isNoChordMarker(cleaned) || !CHORD_TOKEN.test(cleaned)) continue;
    const normalized = normalizeSymbol(cleaned);
    if (!parseChordSymbol(normalized) || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

/**
 * @param {string} text
 * @returns {{ status: 'ok'|'empty'|'error', candidates: { symbol: string, normalized: string }[], warnings: string[] }}
 */
export function extractChordsFromText(text) {
  try {
    const symbols = extractChordSymbols(text);
    if (!symbols.length) {
      return {
        status: 'empty',
        candidates: [],
        warnings: ['No chord symbols found. Try a clearer chart or edit manually.']
      };
    }
    return {
      status: 'ok',
      candidates: symbols.map((symbol) => ({
        symbol,
        normalized: normalizeSymbol(symbol)
      })),
      warnings: []
    };
  } catch (err) {
    return {
      status: 'error',
      candidates: [],
      warnings: [err?.message || 'Extraction failed.']
    };
  }
}

/**
 * @param {string[]} symbols
 * @param {string[]} [warnings]
 */
export function extractionResultFromSymbols(symbols, warnings = []) {
  const list = normalizeChordList(symbols);
  if (!list.length) {
    return {
      status: 'empty',
      candidates: [],
      warnings: warnings.length
        ? warnings
        : ['No chord symbols found. Try a clearer chart or edit manually.']
    };
  }
  return {
    status: 'ok',
    candidates: list.map((symbol) => ({
      symbol,
      normalized: symbol
    })),
    warnings: warnings.slice()
  };
}
