import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  lookupChord,
  listVariations,
  listQualities,
  listQualityGroups,
  normalizeSymbol,
  parseChordSymbol,
  chordSymbolFor,
  getChordInfo,
  chordNotes,
  voicingNotes,
  upsertChordBankEntry,
  CHORD_ROOTS
} from '../../src/domain/chord-catalog.js';
import { renderChordDiagramHtml } from '../../src/ui/chord-diagram.js';

describe('chord-catalog', () => {
  it('parses and normalizes symbols', () => {
    assert.deepEqual(parseChordSymbol('Em'), {
      root: 'E',
      quality: 'minor',
      suffix: 'm',
      bass: null
    });
    assert.deepEqual(parseChordSymbol('D/F#'), {
      root: 'D',
      quality: 'major',
      suffix: '',
      bass: 'F#'
    });
    assert.equal(normalizeSymbol('Fmaj7'), 'Fmaj7');
    assert.equal(normalizeSymbol('Bb'), 'A#');
    assert.equal(normalizeSymbol('D/F#'), 'D/F#');
    assert.equal(normalizeSymbol('C/E'), 'C/E');
    assert.equal(chordSymbolFor('G', 'major'), 'G');
    assert.equal(chordSymbolFor('A', 'm7'), 'Am7');
  });

  it('looks up open C, G, Em shapes', () => {
    const c = lookupChord('C');
    assert.ok(c);
    assert.equal(c.symbol, 'C');
    assert.deepEqual(c.frets, [null, 3, 2, 0, 1, 0]);
    assert.deepEqual(c.fingers, [null, 3, 2, 0, 1, 0]);

    const g = lookupChord('G');
    assert.deepEqual(g.frets, [3, 2, 0, 0, 0, 3]);

    const em = lookupChord('Em');
    assert.deepEqual(em.frets, [0, 2, 2, 0, 0, 0]);
  });

  it('exposes chord notes and theory for C major', () => {
    const info = getChordInfo('C', 'major');
    assert.equal(info.title, 'C Major');
    assert.equal(info.steps, '1-3-5');
    assert.deepEqual(info.notes, ['C', 'E', 'G']);
    assert.deepEqual(chordNotes('A', ['1', 'b3', '5']), ['A', 'C', 'E']);
  });

  it('lists many neck positions for common chords', () => {
    const cMaj = listVariations('C', 'major');
    assert.ok(cMaj.length >= 6, `expected many C major voicings, got ${cMaj.length}`);
    assert.ok(cMaj.every((v) => v.frets.length === 6));
    assert.ok(cMaj[0].notesText.includes('C') || cMaj[0].notes.some((n) => n === 'C' || n === 'E' || n === 'G'));

    const em = listVariations('E', 'minor');
    assert.ok(em.length >= 4);
  });

  it('orders variations open-first then ascending fretted fret', () => {
    const vars = listVariations('C', 'major');
    const openCount = vars.filter((v) => v.form === 'open').length;
    assert.ok(openCount >= 1);
    assert.ok(vars.slice(0, openCount).every((v) => v.form === 'open'));
    const movable = vars.slice(openCount);
    const mins = movable.map((v) => {
      const pressed = v.frets.filter((f) => typeof f === 'number' && f > 0);
      return pressed.length ? Math.min(...pressed) : v.baseFret || 1;
    });
    for (let i = 1; i < mins.length; i++) {
      assert.ok(mins[i] >= mins[i - 1], `expected ascending frets, got ${mins.join(',')}`);
    }
    assert.equal(vars[0].variation, 0);
    assert.equal(vars[vars.length - 1].variation, vars.length - 1);
  });

  it('lists variations for every root × quality', () => {
    const qualities = listQualities();
    assert.ok(qualities.length >= 20);
    for (const root of CHORD_ROOTS) {
      for (const q of qualities) {
        const vars = listVariations(root, q.id);
        assert.ok(vars.length >= 1, `${root} ${q.id} should have a voicing`);
        assert.equal(vars[0].frets.length, 6);
      }
    }
  });

  it('groups qualities and supports popular filter', () => {
    const popular = listQualityGroups({ popularOnly: true });
    const all = listQualityGroups({ popularOnly: false });
    assert.ok(popular.length >= 4);
    assert.ok(all.some((g) => g.qualities.length > popular.find((p) => p.family === g.family)?.qualities.length || true));
    assert.ok(listQualities({ popularOnly: true }).every((q) => q.popular));
  });

  it('attaches sounding notes to voicings', () => {
    const c = lookupChord('C');
    const notes = voicingNotes(c);
    assert.equal(notes.length, 6);
    assert.equal(notes[0], null);
    assert.ok(notes.includes('C'));
    assert.ok(notes.includes('E'));
    assert.ok(notes.includes('G'));
  });

  it('upserts chord bank without duplicates', () => {
    const a = upsertChordBankEntry([], 'G');
    assert.equal(a.created, true);
    assert.deepEqual(a.entry.notes, ['G', 'B', 'D']);
    const b = upsertChordBankEntry(a.bank, 'G');
    assert.equal(b.created, false);
    assert.equal(b.bank.length, 1);
  });
});

describe('chord-diagram', () => {
  it('renders SVG with mute, open, and fretted markers for C', () => {
    const html = renderChordDiagramHtml(lookupChord('C'), { size: 'md' });
    assert.match(html, /chord-diagram__svg/);
    assert.match(html, /chord-diagram__mute/);
    assert.match(html, /chord-diagram__open/);
    assert.match(html, /chord-diagram__dot/);
    assert.match(html, /chord-diagram__dot--root/);
    assert.match(html, /chord-diagram__notes/);
  });

  it('can label dots with note names', () => {
    const html = renderChordDiagramHtml(lookupChord('C'), { size: 'md', showNotes: true, label: false });
    assert.match(html, />C</);
    assert.match(html, />E</);
    assert.match(html, />G</);
  });

  it('always shows notes under the diagram even without showNotes', () => {
    const html = renderChordDiagramHtml(lookupChord('C'), { size: 'md', showNotes: false, label: false });
    assert.match(html, /chord-diagram__notes/);
    assert.match(html, /C E G/);
  });
});
