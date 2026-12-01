import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateRoadmap,
  countMilestones,
  findNextLesson,
  findLessonAfter,
  refreshRoadmapAvailability,
  migrateRoadmapsOnProfile,
  addRoadmapToProfile,
  MAX_ROADMAPS
} from '../../src/domain/roadmap.js';

describe('roadmap', () => {
  it('requires skill and genres', () => {
    assert.throws(() => generateRoadmap({ skillLevel: null, genres: ['rock-alt'] }), /Skill/);
    assert.throws(() => generateRoadmap({ skillLevel: 'beginner', genres: [] }), /genre/i);
  });

  it('produces at least 5 milestones', () => {
    const roadmap = generateRoadmap({
      skillLevel: 'beginner',
      genres: ['acoustic-folk', 'rock-alt']
    });
    assert.ok(countMilestones(roadmap) >= 5);
    assert.equal(roadmap.phases[0].lessons[0].status, 'available');
    assert.ok(findNextLesson(roadmap));
    assert.ok(roadmap.id);
  });

  it('unlocks next lesson after completion', () => {
    const roadmap = generateRoadmap({ skillLevel: 'intermediate', genres: ['jazz-blues'] });
    const first = findNextLesson(roadmap);
    first.lesson.status = 'completed';
    refreshRoadmapAvailability(roadmap);
    const next = findNextLesson(roadmap);
    assert.ok(next);
    assert.notEqual(next.lesson.id, first.lesson.id);
  });

  it('findLessonAfter returns the following lesson in order', () => {
    const roadmap = generateRoadmap({ skillLevel: 'beginner', genres: ['acoustic-folk'] });
    const phase = roadmap.phases[0];
    const first = phase.lessons[0];
    const after = findLessonAfter(roadmap, phase.id, first.id);
    assert.ok(after);
    assert.equal(after.lesson.id, phase.lessons[1].id);
  });

  it('personalizes song-focused roadmaps', () => {
    const roadmap = generateRoadmap({
      skillLevel: 'beginner',
      genres: ['rock-alt'],
      knownSongs: ['Wonderwall'],
      focus: 'songs'
    });
    assert.match(roadmap.title, /Wonderwall/i);
    assert.ok(roadmap.phases.some((p) => /Wonderwall/i.test(p.title) || p.lessons.some((l) => /Wonderwall/i.test(l.title))));
  });

  it('migrates legacy single roadmap and enforces max', () => {
    const profile = {
      roadmap: generateRoadmap({ skillLevel: 'beginner', genres: ['classical'] }),
      roadmaps: [],
      activeRoadmapId: null
    };
    migrateRoadmapsOnProfile(profile);
    assert.equal(profile.roadmaps.length, 1);
    assert.equal(profile.activeRoadmapId, profile.roadmaps[0].id);

    for (let i = 0; i < MAX_ROADMAPS - 1; i += 1) {
      addRoadmapToProfile(
        profile,
        generateRoadmap({ skillLevel: 'beginner', genres: ['rock-alt'], focus: 'technique' })
      );
    }
    assert.equal(profile.roadmaps.length, MAX_ROADMAPS);
    assert.throws(
      () =>
        addRoadmapToProfile(
          profile,
          generateRoadmap({ skillLevel: 'beginner', genres: ['metal'] })
        ),
      /up to/i
    );
  });
});
