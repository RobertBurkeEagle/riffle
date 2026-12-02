import { LESSON_CONTENT } from './lesson-content.js';
import { normalizeFocus, parseKnownSongs } from './skill-check.js';

export const GENRE_LABELS = {
  'acoustic-folk': 'Acoustic / Folk',
  'rock-alt': 'Rock & Alternative',
  'jazz-blues': 'Jazz & Blues',
  metal: 'Metal',
  classical: 'Classical'
};

export const MAX_ROADMAPS = 5;

const TITLE_MAP = {
  'acoustic-folk': 'Indie Folk Foundation',
  'rock-alt': 'Rock Rhythm Builder',
  'jazz-blues': 'Jazz & Blues Pathway',
  metal: 'Metal Technique Track',
  classical: 'Classical Fundamentals'
};

function roadmapUid() {
  return 'rm_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

/**
 * Normalize legacy single `roadmap` into `roadmaps[]` + `activeRoadmapId`.
 * Mutates profile; safe to call repeatedly.
 * @param {object} profile
 */
export function migrateRoadmapsOnProfile(profile) {
  if (!profile || typeof profile !== 'object') return profile;
  if (!Array.isArray(profile.roadmaps)) profile.roadmaps = [];
  if (profile.roadmap && profile.roadmaps.length === 0) {
    const legacy = { ...profile.roadmap };
    if (!legacy.id) legacy.id = roadmapUid();
    profile.roadmaps.push(legacy);
    profile.activeRoadmapId = legacy.id;
  }
  if (profile.roadmaps.length > MAX_ROADMAPS) {
    profile.roadmaps = profile.roadmaps.slice(0, MAX_ROADMAPS);
  }
  if (
    profile.activeRoadmapId &&
    !profile.roadmaps.some((r) => r.id === profile.activeRoadmapId)
  ) {
    profile.activeRoadmapId = profile.roadmaps[0]?.id || null;
  }
  if (!profile.activeRoadmapId && profile.roadmaps[0]) {
    profile.activeRoadmapId = profile.roadmaps[0].id;
  }
  profile.roadmap = getActiveRoadmap(profile);
  return profile;
}

/**
 * @param {object} profile
 * @returns {object | null}
 */
export function getActiveRoadmap(profile) {
  if (!profile) return null;
  const list = Array.isArray(profile.roadmaps) ? profile.roadmaps : [];
  if (!list.length) return profile.roadmap || null;
  return list.find((r) => r.id === profile.activeRoadmapId) || list[0] || null;
}

/**
 * @param {object} profile
 * @param {string} roadmapId
 */
export function setActiveRoadmap(profile, roadmapId) {
  if (!profile?.roadmaps?.length) return null;
  const found = profile.roadmaps.find((r) => r.id === roadmapId);
  if (!found) return null;
  profile.activeRoadmapId = found.id;
  profile.roadmap = found;
  return found;
}

/**
 * @param {{ skillLevel: string, genres: string[], knownSongs?: string[]|string, focus?: string, title?: string }} input
 * @returns {object}
 */
export function generateRoadmap({
  skillLevel,
  genres,
  knownSongs = [],
  focus = 'balanced',
  title: titleOverride
} = {}) {
  if (!skillLevel) {
    throw Object.assign(new Error('Skill level required'), { code: 'VALIDATION' });
  }
  if (!genres?.length) {
    throw Object.assign(new Error('Pick at least one genre'), { code: 'VALIDATION' });
  }

  const songs = Array.isArray(knownSongs)
    ? knownSongs.map((s) => String(s).trim()).filter(Boolean).slice(0, 20)
    : parseKnownSongs(String(knownSongs || ''));
  const learningFocus = normalizeFocus(focus);
  const primary = genres[0];
  const baseTitle = TITLE_MAP[primary] || 'Custom Learning Path';
  const title =
    titleOverride ||
    (learningFocus === 'songs' && songs[0]
      ? `${songs[0]} Path`
      : learningFocus === 'technique'
        ? `${baseTitle} · Technique`
        : baseTitle);
  const fingerstyle = primary === 'acoustic-folk' || primary === 'classical';
  const skill = skillLevel;
  const songA = songs[0] || null;
  const songB = songs[1] || songs[0] || null;

  const phases = buildPhases({
    skill,
    primary,
    fingerstyle,
    learningFocus,
    songA,
    songB
  });

  const roadmap = {
    id: roadmapUid(),
    title,
    skillLevel: skill,
    genres: [...genres],
    knownSongs: songs,
    focus: learningFocus,
    generatedAt: new Date().toISOString(),
    phases
  };
  refreshRoadmapAvailability(roadmap);
  return roadmap;
}

function buildPhases({ skill, primary, fingerstyle, learningFocus, songA, songB }) {
  const techniqueHeavy = learningFocus === 'technique';
  const songHeavy = learningFocus === 'songs';

  const p1Title = techniqueHeavy
    ? skill === 'beginner'
      ? 'Phase 1: Fretting Fundamentals'
      : 'Phase 1: Precision & Clean Changes'
    : skill === 'beginner'
      ? 'Phase 1: Open Chord Fluency'
      : 'Phase 1: Extending Your Chord Vocabulary';

  const p5Title = songHeavy
    ? songA
      ? `Phase 5: Play ${songA}`
      : 'Phase 5: Song Repertoire'
    : 'Phase 5: Song Application';

  const p5Lesson1 = songHeavy
    ? {
        id: 'p5l1',
        title: songA ? `Learn the form of ${songA}` : 'Map a song form',
        duration: '18 mins',
        type: 'chords',
        status: 'locked',
        stepsDone: []
      }
    : {
        id: 'p5l1',
        title: songA
          ? `Apply patterns toward ${songA}`
          : 'Apply Patterns to a Progression',
        duration: '15 mins',
        type: 'chords',
        status: 'locked',
        stepsDone: []
      };

  const phases = [
    {
      id: 'p1',
      title: p1Title,
      status: 'available',
      lessons: [
        {
          id: 'p1l1',
          title: skill === 'advanced' ? 'Color Tones & Add9 Shapes' : 'Core Shape Review',
          duration: '10 mins',
          type: 'chords',
          status: 'available',
          stepsDone: []
        },
        {
          id: 'p1l2',
          title: skill === 'advanced' ? 'ii–V–I Transitions' : 'Two-Chord Transitions',
          duration: '12 mins',
          type: 'chords',
          status: 'locked',
          stepsDone: []
        }
      ]
    },
    {
      id: 'p2',
      title: fingerstyle
        ? techniqueHeavy
          ? 'Phase 2: Fingerpicking Control'
          : 'Phase 2: Fingerpicking Basics'
        : techniqueHeavy
          ? 'Phase 2: Rhythm Precision'
          : 'Phase 2: Strumming & Groove',
      status: 'locked',
      lessons: [
        {
          id: 'p2l1',
          title: fingerstyle ? 'Travis Picking Pattern A' : 'Downbeat Drive Pattern',
          duration: '15 mins',
          type: fingerstyle ? 'travis' : 'strum',
          status: 'locked',
          stepsDone: []
        },
        {
          id: 'p2l2',
          title: fingerstyle ? 'Travis Picking Pattern B' : 'Syncopated Upstrokes',
          duration: '15 mins',
          type: fingerstyle ? 'travis' : 'strum',
          status: 'locked',
          stepsDone: []
        }
      ]
    },
    {
      id: 'p3',
      title:
        primary === 'metal'
          ? 'Phase 3: Palm Mute Power'
          : techniqueHeavy
            ? 'Phase 3: Percussive Control'
            : 'Phase 3: Percussive Strumming',
      status: 'locked',
      lessons: [
        {
          id: 'p3l1',
          title: primary === 'metal' ? 'Muted Gallop Feel' : 'Muted Body Hits',
          duration: '12 mins',
          type: 'percussive',
          status: 'locked',
          stepsDone: []
        },
        {
          id: 'p3l2',
          title: songB ? `Groove for ${songB}` : 'Groove Over Two Chords',
          duration: '15 mins',
          type: 'percussive',
          status: 'locked',
          stepsDone: []
        }
      ]
    },
    {
      id: 'p4',
      title: songHeavy ? 'Phase 4: Keys & Capo for Songs' : 'Phase 4: Capo Transposition',
      status: 'locked',
      lessons: [
        {
          id: 'p4l1',
          title: 'Capo Placement & Tuning Check',
          duration: '8 mins',
          type: 'capo',
          status: 'locked',
          stepsDone: []
        },
        {
          id: 'p4l2',
          title: songA ? `Capo map for ${songA}` : 'Shape-to-Key Translation',
          duration: '14 mins',
          type: 'capo',
          status: 'locked',
          stepsDone: []
        }
      ]
    },
    {
      id: 'p5',
      title: p5Title,
      status: 'locked',
      lessons: [
        p5Lesson1,
        ...(songHeavy
          ? [
              {
                id: 'p5l2',
                title: songB && songB !== songA ? `Polish ${songB}` : 'Play through without stopping',
                duration: '20 mins',
                type: 'strum',
                status: 'locked',
                stepsDone: []
              }
            ]
          : [])
      ]
    }
  ];

  if (techniqueHeavy) {
    phases[0].lessons.push({
      id: 'p1l3',
      title: 'Slow metronome switches',
      duration: '10 mins',
      type: 'chords',
      status: 'locked',
      stepsDone: []
    });
  }

  return phases;
}

/**
 * Append a generated roadmap; enforces max count.
 * @param {object} profile
 * @param {object} roadmap
 */
export function addRoadmapToProfile(profile, roadmap) {
  migrateRoadmapsOnProfile(profile);
  if (profile.roadmaps.length >= MAX_ROADMAPS) {
    throw Object.assign(
      new Error(`You can keep up to ${MAX_ROADMAPS} roadmaps. Delete one first.`),
      { code: 'ROADMAP_LIMIT' }
    );
  }
  profile.roadmaps.push(roadmap);
  profile.activeRoadmapId = roadmap.id;
  profile.roadmap = roadmap;
  return roadmap;
}

/**
 * @param {object} profile
 * @param {string} roadmapId
 */
export function removeRoadmapFromProfile(profile, roadmapId) {
  migrateRoadmapsOnProfile(profile);
  profile.roadmaps = profile.roadmaps.filter((r) => r.id !== roadmapId);
  if (profile.activeRoadmapId === roadmapId) {
    profile.activeRoadmapId = profile.roadmaps[0]?.id || null;
  }
  profile.roadmap = getActiveRoadmap(profile);
}

/**
 * Unlock lessons sequentially; mutate roadmap in place.
 * @param {object | null | undefined} roadmap
 */
export function refreshRoadmapAvailability(roadmap) {
  if (!roadmap?.phases) return;

  let priorComplete = true;
  roadmap.phases.forEach((phase) => {
    let phaseStarted = false;
    let allDone = true;
    phase.lessons.forEach((lesson, idx) => {
      if (lesson.status === 'completed') {
        phaseStarted = true;
        return;
      }
      allDone = false;
      if (priorComplete && idx === 0) {
        lesson.status = 'available';
        phaseStarted = true;
      } else if (idx > 0 && phase.lessons[idx - 1].status === 'completed') {
        lesson.status = 'available';
        phaseStarted = true;
      } else if (lesson.status !== 'available') {
        lesson.status = 'locked';
      }
    });

    if (allDone) phase.status = 'completed';
    else if (phaseStarted) phase.status = 'in-progress';
    else phase.status = priorComplete ? 'available' : 'locked';

    priorComplete = allDone;
  });
}

/**
 * @param {object} roadmap
 * @returns {{ phase: object, lesson: object } | null}
 */
export function findNextLesson(roadmap) {
  if (!roadmap?.phases) return null;
  for (const phase of roadmap.phases) {
    for (const lesson of phase.lessons) {
      if (lesson.status === 'available') return { phase, lesson };
    }
  }
  return null;
}

/**
 * Immediate next lesson in roadmap order (may still be locked until current is completed).
 * @param {object} roadmap
 * @param {string} phaseId
 * @param {string} lessonId
 * @returns {{ phase: object, lesson: object } | null}
 */
export function findLessonAfter(roadmap, phaseId, lessonId) {
  if (!roadmap?.phases?.length) return null;
  const flat = [];
  roadmap.phases.forEach((phase) => {
    (phase.lessons || []).forEach((lesson) => {
      flat.push({ phase, lesson });
    });
  });
  const idx = flat.findIndex((row) => row.phase.id === phaseId && row.lesson.id === lessonId);
  if (idx < 0) return findNextLesson(roadmap);
  return flat[idx + 1] || null;
}

/**
 * Next playable lesson inside a phase (for hub station clicks).
 * @param {object} phase
 */
export function findLessonInPhase(phase) {
  if (!phase?.lessons?.length) return null;
  const available = phase.lessons.find((l) => l.status === 'available');
  if (available) return available;
  const completed = [...phase.lessons].reverse().find((l) => l.status === 'completed');
  return completed || null;
}

/**
 * @param {string} type
 * @returns {string[]}
 */
export function lessonStepsForType(type) {
  return (LESSON_CONTENT[type] || LESSON_CONTENT.chords).steps;
}

/**
 * Count milestones (lessons) for invariants.
 * @param {object} roadmap
 */
export function countMilestones(roadmap) {
  return (roadmap?.phases || []).reduce((n, p) => n + (p.lessons?.length || 0), 0);
}
