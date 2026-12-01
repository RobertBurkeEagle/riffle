import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildCorridorMap } from '../../src/domain/corridor-map.js';
import { generateRoadmap } from '../../src/domain/roadmap.js';

describe('corridor-map', () => {
  it('builds empty hub with central station when no roadmaps', () => {
    const map = buildCorridorMap({ genres: ['acoustic-folk', 'rock-alt'] });
    assert.equal(map.empty, true);
    assert.ok(map.stations.some((s) => s.isHub));
    assert.ok(map.routes.length >= 1);
    assert.equal(map.stations.find((s) => s.isHub).action, 'generate');
  });

  it('maps each roadmap to a rail and phases to stations', () => {
    const roadmap = generateRoadmap({
      skillLevel: 'intermediate',
      genres: ['acoustic-folk'],
      focus: 'balanced'
    });
    const map = buildCorridorMap({
      roadmaps: [roadmap],
      activeRoadmapId: roadmap.id,
      genres: roadmap.genres
    });
    assert.equal(map.empty, false);
    assert.equal(map.routes.length, 1);
    const phaseStations = map.stations.filter((s) => s.kind === 'phase');
    assert.equal(phaseStations.length, roadmap.phases.length);
    assert.ok(map.stations.every((s) => typeof s.x === 'number' && typeof s.y === 'number'));
    assert.ok(map.next);
    const nextStation = map.stations.find(
      (s) => s.roadmapId === map.next.roadmapId && s.phaseId === map.next.phaseId
    );
    assert.ok(nextStation?.isNext);
  });

  it('fans multiple roadmaps from the hub', () => {
    const a = generateRoadmap({ skillLevel: 'beginner', genres: ['rock-alt'], focus: 'songs' });
    const b = generateRoadmap({ skillLevel: 'beginner', genres: ['metal'], focus: 'technique' });
    const map = buildCorridorMap({ roadmaps: [a, b], activeRoadmapId: a.id });
    assert.equal(map.routes.length, 2);
    assert.equal(map.legend.length, 2);
  });
});
