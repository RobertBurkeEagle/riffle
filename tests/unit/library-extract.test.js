import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractChordsFromText } from '../../src/domain/extract-text.js';
import {
  addLibraryItem,
  acceptChords,
  sanitizeReviewSymbols,
  listLibraryItems,
  duplicateLibraryItem,
  queryLibraryItems,
  libraryStats,
  updateLibraryItem
} from '../../src/domain/library.js';
import { shuffleProgression, buildExerciseSession } from '../../src/domain/exercises.js';

describe('extract-text', () => {
  it('pulls G C D Em from a simple chart', () => {
    const chart = `
G     C     D     Em
verse line that is lyrics
`;
    const result = extractChordsFromText(chart);
    assert.equal(result.status, 'ok');
    const symbols = result.candidates.map((c) => c.symbol);
    assert.deepEqual(symbols, ['G', 'C', 'D', 'Em']);
  });
});

describe('library', () => {
  it('adds items and accepts chords into the bank', () => {
    const created = addLibraryItem([], {
      title: 'Wonderwall',
      type: 'text',
      textContent: 'Em G D A'
    });
    assert.equal(created.library.length, 1);
    assert.equal(created.item.title, 'Wonderwall');

    const accepted = acceptChords(created.library, [], created.item.id, ['Em', 'G', 'D', 'A', 'G']);
    assert.deepEqual(accepted.item.extractedChords, ['Em', 'G', 'D', 'A']);
    assert.equal(accepted.chordBank.length, 4);
    assert.equal(accepted.chordBank[0].sourceLibraryId, created.item.id);
    assert.equal(listLibraryItems(accepted.library)[0].id, created.item.id);
  });

  it('sanitizes review symbols', () => {
    assert.deepEqual(sanitizeReviewSymbols([' Em ', 'notachord', 'G', '']), ['Em', 'G']);
  });

  it('duplicates, filters, and reports stats', () => {
    let library = addLibraryItem([], {
      title: 'Blackbird',
      type: 'text',
      textContent: 'G Am',
      tags: ['beatles']
    }).library;
    library = acceptChords(library, [], library[0].id, ['G', 'Am']).library;
    library = updateLibraryItem(library, library[0].id, { favorite: true }).library;
    library = addLibraryItem(library, {
      title: 'Scratch note',
      type: 'note',
      textContent: 'warmup'
    }).library;
    const dup = duplicateLibraryItem(library, library.find((i) => i.title === 'Blackbird').id);
    assert.equal(dup.item.title, 'Blackbird (copy)');
    library = dup.library;

    const favorites = queryLibraryItems(library, { filter: 'favorites' });
    assert.equal(favorites.length, 1);
    assert.equal(favorites[0].title, 'Blackbird');

    const searched = queryLibraryItems(library, { query: 'beatles' });
    assert.ok(searched.some((item) => item.title === 'Blackbird'));

    const stats = libraryStats(library);
    assert.equal(stats.total, 3);
    assert.equal(stats.favorites, 1);
    assert.ok(stats.withChords >= 1);
  });
});

describe('exercise order modes', () => {
  it('shuffles progression deterministically with custom rand', () => {
    let i = 0;
    const rand = () => {
      const seq = [0.9, 0.1, 0.5];
      return seq[i++ % seq.length];
    };
    const out = shuffleProgression(['A', 'B', 'C'], rand);
    assert.equal(out.length, 3);
    assert.notDeepEqual(out, ['A', 'B', 'C']);
  });

  it('keeps bank override order for sequence and shuffles for random', () => {
    const seq = buildExerciseSession({
      mode: 'chord',
      difficulty: 'standard',
      chordProgression: ['G', 'C', 'D', 'Em'],
      progressionOrder: 'sequence',
      label: 'Bank'
    });
    assert.deepEqual(seq.chordProgression, ['G', 'C', 'D', 'Em']);
    assert.equal(seq.progressionOrder, 'sequence');

    const random = buildExerciseSession({
      mode: 'chord',
      difficulty: 'standard',
      chordProgression: ['G', 'C', 'D', 'Em'],
      progressionOrder: 'random',
      label: 'Bank'
    });
    assert.equal(random.chordProgression.length, 4);
    assert.equal(random.progressionOrder, 'random');
  });

  it('keeps chords on strum sessions when override is provided', () => {
    const session = buildExerciseSession({
      mode: 'strum',
      difficulty: 'standard',
      chordProgression: ['G', 'C'],
      progressionOrder: 'sequence'
    });
    assert.equal(session.mode, 'strum');
    assert.deepEqual(session.chordProgression, ['G', 'C']);
    assert.match(session.pattern || '', /D|U/);
  });
});
