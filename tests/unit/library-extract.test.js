import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractChordsFromText } from '../../src/domain/extract-text.js';
import {
  addLibraryItem,
  acceptChords,
  sanitizeReviewSymbols,
  uniqueChordOrder,
  practiceChordsForItem,
  listLibraryItems,
  duplicateLibraryItem,
  queryLibraryItems,
  libraryStats,
  updateLibraryItem,
  addLibraryFolder,
  deleteLibraryFolder,
  updateLibraryFolder,
  reorderLibraryFolders,
  listLibraryFolders,
  getSheetPages,
  normalizeLibraryItem,
  folderColorHex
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

  it('keeps slash chords, power markers, and uppercase A beside N.C.', () => {
    const chart = `
A5  D/F#  G5*  E
A  D  E7sus4  B7  N.C.
`;
    const result = extractChordsFromText(chart);
    assert.equal(result.status, 'ok');
    assert.deepEqual(
      result.candidates.map((c) => c.symbol),
      ['A5', 'D/F#', 'G5', 'E', 'A', 'D', 'E7sus4', 'B7']
    );
  });

  it('reads lead-sheet chords including sus extensions', () => {
    const chart = `| A Bm D Dsus2 | A Asus2 | Bm D Dsus4 |`;
    const result = extractChordsFromText(chart);
    assert.deepEqual(
      result.candidates.map((c) => c.normalized),
      ['A', 'Bm', 'D', 'Dsus2', 'A', 'Asus2', 'Bm', 'D', 'Dsus4']
    );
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

    const accepted = acceptChords(created.library, [], created.item.id, ['Em', 'G', 'D', 'A'], {
      progression: ['Em', 'G', 'D', 'A', 'G', 'Em']
    });
    assert.deepEqual(accepted.item.extractedChords, ['Em', 'G', 'D', 'A']);
    assert.deepEqual(accepted.item.extractedProgression, ['Em', 'G', 'D', 'A', 'G', 'Em']);
    assert.deepEqual(practiceChordsForItem(accepted.item), ['Em', 'G', 'D', 'A', 'G', 'Em']);
    assert.deepEqual(uniqueChordOrder(['Em', 'G', 'D', 'A', 'G', 'Em']), ['Em', 'G', 'D', 'A']);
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

  it('supports folders and multi-page media', () => {
    const createdFolder = addLibraryFolder([], { name: 'Worship', color: 'moss' });
    assert.equal(createdFolder.folder.color, 'moss');
    assert.equal(folderColorHex('moss'), '#4a6840');

    let library = addLibraryItem([], {
      title: 'Multi page',
      type: 'image',
      mediaPages: ['data:image/jpeg;base64,aaa', 'data:image/jpeg;base64,bbb'],
      folderId: createdFolder.folder.id
    }).library;

    const item = normalizeLibraryItem(library[0]);
    assert.equal(item.folderId, createdFolder.folder.id);
    assert.deepEqual(getSheetPages(item), [
      'data:image/jpeg;base64,aaa',
      'data:image/jpeg;base64,bbb'
    ]);
    assert.equal(item.mediaDataUrl, 'data:image/jpeg;base64,aaa');

    const inFolder = queryLibraryItems(library, { folderId: createdFolder.folder.id });
    assert.equal(inFolder.length, 1);

    const recolored = updateLibraryFolder(createdFolder.folders, createdFolder.folder.id, {
      color: 'clay'
    });
    assert.equal(recolored.folder.color, 'clay');

    const moved = updateLibraryItem(library, item.id, { folderId: null });
    assert.equal(moved.item.folderId, null);

    const removed = deleteLibraryFolder(recolored.folders, moved.library, createdFolder.folder.id);
    assert.equal(removed.folders.length, 0);
    assert.equal(removed.library[0].folderId, null);

    library = updateLibraryItem(removed.library, removed.library[0].id, {
      mediaPages: [
        'data:image/jpeg;base64,aaa',
        'data:image/jpeg;base64,bbb',
        'data:image/jpeg;base64,ccc'
      ]
    }).library;
    assert.equal(getSheetPages(library[0]).length, 3);

    const legacy = normalizeLibraryItem({
      id: 'lib_legacy',
      title: 'Old',
      mediaDataUrl: 'data:image/png;base64,old'
    });
    assert.deepEqual(getSheetPages(legacy), ['data:image/png;base64,old']);

    let folders = addLibraryFolder([], { name: 'Zed' }).folders;
    folders = addLibraryFolder(folders, { name: 'Alpha' }).folders;
    folders = addLibraryFolder(folders, { name: 'Middle' }).folders;
    assert.deepEqual(
      listLibraryFolders(folders).map((folder) => folder.name),
      ['Zed', 'Alpha', 'Middle']
    );
    folders = reorderLibraryFolders(folders, folders[2].id, folders[0].id);
    assert.deepEqual(
      listLibraryFolders(folders).map((folder) => folder.name),
      ['Middle', 'Zed', 'Alpha']
    );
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
