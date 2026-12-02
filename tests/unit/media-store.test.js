import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  createMediaStore,
  stripLibraryMedia,
  libraryItemHasEmbeddedMedia
} from '../../src/storage/media-store.js';

describe('media-store', () => {
  it('detects embedded data URLs', () => {
    assert.equal(libraryItemHasEmbeddedMedia({ mediaDataUrl: 'data:image/png;base64,aa' }), true);
    assert.equal(
      libraryItemHasEmbeddedMedia({ mediaPages: ['data:image/jpeg;base64,bb'] }),
      true
    );
    assert.equal(libraryItemHasEmbeddedMedia({ mediaDataUrl: null, mediaPages: [] }), false);
  });

  it('strips media for localStorage while keeping page count hints', () => {
    const stripped = stripLibraryMedia([
      {
        id: 'lib_1',
        title: 'Song',
        mediaDataUrl: 'data:image/png;base64,aaa',
        mediaPages: ['data:image/png;base64,aaa', 'data:image/png;base64,bbb']
      }
    ]);
    assert.equal(stripped[0].mediaDataUrl, null);
    assert.deepEqual(stripped[0].mediaPages, []);
    assert.equal(stripped[0].mediaPageCount, 2);
    assert.equal(stripped[0].hasMedia, true);
  });

  it('syncs and hydrates via memory backend', async () => {
    const media = createMediaStore({ indexedDB: null });
    const library = [
      {
        id: 'lib_a',
        title: 'A',
        mediaDataUrl: 'data:image/png;base64,aaa',
        mediaPages: ['data:image/png;base64,aaa']
      },
      {
        id: 'lib_b',
        title: 'B',
        mediaDataUrl: 'data:image/png;base64,bbb',
        mediaPages: ['data:image/png;base64,bbb']
      }
    ];
    await media.syncProfileLibrary('u1', library);

    const slim = stripLibraryMedia(library);
    assert.equal(slim[0].mediaDataUrl, null);

    const hydrated = await media.hydrateLibrary('u1', slim);
    assert.equal(hydrated[0].mediaDataUrl, 'data:image/png;base64,aaa');
    assert.deepEqual(hydrated[1].mediaPages, ['data:image/png;base64,bbb']);

    await media.syncProfileLibrary('u1', [library[0]]);
    const onlyA = await media.hydrateLibrary('u1', stripLibraryMedia([library[0], library[1]]));
    assert.ok(onlyA[0].mediaDataUrl);
    assert.equal(onlyA[1].mediaDataUrl, null);
  });
});
