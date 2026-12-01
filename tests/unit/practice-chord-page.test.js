import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { practiceChordPage, PRACTICE_CHORD_PAGE_SIZE } from '../../src/ui/chord-diagram.js';

describe('practiceChordPage', () => {
  const chords = ['D', 'A', 'Bm', 'G', 'Em', 'C', 'F#m', 'A7'];

  it('pages in sets of four with a fifth preview', () => {
    assert.equal(PRACTICE_CHORD_PAGE_SIZE, 4);
    const first = practiceChordPage(chords, 0);
    assert.deepEqual(first.page, ['D', 'A', 'Bm', 'G']);
    assert.equal(first.activeInPage, 0);
    assert.equal(first.preview, 'Em');

    const mid = practiceChordPage(chords, 3);
    assert.deepEqual(mid.page, ['D', 'A', 'Bm', 'G']);
    assert.equal(mid.activeInPage, 3);
    assert.equal(mid.preview, 'Em');
  });

  it('advances to the next set when the active chord leaves the page', () => {
    const next = practiceChordPage(chords, 4);
    assert.deepEqual(next.page, ['Em', 'C', 'F#m', 'A7']);
    assert.equal(next.activeInPage, 0);
    assert.equal(next.preview, null);
  });

  it('omits preview when four or fewer chords remain', () => {
    const short = practiceChordPage(['C', 'G', 'Am', 'F'], 1);
    assert.deepEqual(short.page, ['C', 'G', 'Am', 'F']);
    assert.equal(short.preview, null);
  });
});
