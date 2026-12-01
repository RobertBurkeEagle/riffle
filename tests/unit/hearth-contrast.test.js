import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const appSource = readFileSync(new URL('../../src/app.js', import.meta.url), 'utf8');

describe('hearth contrast classes', () => {
  it('does not paint practice content on the old studio black', () => {
    assert.equal(appSource.includes('#1A1A1A'), false);
    assert.equal(appSource.includes('#1a1a1a'), false);
  });

  it('keeps active roadmap titles and capo cues in ink, not white', () => {
    assert.match(
      appSource,
      /phase\.status === 'in-progress' \|\| phase\.status === 'available'\s*\?\s*'text-app-text'/
    );
    assert.match(appSource, /tracking-tightest text-app-text">\$\{cue\.display\}/);
    assert.doesNotMatch(appSource, /'text-white'/);
  });

  it('marks the current practice chord with the accent, on a light beat cell', () => {
    assert.match(appSource, /i === 0 \? 'text-app-accent' : 'text-app-muted'/);
    assert.match(appSource, /lesson-beat-cell[^"]*bg-app-card text-app-text/);
    assert.match(appSource, /current \? 'bg-\[#DDE8E4\] border border-app-accent'/);
  });

  it('hovers library rows with the field wash', () => {
    assert.match(appSource, /hover:bg-app-field cursor-pointer/);
  });
});
