import { createProfileStore } from './storage/profile-store.js';
import {
  getMediaStore,
  stripLibraryMedia,
  libraryItemHasEmbeddedMedia
} from './storage/media-store.js';
import {
  escapeHtml,
  escapeHtmlText,
  escapeAttrHtml,
  escapeJsString,
  dataAction
} from './ui/html.js';
import { refreshIcons } from './ui/icons.js';
import { bindDomActions, registerDomActions } from './ui/dom-actions.js';
import {
  SKILL_QUESTIONS,
  FOCUS_OPTIONS,
  skillLevelFromScore,
  parseKnownSongs,
  normalizeFocus
} from './domain/skill-check.js';
import {
  GENRE_LABELS,
  MAX_ROADMAPS,
  generateRoadmap as buildRoadmap,
  refreshRoadmapAvailability,
  findNextLesson,
  findLessonAfter,
  migrateRoadmapsOnProfile,
  getActiveRoadmap,
  setActiveRoadmap,
  addRoadmapToProfile,
  removeRoadmapFromProfile
} from './domain/roadmap.js';
import { buildCorridorMap } from './domain/corridor-map.js';
import {
  buildExerciseSession,
  appendPracticeEvent,
  advanceLearningDayIfNeeded
} from './domain/exercises.js';
import {
  createPracticeClock,
  continuePracticeClock,
  tickPracticeClock,
  msPerBeat as practiceMsPerBeat,
  parseStrumTokens,
  currentChordIndex,
  currentStrumToken
} from './domain/practice-runner.js';
import { clampTranspose } from './domain/transpose.js';
import {
  getLessonDrill,
  clampStepIndex,
  nextStepIndex,
  prevStepIndex,
  allStepsComplete,
  msPerBeat,
  cueForStep,
  lessonPracticeConfig,
  practiceModeForLessonType
} from './domain/lesson-player.js';
import {
  applyLearningPrompt,
  shouldAutoRefreshPrompt,
  buildLearningPrompt
} from './domain/learning-prompt.js';
import { askAssistant, createAssistantMessage } from './domain/assistant.js';
import {
  CHORD_ROOTS,
  listVariations,
  listQualityGroups,
  chordSymbolFor,
  lookupChord,
  getChordInfo,
  upsertChordBankEntry
} from './domain/chord-catalog.js';
import {
  addLibraryItem,
  getLibraryItem,
  updateLibraryItem,
  deleteLibraryItem,
  duplicateLibraryItem,
  queryLibraryItems,
  libraryStats,
  acceptChords,
  sanitizeReviewSymbols,
  uniqueChordOrder,
  practiceChordsForItem,
  extractChords,
  normalizeLibraryItem,
  getSheetPages,
  listLibraryFolders,
  addLibraryFolder,
  updateLibraryFolder,
  deleteLibraryFolder,
  reorderLibraryFolders,
  FOLDER_COLORS,
  folderColorHex,
  LIBRARY_MEDIA_CAP_BYTES,
  LIBRARY_PAGES_CAP_BYTES,
  LIBRARY_MAX_PAGES
} from './domain/library.js';
import {
  detectChordsFromFile,
  detectChordsFromImageSource,
  isAllowedLibraryFile,
  libraryFileType,
  readFileAsDataUrl,
  ensurePdfWorker,
  mediaPagesFromFile
} from './domain/extract-scan.js';
import {
  renderChordDiagramHtml,
  PRACTICE_CHORD_PAGE_SIZE,
  practiceChordPageCount
} from './ui/chord-diagram.js';
import {
  renderSharedPracticeStageHtml,
  renderShapeReviewHtml
} from './ui/practice-stage.js';
import { createSheetPageEditor } from './ui/sheet-page-editor.js';

const store = createProfileStore();
const mediaStore = getMediaStore();
/** Serialize profile+media persists so IndexedDB stays ahead of stripped localStorage writes. */
let persistQueue = Promise.resolve();

const WIZARD_INTAKE_STEPS = ['genres', 'songs', 'focus'];

let authTab = 'signin';
let currentUser = null;
let skillCheckIndex = 0;
let skillCheckScore = 0;
let skillCheckChoice = null;
let wizardPhase = 'questions'; // questions | intake
let wizardIntakeIndex = 0;
let wizardDraft = { genres: [], songsText: '', focus: 'balanced' };
let activeLesson = null;
let lessonDrill = null;
let lessonStepIndex = 0;
let lessonTimerId = null;
let lessonTimerRunning = false;
let lessonClock = null;
let lessonSession = null;
let practiceMode = 'chord';
let practiceTranspose = 0;
let practiceSession = null;
let practiceClock = null;
let practiceTimerId = null;
let practiceRunning = false;
let practiceAudioCtx = null;
let practiceBpmOverride = null;
let practiceChordOverride = null;
let practiceOverrideSource = null;
let practiceOverrideLabel = null;
let practiceProgressionOrder = 'sequence';
/** @type {string[]} unique chords available to drag into the exercise */
let practicePalette = [];
/** @type {{ source: 'palette'|'sequence', symbol: string, index?: number }|null} */
let practiceTrayDrag = null;
let practiceFullscreen = false;
/** Manual / synced page index for the 4-chord practice window */
let practiceChordPageIndex = 0;
/** Include & subdivisions between downbeats in the practice metronome */
let practiceIncludeAnds = false;
let railCollapsed = true;
/** @type {string[]} */
let bankSelectionOrdered = [];
let bankDragSymbol = null;
let finderRoot = 'C';
let finderQuality = 'major';
let finderVariation = 0;
let finderView = 'diagrams';
let finderShowNoteLabels = false;
let finderQualityFilter = 'popular';
/** @type {{ itemId: string, title: string, symbols: string[] }|null} */
let libraryReview = null;
/** @type {string|null} */
let selectedSheetId = null;
let sheetsQuery = '';
let sheetsFilter = 'all';
let sheetsSort = 'updated';
/** @type {Set<string>} */
let sheetsExpandedFolders = new Set(['__unfiled__']);
let sheetsPreviewPageIndex = 0;
let sheetsFullscreenOpen = false;
let sheetsEditMode = false;
/** @type {'draw'|'highlight'|'crop'|'erase'} */
let sheetsEditTool = 'draw';
let sheetsEditColor = '#000000';
/** Brush size percent: 25–300 (100 = default). */
let sheetsEditBrushSize = 100;
/** @type {ReturnType<typeof createSheetPageEditor>|null} */
let sheetsPageEditor = null;
/** @type {number|null} */
let sheetsEditorPageIndex = null;
let sheetsWheelPageAccum = 0;
let sheetsFullscreenGesturesBound = false;
/** @type {string|null} */
let sheetDragId = null;
/** @type {string|null} */
let folderDragId = null;
/** @type {string|null} */
let sheetsColorPickerFolderId = null;
/** @type {MediaStream|null} */
let sheetCameraStream = null;
/** @type {string[]} */
let sheetCameraPages = [];
/** @type {string|null} */
let sheetCameraPendingCapture = null;
let promptRefreshTimer = null;
let activeDialogId = null;
let dialogReturnFocus = null;
let corridorModel = null;
let selectedStationId = null;
let clockTimerId = null;
/** @type {Array<{ role: string, content: string }>} */
let assistantMessages = [];
let assistantPanelOpen = false;
let assistantBusy = false;
/** Default zoom so station labels are readable (viewBox zoom stays crisp). */
const MAP_DEFAULT_SCALE = 2;
let mapViews = {
  overview: { scale: MAP_DEFAULT_SCALE, centerX: null, centerY: null, base: null, bound: false },
  roadmap: { scale: MAP_DEFAULT_SCALE, centerX: null, centerY: null, base: null, bound: false }
};

function persistCurrentUser() {
  if (!currentUser) return;
  migrateRoadmapsOnProfile(currentUser);
  const profileId = currentUser.id;
  const librarySnapshot = Array.isArray(currentUser.library) ? currentUser.library.slice() : [];
  persistQueue = persistQueue
    .then(async () => {
      // Write media first, then strip bulky data URLs from localStorage (PERF-001).
      await mediaStore.syncProfileLibrary(profileId, librarySnapshot);
      if (!currentUser || currentUser.id !== profileId) return;
      const runtimeLibrary = currentUser.library;
      const saved = store.upsertProfile({
        ...currentUser,
        library: stripLibraryMedia(runtimeLibrary)
      });
      currentUser = {
        ...saved,
        library: runtimeLibrary
      };
    })
    .catch((err) => {
      console.warn('[riffle] persist failed', err);
    });
  return persistQueue;
}

async function hydrateProfileMedia(profile) {
  if (!profile) return profile;
  profile.library = await mediaStore.hydrateLibrary(profile.id, profile.library || []);
  return profile;
}

function ensureProfileShape() {
  if (!currentUser) return;
  migrateRoadmapsOnProfile(currentUser);
  if (!Array.isArray(currentUser.knownSongs)) currentUser.knownSongs = [];
  if (!Array.isArray(currentUser.chordBank)) currentUser.chordBank = [];
  if (!Array.isArray(currentUser.library)) currentUser.library = [];
  if (!Array.isArray(currentUser.libraryFolders)) currentUser.libraryFolders = [];
  if (!currentUser.learningFocus) currentUser.learningFocus = 'balanced';
  if (!currentUser.preferences) currentUser.preferences = {};
  if (currentUser.preferences.assistantEnabled === undefined) {
    currentUser.preferences.assistantEnabled = true;
  }
}

function showAuthError(msg) {
  const el = document.getElementById('auth-error');
  el.textContent = msg;
  el.classList.remove('hidden');
}

function getFocusable(container) {
  return [
    ...container.querySelectorAll(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ].filter((el) => {
    if (el.hasAttribute('hidden') || el.closest('[hidden]')) return false;
    const style = window.getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  });
}

function openDialog(id, { initialFocus } = {}) {
  const dialog = document.getElementById(id);
  if (!dialog) return;
  dialogReturnFocus = document.activeElement;
  activeDialogId = id;
  dialog.classList.remove('hidden');
  dialog.removeAttribute('hidden');
  const focusables = getFocusable(dialog);
  const target =
    (initialFocus && dialog.querySelector(initialFocus)) || focusables[0] || dialog;
  requestAnimationFrame(() => target.focus?.());
}

function closeDialog(id) {
  const dialog = document.getElementById(id);
  if (!dialog) return;
  dialog.classList.add('hidden');
  dialog.setAttribute('hidden', '');
  if (activeDialogId === id) activeDialogId = null;
  const restore = dialogReturnFocus;
  dialogReturnFocus = null;
  if (restore && typeof restore.focus === 'function') {
    requestAnimationFrame(() => restore.focus());
  }
}

function setAuthTab(tab) {
  authTab = tab;
  const signin = document.getElementById('auth-tab-signin');
  const signup = document.getElementById('auth-tab-signup');
  const nameField = document.getElementById('auth-name-field');
  const submit = document.getElementById('auth-submit');
  const password = document.getElementById('auth-password');
  document.getElementById('auth-error').classList.add('hidden');

  if (tab === 'signup') {
    signin.className = 'px-3 py-2 text-sm font-medium text-app-muted';
    signup.className =
      'px-3 py-2 text-sm font-medium text-app-accent border-b-2 border-app-accent -mb-px';
    signin.setAttribute('aria-selected', 'false');
    signup.setAttribute('aria-selected', 'true');
    nameField.classList.remove('hidden');
    submit.textContent = 'Create profile';
    if (password) password.setAttribute('autocomplete', 'new-password');
  } else {
    signup.className = 'px-3 py-2 text-sm font-medium text-app-muted';
    signin.className =
      'px-3 py-2 text-sm font-medium text-app-accent border-b-2 border-app-accent -mb-px';
    signin.setAttribute('aria-selected', 'true');
    signup.setAttribute('aria-selected', 'false');
    nameField.classList.add('hidden');
    submit.textContent = 'Sign in';
    if (password) password.setAttribute('autocomplete', 'current-password');
  }
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  const email = document.getElementById('auth-email').value.trim().toLowerCase();
  const password = document.getElementById('auth-password').value;

  try {
    if (authTab === 'signup') {
      const displayName =
        document.getElementById('auth-name').value.trim() || email.split('@')[0];
      const profile = await store.signup({ displayName, email, password });
      await enterApp(profile);
      return;
    }
    const match = await store.authenticate(email, password);
    await enterApp(match);
  } catch (err) {
    showAuthError(err.message || 'Authentication failed.');
  }
}

async function continueAsGuest() {
  const profile = store.createGuest();
  await enterApp(profile);
}

async function enterApp(profile) {
  currentUser = await hydrateProfileMedia(profile);
  ensureProfileShape();
  store.setSession(profile.id);
  closeDialog('auth-gate');
  syncShellRailVisibility(false);
  practiceTranspose = 0;
  // Migrate any still-embedded library media out of localStorage.
  if ((currentUser.library || []).some(libraryItemHasEmbeddedMedia)) {
    void persistCurrentUser();
  }
  renderAll();
  refreshPracticeSession();
  syncAssistantVisibility();
  if (!currentUser.skillCheckDone) openSkillCheck();
  refreshIcons();
}

function signOut() {
  stopLessonTimer();
  stopPracticeRun();
  clearTimeout(promptRefreshTimer);
  store.setSession(null);
  currentUser = null;
  activeLesson = null;
  lessonDrill = null;
  practiceSession = null;
  assistantMessages = [];
  assistantPanelOpen = false;
  syncAssistantVisibility();
  syncShellRailVisibility(false);
  closeDialog('skill-check-modal');
  closeDialog('roadmap-intake-modal');
  document.getElementById('auth-form').reset();
  setAuthTab('signin');
  openDialog('auth-gate', { initialFocus: '#auth-email' });
  refreshIcons();
}

/* ——— Onboarding wizard ——— */

function openSkillCheck() {
  skillCheckIndex = 0;
  skillCheckScore = 0;
  skillCheckChoice = null;
  wizardPhase = 'questions';
  wizardIntakeIndex = 0;
  wizardDraft = {
    genres: [...(currentUser?.genres || [])],
    songsText: (currentUser?.knownSongs || []).join('\n'),
    focus: currentUser?.learningFocus || 'balanced'
  };
  openDialog('skill-check-modal');
  renderSkillCheckStep();
}

function rerunSkillCheck() {
  openSkillCheck();
}

function wizardTotalSteps() {
  return SKILL_QUESTIONS.length + WIZARD_INTAKE_STEPS.length;
}

function wizardCurrentStepNumber() {
  if (wizardPhase === 'questions') return skillCheckIndex + 1;
  return SKILL_QUESTIONS.length + wizardIntakeIndex + 1;
}

function renderSkillCheckStep() {
  const container = document.getElementById('skill-check-steps');
  const title = document.getElementById('skill-check-title');
  const lead = document.getElementById('skill-check-lead');
  const progress = document.getElementById('skill-check-progress');
  const nextBtn = document.getElementById('skill-check-next');
  if (!container) return;

  progress.textContent = `Step ${wizardCurrentStepNumber()} of ${wizardTotalSteps()}`;
  nextBtn.textContent =
    wizardPhase === 'intake' && wizardIntakeIndex === WIZARD_INTAKE_STEPS.length - 1
      ? 'Finish'
      : 'Next';

  if (wizardPhase === 'questions') {
    const q = SKILL_QUESTIONS[skillCheckIndex];
    title.textContent = 'Getting to know your playing';
    lead.textContent = 'Technique questions so we place you at the right level.';
    container.innerHTML = `
      <p class="font-medium mb-3">${q.prompt}</p>
      <div class="space-y-2">
        ${q.options
          .map(
            (opt) => `
          <label class="flex items-center gap-3 border border-app-border rounded-md p-3 cursor-pointer hover:border-app-accent transition-colors">
            <input type="radio" name="skill-q" value="${opt.score}" onchange="skillCheckChoice = Number(this.value)">
            <span class="text-sm">${opt.label}</span>
          </label>
        `
          )
          .join('')}
      </div>
    `;
    skillCheckChoice = null;
    const firstOption = container.querySelector('input[name="skill-q"]');
    if (firstOption) requestAnimationFrame(() => firstOption.focus());
    return;
  }

  const step = WIZARD_INTAKE_STEPS[wizardIntakeIndex];
  if (step === 'genres') {
    title.textContent = 'Music interests';
    lead.textContent = 'Pick the styles you care about most.';
    container.innerHTML = `
      <div class="flex flex-wrap gap-2">
        ${Object.entries(GENRE_LABELS)
          .map(
            ([id, label]) => `
          <label class="cursor-pointer">
            <input type="checkbox" value="${id}" class="peer sr-only wizard-genre"
              ${wizardDraft.genres.includes(id) ? 'checked' : ''}>
            <span class="inline-block px-3 py-2 rounded-md border border-app-border text-sm peer-checked:border-app-accent peer-checked:bg-app-field">${label}</span>
          </label>
        `
          )
          .join('')}
      </div>
    `;
  } else if (step === 'songs') {
    title.textContent = 'Songs you can play';
    lead.textContent = 'List any songs you already play — or want to learn. Optional.';
    container.innerHTML = `
      <textarea id="wizard-songs" rows="4" class="field-input w-full border border-app-border rounded-md px-3 py-2.5 text-sm"
        placeholder="One per line or comma-separated">${escapeHtml(wizardDraft.songsText)}</textarea>
    `;
    requestAnimationFrame(() => document.getElementById('wizard-songs')?.focus());
  } else {
    title.textContent = 'Technique or songs?';
    lead.textContent = 'We’ll shape your first roadmap around this preference.';
    container.innerHTML = `
      <div class="space-y-2">
        ${FOCUS_OPTIONS.map(
          (opt) => `
          <label class="flex items-start gap-3 border border-app-border rounded-md p-3 cursor-pointer hover:border-app-accent transition-colors">
            <input type="radio" name="wizard-focus" value="${opt.id}" class="mt-1"
              ${wizardDraft.focus === opt.id ? 'checked' : ''}>
            <span>
              <span class="block text-sm font-medium">${opt.label}</span>
              <span class="block text-xs text-app-muted mt-0.5">${opt.description}</span>
            </span>
          </label>
        `
        ).join('')}
      </div>
    `;
  }
}

function captureWizardIntakeStep() {
  const step = WIZARD_INTAKE_STEPS[wizardIntakeIndex];
  if (step === 'genres') {
    wizardDraft.genres = Array.from(
      document.querySelectorAll('.wizard-genre:checked')
    ).map((el) => el.value);
    return wizardDraft.genres.length > 0;
  }
  if (step === 'songs') {
    wizardDraft.songsText = document.getElementById('wizard-songs')?.value || '';
    return true;
  }
  if (step === 'focus') {
    const selected = document.querySelector('input[name="wizard-focus"]:checked');
    wizardDraft.focus = normalizeFocus(selected?.value || 'balanced');
    return true;
  }
  return true;
}

function finishSkillWizard() {
  currentUser.skillLevel = skillLevelFromScore(skillCheckScore);
  currentUser.skillCheckDone = true;
  currentUser.genres = wizardDraft.genres.length
    ? wizardDraft.genres
    : ['acoustic-folk', 'rock-alt'];
  currentUser.knownSongs = parseKnownSongs(wizardDraft.songsText);
  currentUser.learningFocus = normalizeFocus(wizardDraft.focus);
  rebuildLearningPrompt();
  persistCurrentUser();
  closeDialog('skill-check-modal');
  renderAll();
  refreshPracticeSession();
}

function advanceSkillCheck() {
  if (wizardPhase === 'questions') {
    const selected = document.querySelector('input[name="skill-q"]:checked');
    if (!selected) return;
    skillCheckScore += Number(selected.value);
    skillCheckIndex += 1;
    if (skillCheckIndex >= SKILL_QUESTIONS.length) {
      wizardPhase = 'intake';
      wizardIntakeIndex = 0;
      renderSkillCheckStep();
      return;
    }
    renderSkillCheckStep();
    return;
  }

  if (!captureWizardIntakeStep()) {
    alert('Pick at least one music interest to continue.');
    return;
  }
  wizardIntakeIndex += 1;
  if (wizardIntakeIndex >= WIZARD_INTAKE_STEPS.length) {
    finishSkillWizard();
    return;
  }
  renderSkillCheckStep();
}

function rebuildLearningPrompt(opts = {}) {
  if (!currentUser) return;
  applyLearningPrompt(currentUser, opts);
}

function schedulePromptRefresh() {
  if (!currentUser?.preferences?.continuousAiAdaptation) return;
  if (!shouldAutoRefreshPrompt(currentUser)) return;
  clearTimeout(promptRefreshTimer);
  promptRefreshTimer = setTimeout(() => {
    if (!currentUser?.preferences?.continuousAiAdaptation) return;
    if (!shouldAutoRefreshPrompt(currentUser)) return;
    rebuildLearningPrompt();
    persistCurrentUser();
    renderPreferences();
  }, 400);
}

function regenerateLearningPrompt() {
  if (!currentUser) return;
  rebuildLearningPrompt({ force: true });
  persistCurrentUser();
  renderPreferences();
}

function resetLearningPrompt() {
  if (!currentUser) return;
  const snapshot = {
    ...currentUser,
    practiceHistory: [],
    roadmap: null,
    roadmaps: [],
    activeRoadmapId: null,
    preferences: { ...currentUser.preferences, continuousAiAdaptation: true }
  };
  const fresh = buildLearningPrompt(snapshot, { force: true });
  if (currentUser.preferences.continuousAiAdaptation) {
    currentUser.learningPrompt = fresh.text;
    currentUser.learningPromptMeta = {
      generatedAt: fresh.generatedAt,
      inputsHash: fresh.inputsHash,
      source: fresh.source
    };
    rebuildLearningPrompt({ force: true });
  } else {
    rebuildLearningPrompt();
  }
  persistCurrentUser();
  renderPreferences();
}

function savePreferences() {
  if (!currentUser) return;
  const skill = document.querySelector('input[name="skill"]:checked');
  currentUser.skillLevel = skill ? skill.value : currentUser.skillLevel;
  currentUser.genres = Array.from(document.querySelectorAll('.genre-check:checked')).map(
    (el) => el.value
  );
  currentUser.preferences.continuousAiAdaptation = document.getElementById('pref-ai').checked;
  currentUser.preferences.assistantEnabled = document.getElementById('pref-assistant').checked;
  currentUser.preferences.cloudSync = document.getElementById('pref-cloud').checked;
  rebuildLearningPrompt();
  persistCurrentUser();
  renderAll();
  refreshPracticeSession();
  syncAssistantVisibility();

  const saved = document.getElementById('prefs-saved');
  saved.classList.remove('hidden');
  setTimeout(() => saved.classList.add('hidden'), 1500);
}

/* ——— Roadmap generation interview ——— */

function generateRoadmap() {
  if (!currentUser) return;
  ensureProfileShape();
  if (!currentUser.skillLevel) {
    alert('Set a skill level first (Preferences or skill check).');
    switchView('profile');
    return;
  }
  if ((currentUser.roadmaps || []).length >= MAX_ROADMAPS) {
    alert(`You can keep up to ${MAX_ROADMAPS} roadmaps. Delete one from the Roadmap page first.`);
    switchView('roadmap');
    return;
  }
  openRoadmapIntake();
}

function openRoadmapIntake() {
  const genreBox = document.getElementById('intake-genre-options');
  const songs = document.getElementById('intake-songs');
  const focusBox = document.getElementById('intake-focus-options');
  const prefGenres = currentUser.genres?.length
    ? currentUser.genres
    : ['acoustic-folk'];
  genreBox.innerHTML = Object.entries(GENRE_LABELS)
    .map(
      ([id, label]) => `
      <label class="cursor-pointer">
        <input type="checkbox" value="${id}" class="peer sr-only intake-genre"
          ${prefGenres.includes(id) ? 'checked' : ''}>
        <span class="inline-block px-3 py-2 rounded-md border border-app-border text-sm peer-checked:border-app-accent peer-checked:bg-app-field">${label}</span>
      </label>
    `
    )
    .join('');
  songs.value = (currentUser.knownSongs || []).join('\n');
  const focus = currentUser.learningFocus || 'balanced';
  focusBox.innerHTML = FOCUS_OPTIONS.map(
    (opt) => `
    <label class="flex items-start gap-3 border border-app-border rounded-md p-3 cursor-pointer hover:border-app-accent transition-colors">
      <input type="radio" name="intake-focus" value="${opt.id}" class="mt-1" ${
        focus === opt.id ? 'checked' : ''
      }>
      <span>
        <span class="block text-sm font-medium">${opt.label}</span>
        <span class="block text-xs text-app-muted mt-0.5">${opt.description}</span>
      </span>
    </label>
  `
  ).join('');
  openDialog('roadmap-intake-modal');
}

function closeRoadmapIntake() {
  closeDialog('roadmap-intake-modal');
}

function confirmRoadmapIntake() {
  if (!currentUser) return;
  const genres = Array.from(document.querySelectorAll('.intake-genre:checked')).map(
    (el) => el.value
  );
  if (!genres.length) {
    alert('Pick at least one music interest.');
    return;
  }
  const knownSongs = parseKnownSongs(document.getElementById('intake-songs')?.value || '');
  const focus = normalizeFocus(
    document.querySelector('input[name="intake-focus"]:checked')?.value || 'balanced'
  );

  currentUser.genres = genres;
  currentUser.knownSongs = knownSongs;
  currentUser.learningFocus = focus;

  try {
    const roadmap = buildRoadmap({
      skillLevel: currentUser.skillLevel,
      genres,
      knownSongs,
      focus
    });
    addRoadmapToProfile(currentUser, roadmap);
  } catch (err) {
    alert(err.message || 'Could not generate roadmap.');
    return;
  }

  rebuildLearningPrompt();
  persistCurrentUser();
  closeRoadmapIntake();
  renderAll();
  switchView('roadmap');
}

function selectRoadmapLine(roadmapId) {
  if (!currentUser) return;
  setActiveRoadmap(currentUser, roadmapId);
  persistCurrentUser();
  renderAll();
}

function deleteRoadmapLine(roadmapId) {
  if (!currentUser) return;
  const ok = confirm('Delete this learning line and its progress?');
  if (!ok) return;
  removeRoadmapFromProfile(currentUser, roadmapId);
  persistCurrentUser();
  renderAll();
}

function renderRoadmap({ preserveSelection = null } = {}) {
  const body = document.getElementById('roadmap-body');
  const subtitle = document.getElementById('roadmap-subtitle');
  const switcher = document.getElementById('roadmap-line-switcher');
  ensureProfileShape();
  const roadmaps = currentUser?.roadmaps || [];
  const roadmap = getActiveRoadmap(currentUser);
  const keepStationId = preserveSelection || selectedStationId;

  if (switcher) {
    if (!roadmaps.length) {
      switcher.innerHTML = '';
    } else {
      switcher.innerHTML = roadmaps
        .map((rm) => {
          const active = rm.id === currentUser.activeRoadmapId;
          return `
          <div class="inline-flex items-center gap-1">
            <button type="button" ${dataAction('selectRoadmapLine', rm.id)}
              class="px-3 py-1.5 rounded-md text-sm font-medium border ${
                active
                  ? 'border-app-accent bg-app-field text-app-accent'
                  : 'border-app-border text-app-muted hover:text-app-text'
              }">${escapeHtml(rm.title)}</button>
            <button type="button" ${dataAction('deleteRoadmapLine', rm.id)}
              class="px-2 py-1.5 rounded-md text-xs text-app-muted hover:text-app-text border border-transparent hover:border-app-border"
              aria-label="Delete ${escapeHtml(rm.title)}">×</button>
          </div>`;
        })
        .join('');
    }
  }

  renderHubMap('roadmap');
  if (keepStationId) {
    selectCorridorStation(keepStationId, { silent: true, syncList: false });
  }

  if (!roadmap) {
    subtitle.textContent = `Up to ${MAX_ROADMAPS} lines from Central Station.`;
    body.innerHTML =
      '<p class="text-app-muted text-sm">No roadmap yet. Generate a line — stations will appear on the map above.</p>';
    return;
  }

  const selectedPhaseId =
    corridorModel?.stations?.find((s) => s.id === selectedStationId)?.phaseId || null;

  subtitle.textContent = `Active: ${roadmap.title} · ${roadmaps.length}/${MAX_ROADMAPS} lines`;
  body.innerHTML = `
    <div class="relative border-l border-app-border ml-3 space-y-8">
      ${roadmap.phases
        .map((phase) => {
          const icon =
            phase.status === 'completed'
              ? '<i data-lucide="check-circle-2" class="w-6 h-6 text-path-green"></i>'
              : phase.status === 'in-progress' || phase.status === 'available'
                ? '<i data-lucide="circle-dot" class="w-6 h-6 text-app-accent"></i>'
                : '<i data-lucide="circle" class="w-6 h-6 text-app-border"></i>';
          const badge =
            phase.status === 'completed'
              ? '<span class="text-xs text-path-green font-medium border border-path-green rounded px-2 py-1">Completed</span>'
              : phase.status === 'in-progress'
                ? '<span class="text-xs text-app-accent font-medium border border-app-accent rounded px-2 py-1">In Progress</span>'
                : phase.status === 'available'
                  ? '<span class="text-xs text-app-muted font-medium border border-app-border rounded px-2 py-1">Ready</span>'
                  : '<i data-lucide="lock" class="w-4 h-4 text-app-muted"></i>';
          const muted = phase.status === 'locked' ? 'opacity-50' : '';
          const selected = selectedPhaseId === phase.id ? 'is-phase-selected' : '';
          return `
            <div class="relative pl-8 roadmap-phase ${muted} ${selected}" data-phase-id="${phase.id}">
              <span class="absolute -left-3 top-1 bg-app-bg rounded-full">${icon}</span>
              <div class="flex items-center justify-between mb-4">
                <h3 class="font-serif text-xl font-medium tracking-tightest ${
                  phase.status === 'in-progress' || phase.status === 'available'
                    ? 'text-app-text'
                    : 'text-app-muted'
                }">${phase.title}</h3>
                ${badge}
              </div>
              <div class="space-y-3">
                ${phase.lessons
                  .map((lesson) => {
                    const clickable =
                      lesson.status === 'available' || lesson.status === 'completed';
                    const iconName =
                      lesson.status === 'locked'
                        ? 'lock'
                        : lesson.status === 'completed'
                          ? 'check'
                          : 'play';
                    const textClass =
                      lesson.status === 'locked' ? 'text-app-muted' : 'font-medium';
                    return `
                      <div class="roadmap-station bg-app-field border border-app-border rounded-md p-4 flex items-center justify-between ${
                        clickable
                          ? 'group cursor-pointer hover:border-app-accent transition-colors'
                          : ''
                      }"
                           ${
                             clickable
                               ? dataAction('openLesson', phase.id, lesson.id)
                               : ''
                           }>
                        <div class="flex items-center">
                          <i data-lucide="${iconName}" class="w-4 h-4 text-app-muted ${
                            clickable ? 'group-hover:text-app-accent' : ''
                          } mr-3 transition-colors"></i>
                          <span class="${textClass}">${lesson.title}</span>
                        </div>
                        <span class="text-xs text-app-muted">${
                          lesson.status === 'locked' ? 'Locked' : lesson.duration
                        }</span>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
  refreshIcons();
}

function stopLessonTimer() {
  if (lessonTimerId) clearInterval(lessonTimerId);
  lessonTimerId = null;
  lessonTimerRunning = false;
  if (lessonClock) lessonClock.running = false;
  const btn = document.getElementById('lesson-timer-btn');
  if (btn) btn.textContent = 'Start';
  const ind = document.getElementById('lesson-beat-indicator');
  if (ind) ind.textContent = '—';
}

function getActiveLessonRecord() {
  const roadmap = getActiveRoadmap(currentUser);
  if (!activeLesson || !roadmap) return null;
  const phase = roadmap.phases.find((p) => p.id === activeLesson.phaseId);
  const lesson = phase?.lessons.find((l) => l.id === activeLesson.lessonId);
  if (!lesson || !phase) return null;
  return { phase, lesson, roadmap };
}

function syncLessonSessionFromDrill() {
  if (!lessonDrill) {
    lessonSession = null;
    lessonClock = null;
    return;
  }
  const bpm = Number(document.getElementById('lesson-bpm')?.value) || lessonDrill.defaultBpm;
  lessonSession = lessonPracticeConfig(lessonDrill, bpm, lessonStepIndex);
  lessonClock = createPracticeClock({
    mode: lessonSession.mode,
    bpm: lessonSession.bpm,
    beatsPerChord: lessonSession.beatsPerChord || 4,
    chordCount: Math.max(lessonSession.chordProgression?.length || 1, 1),
    strumTokens:
      lessonSession.strumTokens || parseStrumTokens(lessonSession.pattern || '')
  });
}

function renderLessonCue() {
  const el = document.getElementById('lesson-cue');
  if (!el || !lessonDrill) return;
  const cue = cueForStep(lessonDrill.type, lessonStepIndex, lessonDrill.cue, lessonDrill);
  const session = lessonSession || lessonPracticeConfig(lessonDrill, undefined, lessonStepIndex);
  const activeIdx = lessonClock ? currentChordIndex(lessonClock) : 0;

  if (cue.kind === 'shape-review' || cue.kind === 'chords') {
    el.innerHTML = renderShapeReviewHtml(cue.beats || [], activeIdx, cue.patternLabel);
    return;
  }

  if (cue.kind === 'capo') {
    el.innerHTML = `
      ${renderSharedPracticeStageHtml({
        session,
        clock: lessonClock,
        running: lessonTimerRunning,
        capo: {
          fret: cue.capoFret,
          shapeChord: cue.shapeChord,
          soundingChord: cue.soundingChord
        },
        diagramSize: 'lg'
      })}
    `;
    return;
  }

  el.innerHTML = renderSharedPracticeStageHtml({
    session,
    clock: lessonClock,
    running: lessonTimerRunning,
    diagramSize: 'lg'
  });
}

function updateLessonBeatIndicator() {
  const ind = document.getElementById('lesson-beat-indicator');
  if (!ind || !lessonClock) {
    if (ind) ind.textContent = '—';
    return;
  }
  if (lessonSession?.mode === 'chord') {
    const chords = lessonSession.chordProgression || [];
    ind.textContent = `Chord ${currentChordIndex(lessonClock) + 1}/${Math.max(chords.length, 1)}`;
  } else {
    ind.textContent = currentStrumToken(lessonClock) || `Beat ${lessonClock.beat + 1}`;
  }
}

function toggleLessonTimer() {
  if (lessonTimerRunning) {
    stopLessonTimer();
    renderLessonCue();
    return;
  }
  syncLessonSessionFromDrill();
  if (!lessonSession || !lessonClock) return;

  ensurePracticeAudio();
  lessonTimerRunning = true;
  lessonClock.running = true;
  document.getElementById('lesson-timer-btn').textContent = 'Pause';
  playMetronomeClick(true);
  renderLessonCue();
  updateLessonBeatIndicator();

  lessonTimerId = setInterval(() => {
    const result = tickPracticeClock(lessonClock);
    if (!result) return;
    lessonClock = result.clock;
    playMetronomeClick(result.hints.accent);
    renderLessonCue();
    updateLessonBeatIndicator();
  }, msPerBeat(lessonSession.bpm));
}

function onLessonBpmChange() {
  const wasRunning = lessonTimerRunning;
  stopLessonTimer();
  syncLessonSessionFromDrill();
  renderLessonCue();
  if (wasRunning) toggleLessonTimer();
}

function openPracticeFromLesson() {
  if (!lessonDrill) {
    openPractice('chord');
    return;
  }
  const bpm = Number(document.getElementById('lesson-bpm')?.value) || lessonDrill.defaultBpm;
  const mode = practiceModeForLessonType(lessonDrill.type, lessonStepIndex, lessonDrill);
  const cfg = lessonPracticeConfig(lessonDrill, bpm, lessonStepIndex);
  openPractice(mode, {
    bpm,
    chords: mode === 'chord' && cfg.chordProgression?.length ? cfg.chordProgression.slice() : null
  });
}

function renderLessonPlayer() {
  const rec = getActiveLessonRecord();
  if (!rec || !lessonDrill) return;
  const { phase, lesson } = rec;
  if (!Array.isArray(lesson.stepsDone)) lesson.stepsDone = [];

  const steps = lessonDrill.steps;
  lessonStepIndex = clampStepIndex(lessonStepIndex, steps.length);

  document.getElementById('lesson-title').textContent = lesson.title;
  document.getElementById('lesson-meta').textContent =
    `${phase.title} · ${lesson.duration} · ${lessonDrill.label}`;
  document.getElementById('lesson-step-progress').textContent =
    `Step ${lessonStepIndex + 1} of ${steps.length}`;
  document.getElementById('lesson-current-step').textContent = steps[lessonStepIndex];
  if (!lessonTimerRunning) syncLessonSessionFromDrill();
  renderLessonCue();

  const bpmInput = document.getElementById('lesson-bpm');
  if (bpmInput && !lessonTimerRunning) {
    if (!bpmInput.dataset.touched) bpmInput.value = String(lessonDrill.defaultBpm);
  }

  document.getElementById('lesson-steps').innerHTML = steps
    .map((step, i) => {
      const done = lesson.stepsDone.includes(i);
      const current = i === lessonStepIndex;
      const textClass = current
        ? 'text-app-text font-medium'
        : done
          ? 'text-app-muted line-through'
          : 'text-app-muted';
      return `
      <li class="flex items-start gap-2 text-sm px-2 py-1.5 rounded ${current ? 'bg-app-field border border-app-border' : ''}">
        <span class="text-app-accent font-medium w-5">${done && !current ? '✓' : i + 1}</span>
        <span class="${textClass}">${step}</span>
      </li>
    `;
    })
    .join('');

  const completeBtn = document.getElementById('lesson-mark-complete');
  if (completeBtn) {
    completeBtn.disabled = !allStepsComplete(lesson.stepsDone, steps.length);
  }
  refreshIcons();
}

function openLesson(phaseId, lessonId, roadmapId) {
  ensureProfileShape();
  if (roadmapId) setActiveRoadmap(currentUser, roadmapId);
  const roadmap = getActiveRoadmap(currentUser);
  const phase = roadmap?.phases.find((p) => p.id === phaseId);
  const lesson = phase?.lessons.find((l) => l.id === lessonId);
  if (!lesson || lesson.status === 'locked') return;

  stopLessonTimer();
  activeLesson = { phaseId, lessonId };
  if (!Array.isArray(lesson.stepsDone)) lesson.stepsDone = [];
  lessonDrill = getLessonDrill(lesson.type, lesson.id);
  const firstIncomplete = lessonDrill.steps.findIndex((_, i) => !lesson.stepsDone.includes(i));
  lessonStepIndex = firstIncomplete >= 0 ? firstIncomplete : 0;
  const bpmInput = document.getElementById('lesson-bpm');
  if (bpmInput) {
    delete bpmInput.dataset.touched;
    bpmInput.value = String(lessonDrill.defaultBpm);
    bpmInput.oninput = () => {
      bpmInput.dataset.touched = '1';
    };
  }
  renderLessonPlayer();
  switchView('lesson');
}

function lessonCompleteStep() {
  const rec = getActiveLessonRecord();
  if (!rec || !lessonDrill) return;
  const { lesson } = rec;
  if (!Array.isArray(lesson.stepsDone)) lesson.stepsDone = [];
  if (!lesson.stepsDone.includes(lessonStepIndex)) {
    lesson.stepsDone.push(lessonStepIndex);
  }
  persistCurrentUser();
  stopLessonTimer();
  if (lessonStepIndex < lessonDrill.steps.length - 1) {
    lessonStepIndex = nextStepIndex(lessonStepIndex, lessonDrill.steps.length);
  }
  renderLessonPlayer();
}

function lessonPrevStep() {
  if (!lessonDrill) return;
  stopLessonTimer();
  lessonStepIndex = prevStepIndex(lessonStepIndex, lessonDrill.steps.length);
  renderLessonPlayer();
}

function toggleLessonStep(index, checked) {
  const rec = getActiveLessonRecord();
  if (!rec) return;
  const { lesson } = rec;
  if (!Array.isArray(lesson.stepsDone)) lesson.stepsDone = [];
  if (checked && !lesson.stepsDone.includes(index)) lesson.stepsDone.push(index);
  if (!checked) lesson.stepsDone = lesson.stepsDone.filter((i) => i !== index);
  persistCurrentUser();
  renderLessonPlayer();
}

function closeSkillCheck() {
  closeDialog('skill-check-modal');
}

function isAssistantEnabled() {
  return !!currentUser && currentUser.preferences?.assistantEnabled !== false;
}

function syncAssistantVisibility() {
  const root = document.getElementById('assistant-root');
  const panel = document.getElementById('assistant-panel');
  const launcher = document.getElementById('assistant-launcher');
  if (!root || !panel || !launcher) return;

  const enabled = isAssistantEnabled();
  root.hidden = !enabled;
  if (!enabled) {
    assistantPanelOpen = false;
    panel.hidden = true;
    launcher.setAttribute('aria-expanded', 'false');
    return;
  }

  panel.hidden = !assistantPanelOpen;
  launcher.setAttribute('aria-expanded', assistantPanelOpen ? 'true' : 'false');
  if (assistantPanelOpen) renderAssistantMessages();
  refreshIcons();
}

function renderAssistantMessages() {
  const el = document.getElementById('assistant-messages');
  if (!el) return;
  if (!assistantMessages.length) {
    el.innerHTML = `<p class="assistant-msg assistant-msg--empty">Ask anything about guitar technique or practice.<br>Try “What is Travis picking?”</p>`;
    return;
  }
  el.innerHTML = assistantMessages
    .map((m) => {
      const kind = m.role === 'user' ? 'user' : m.role === 'error' ? 'error' : 'assistant';
      const text = String(m.content || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      return `<div class="assistant-msg assistant-msg--${kind}">${text}</div>`;
    })
    .join('');
  el.scrollTop = el.scrollHeight;
}

function toggleAssistantPanel(force) {
  if (!isAssistantEnabled()) return;
  assistantPanelOpen = typeof force === 'boolean' ? force : !assistantPanelOpen;
  syncAssistantVisibility();
  if (assistantPanelOpen) {
    requestAnimationFrame(() => document.getElementById('assistant-input')?.focus());
  }
}

function clearAssistantChat() {
  assistantMessages = [];
  renderAssistantMessages();
}

const ASSISTANT_SIZE_KEY = 'riffle.assistantPanelSize';
const ASSISTANT_MIN_WIDTH = 288;
const ASSISTANT_MIN_HEIGHT = 256;

function clampAssistantSize(width, height) {
  const maxW = Math.max(ASSISTANT_MIN_WIDTH, window.innerWidth - 32);
  const maxH = Math.max(ASSISTANT_MIN_HEIGHT, window.innerHeight - 104);
  return {
    width: Math.min(Math.max(width, ASSISTANT_MIN_WIDTH), maxW),
    height: Math.min(Math.max(height, ASSISTANT_MIN_HEIGHT), maxH)
  };
}

function applyAssistantPanelSize(width, height) {
  const panel = document.getElementById('assistant-panel');
  if (!panel) return;
  const size = clampAssistantSize(width, height);
  panel.style.width = `${size.width}px`;
  panel.style.height = `${size.height}px`;
  return size;
}

function persistAssistantPanelSize(width, height) {
  try {
    localStorage.setItem(ASSISTANT_SIZE_KEY, JSON.stringify({ width, height }));
  } catch {
    /* ignore quota / private mode */
  }
}

function restoreAssistantPanelSize() {
  try {
    const raw = localStorage.getItem(ASSISTANT_SIZE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.width === 'number' && typeof parsed?.height === 'number') {
      applyAssistantPanelSize(parsed.width, parsed.height);
    }
  } catch {
    /* ignore bad JSON */
  }
}

function initAssistantResize() {
  const handle = document.getElementById('assistant-resize');
  const panel = document.getElementById('assistant-panel');
  if (!handle || !panel || handle.dataset.bound === '1') return;
  handle.dataset.bound = '1';
  restoreAssistantPanelSize();

  let drag = null;

  const onPointerMove = (event) => {
    if (!drag) return;
    const nextW = drag.startWidth + (drag.startX - event.clientX);
    const nextH = drag.startHeight + (drag.startY - event.clientY);
    applyAssistantPanelSize(nextW, nextH);
  };

  const endDrag = (event) => {
    if (!drag) return;
    if (event?.pointerId != null) {
      try {
        handle.releasePointerCapture(event.pointerId);
      } catch {
        /* already released */
      }
    }
    const size = applyAssistantPanelSize(panel.offsetWidth, panel.offsetHeight);
    persistAssistantPanelSize(size.width, size.height);
    drag = null;
    document.body.style.userSelect = '';
    document.body.style.cursor = '';
  };

  handle.addEventListener('pointerdown', (event) => {
    if (event.button != null && event.button !== 0) return;
    event.preventDefault();
    drag = {
      startX: event.clientX,
      startY: event.clientY,
      startWidth: panel.offsetWidth,
      startHeight: panel.offsetHeight
    };
    handle.setPointerCapture(event.pointerId);
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'nwse-resize';
  });

  handle.addEventListener('pointermove', onPointerMove);
  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('pointercancel', endDrag);

  handle.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 24 : 12;
    let width = panel.offsetWidth;
    let height = panel.offsetHeight;
    if (event.key === 'ArrowLeft') width += step;
    else if (event.key === 'ArrowRight') width -= step;
    else if (event.key === 'ArrowUp') height += step;
    else if (event.key === 'ArrowDown') height -= step;
    else return;
    event.preventDefault();
    const size = applyAssistantPanelSize(width, height);
    persistAssistantPanelSize(size.width, size.height);
  });

  window.addEventListener('resize', () => {
    if (panel.hidden) return;
    applyAssistantPanelSize(panel.offsetWidth, panel.offsetHeight);
  });
}

async function sendAssistantMessage(event) {
  event?.preventDefault?.();
  if (!isAssistantEnabled() || assistantBusy) return;
  const input = document.getElementById('assistant-input');
  const sendBtn = document.getElementById('assistant-send');
  const text = input?.value?.trim();
  if (!text) return;

  assistantMessages.push(createAssistantMessage('user', text));
  if (input) input.value = '';
  renderAssistantMessages();
  assistantBusy = true;
  if (sendBtn) sendBtn.disabled = true;

  const lessonTitle = (() => {
    const rec = getActiveLessonRecord();
    return rec?.lesson?.title || null;
  })();

  try {
    const reply = await askAssistant({
      messages: assistantMessages.filter((m) => m.role === 'user' || m.role === 'assistant'),
      profile: currentUser,
      lessonTitle
    });
    assistantMessages.push(createAssistantMessage('assistant', reply));
  } catch (err) {
    assistantMessages.push({
      role: 'error',
      content: err?.message || 'Assistant request failed.'
    });
  } finally {
    assistantBusy = false;
    if (sendBtn) sendBtn.disabled = false;
    renderAssistantMessages();
  }
}

function resumePrimaryAction() {
  if (!currentUser) return;
  if (!currentUser.skillCheckDone) {
    openSkillCheck();
    return;
  }
  const roadmap = getActiveRoadmap(currentUser);
  const next = roadmap ? findNextLesson(roadmap) : null;
  if (next) {
    openLesson(next.phase.id, next.lesson.id);
    return;
  }
  if (!roadmap) {
    generateRoadmap();
    return;
  }
  switchView('roadmap');
}

function openNextLesson() {
  resumePrimaryAction();
}

function completeCurrentLesson() {
  const rec = getActiveLessonRecord();
  if (!rec) return;
  const { lesson, roadmap } = rec;
  const steps = lessonDrill?.steps || getLessonDrill(lesson.type, lesson.id).steps;
  if (!allStepsComplete(lesson.stepsDone || [], steps.length)) {
    lesson.stepsDone = steps.map((_, i) => i);
  }
  const phaseId = activeLesson.phaseId;
  const lessonId = activeLesson.lessonId;
  lesson.status = 'completed';
  advanceLearningDayIfNeeded(currentUser);
  currentUser.practiceHistory = appendPracticeEvent(currentUser.practiceHistory, {
    type: 'lesson',
    summary: lesson.title,
    meta: { phaseId, lessonId, roadmapId: roadmap.id }
  });
  refreshRoadmapAvailability(roadmap);
  stopLessonTimer();
  persistCurrentUser();
  schedulePromptRefresh();
  renderAll();
  renderHubMap('both');

  const next = findLessonAfter(roadmap, phaseId, lessonId);
  if (next) {
    openLesson(next.phase.id, next.lesson.id, roadmap.id);
    return;
  }

  activeLesson = null;
  lessonDrill = null;
  switchView('roadmap');
}

/* ——— Timed practice ——— */

function ensurePracticeAudio() {
  if (practiceAudioCtx) return practiceAudioCtx;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  practiceAudioCtx = new Ctx();
  return practiceAudioCtx;
}

function playMetronomeClick(accent = false) {
  const ctx = ensurePracticeAudio();
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.value = accent ? 1200 : 880;
  gain.gain.value = accent ? 0.08 : 0.045;
  osc.connect(gain);
  gain.connect(ctx.destination);
  const now = ctx.currentTime;
  osc.start(now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
  osc.stop(now + 0.06);
}

function syncPracticeModeButtons() {
  document.getElementById('practice-mode-chord').className =
    practiceMode === 'chord'
      ? 'px-4 py-2 rounded-md text-sm font-medium bg-app-accent text-white'
      : 'px-4 py-2 rounded-md text-sm font-medium border border-app-border text-app-muted hover:text-app-text';
  document.getElementById('practice-mode-strum').className =
    practiceMode === 'strum'
      ? 'px-4 py-2 rounded-md text-sm font-medium bg-app-accent text-white'
      : 'px-4 py-2 rounded-md text-sm font-medium border border-app-border text-app-muted hover:text-app-text';
}

function syncPracticeOrderControls() {
  const strip = document.getElementById('practice-order-controls');
  const hasOverride = Array.isArray(practiceChordOverride) && practiceChordOverride.length > 0;
  if (strip) strip.classList.toggle('hidden', !hasOverride);
  document.getElementById('practice-order-sequence')?.classList.toggle(
    'is-active',
    practiceProgressionOrder === 'sequence'
  );
  document.getElementById('practice-order-random')?.classList.toggle(
    'is-active',
    practiceProgressionOrder === 'random'
  );
  const label = document.getElementById('practice-override-label');
  if (label) {
    label.textContent = hasOverride
      ? `${practiceOverrideLabel || 'Custom progression'}: ${practiceChordOverride.join(' → ')}`
      : '';
  }
}

function uniqueSymbols(list) {
  const out = [];
  const seen = new Set();
  for (const raw of list || []) {
    const symbol = String(raw || '').trim();
    if (!symbol || seen.has(symbol)) continue;
    seen.add(symbol);
    out.push(symbol);
  }
  return out;
}

function bankSymbols() {
  return uniqueSymbols(
    (currentUser?.chordBank || []).map((entry) => entry.symbol || entry.normalized || entry)
  );
}

function ensurePracticePalette(extra = []) {
  practicePalette = uniqueSymbols([
    ...practicePalette,
    ...bankSymbols(),
    ...(practiceChordOverride || []),
    ...extra
  ]);
}

function commitPracticeSequence(next) {
  stopPracticeRun();
  const sequence = Array.isArray(next) ? next.slice() : [];
  practiceChordOverride = sequence.length ? sequence : null;
  if (practiceChordOverride) {
    practiceOverrideSource = practiceOverrideSource || 'custom';
    practiceOverrideLabel =
      practiceOverrideLabel ||
      (practiceOverrideSource === 'chord-bank'
        ? 'Chord bank drill'
        : practiceOverrideSource === 'song'
          ? 'Sheet music drill'
          : 'Custom chord drill');
  } else {
    practiceOverrideSource = null;
    practiceOverrideLabel = null;
  }
  ensurePracticePalette();
  syncPracticeOrderControls();
  refreshPracticeSession();
}

function renderPracticeTray() {
  const paletteEl = document.getElementById('practice-palette');
  const sequenceEl = document.getElementById('practice-sequence');
  if (!paletteEl || !sequenceEl) return;

  ensurePracticePalette(practiceSession?.chordProgression || []);
  const sequence =
    Array.isArray(practiceChordOverride) && practiceChordOverride.length
      ? practiceChordOverride
      : practiceSession?.chordProgression || [];

  if (!practicePalette.length) {
    paletteEl.innerHTML =
      '<span class="practice-tray-empty">Add chords from your chord bank to use them here.</span>';
  } else {
    paletteEl.innerHTML = practicePalette
      .map(
        (symbol) => `
        <button type="button" class="practice-tray-chip" draggable="true"
                data-symbol="${escapeAttrHtml(symbol)}"
                ondragstart="onPracticePaletteDragStart(event)"
                ondragend="onPracticeTrayDragEnd(event)"
                ${dataAction('appendPracticeChord', symbol)}
                title="Drag or click to add">${escapeHtmlText(symbol)}</button>`
      )
      .join('');
  }

  if (!sequence.length) {
    sequenceEl.innerHTML =
      '<span class="practice-tray-empty">Drop chords here to build the exercise order.</span>';
  } else {
    sequenceEl.innerHTML = sequence
      .map(
        (symbol, index) => `
        <div class="practice-tray-chip practice-tray-chip--seq" draggable="true"
             data-symbol="${escapeAttrHtml(symbol)}" data-index="${index}"
             ondragstart="onPracticeSeqDragStart(event)"
             ondragover="onPracticeSeqItemDragOver(event)"
             ondrop="onPracticeSeqItemDrop(event)"
             ondragend="onPracticeTrayDragEnd(event)">
          <span>${escapeHtmlText(symbol)}</span>
          <button type="button" class="practice-tray-chip__remove" aria-label="Remove ${escapeAttrHtml(symbol)}"
                  ${dataAction('removePracticeChordAt', index)} data-stop>×</button>
        </div>`
      )
      .join('');
  }
}

function appendPracticeChord(symbol) {
  const sequence =
    Array.isArray(practiceChordOverride) && practiceChordOverride.length
      ? practiceChordOverride.slice()
      : (practiceSession?.chordProgression || []).slice();
  sequence.push(symbol);
  commitPracticeSequence(sequence);
}

function removePracticeChordAt(index) {
  const sequence =
    Array.isArray(practiceChordOverride) && practiceChordOverride.length
      ? practiceChordOverride.slice()
      : (practiceSession?.chordProgression || []).slice();
  if (index < 0 || index >= sequence.length) return;
  sequence.splice(index, 1);
  commitPracticeSequence(sequence);
}

function clearPracticeSequence() {
  commitPracticeSequence([]);
}

function onPracticePaletteDragStart(event) {
  const symbol = event.currentTarget?.dataset?.symbol;
  if (!symbol) return;
  practiceTrayDrag = { source: 'palette', symbol };
  event.currentTarget?.classList.add('is-dragging');
  event.dataTransfer?.setData('text/plain', JSON.stringify(practiceTrayDrag));
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copyMove';
}

function onPracticeSeqDragStart(event) {
  const symbol = event.currentTarget?.dataset?.symbol;
  const index = Number(event.currentTarget?.dataset?.index);
  if (!symbol || !Number.isFinite(index)) return;
  practiceTrayDrag = { source: 'sequence', symbol, index };
  event.currentTarget?.classList.add('is-dragging');
  event.dataTransfer?.setData('text/plain', JSON.stringify(practiceTrayDrag));
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}

function onPracticeTrayDragEnd(event) {
  event.currentTarget?.classList.remove('is-dragging');
  practiceTrayDrag = null;
}

function onPracticeSeqDragOver(event) {
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
}

function readPracticeTrayDrag(event) {
  if (practiceTrayDrag) return practiceTrayDrag;
  try {
    return JSON.parse(event.dataTransfer?.getData('text/plain') || '');
  } catch {
    const symbol = event.dataTransfer?.getData('text/plain');
    return symbol ? { source: 'palette', symbol } : null;
  }
}

function onPracticeSeqDrop(event) {
  event.preventDefault();
  const drag = readPracticeTrayDrag(event);
  if (!drag?.symbol) return;
  const sequence =
    Array.isArray(practiceChordOverride) && practiceChordOverride.length
      ? practiceChordOverride.slice()
      : (practiceSession?.chordProgression || []).slice();
  if (drag.source === 'sequence' && Number.isFinite(drag.index)) {
    const [item] = sequence.splice(drag.index, 1);
    sequence.push(item);
  } else {
    sequence.push(drag.symbol);
  }
  commitPracticeSequence(sequence);
}

function onPracticeSeqItemDragOver(event) {
  event.preventDefault();
  event.stopPropagation();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
}

function onPracticeSeqItemDrop(event) {
  event.preventDefault();
  event.stopPropagation();
  const drag = readPracticeTrayDrag(event);
  const targetIndex = Number(event.currentTarget?.dataset?.index);
  if (!drag?.symbol || !Number.isFinite(targetIndex)) return;
  const sequence =
    Array.isArray(practiceChordOverride) && practiceChordOverride.length
      ? practiceChordOverride.slice()
      : (practiceSession?.chordProgression || []).slice();

  if (drag.source === 'sequence' && Number.isFinite(drag.index)) {
    const from = drag.index;
    if (from === targetIndex) return;
    const [item] = sequence.splice(from, 1);
    sequence.splice(targetIndex, 0, item);
  } else {
    sequence.splice(targetIndex, 0, drag.symbol);
  }
  commitPracticeSequence(sequence);
}

function toggleShellRail() {
  railCollapsed = !railCollapsed;
  const rail = document.getElementById('shell-rail');
  const btn = document.getElementById('shell-rail-toggle');
  rail?.classList.toggle('is-collapsed', railCollapsed);
  if (btn) {
    btn.setAttribute('aria-expanded', railCollapsed ? 'false' : 'true');
    btn.setAttribute('aria-label', railCollapsed ? 'Expand navigation' : 'Collapse navigation');
  }
  refreshIcons();
}

/** Hide the nav rail until a session exists, and while a lesson is in focus mode. */
function syncShellRailVisibility(lessonFocus) {
  const shellRail = document.getElementById('shell-rail');
  if (!shellRail) return;
  const inLessonFocus =
    typeof lessonFocus === 'boolean'
      ? lessonFocus
      : document.getElementById('app-shell')?.classList.contains('lesson-focus-mode');
  const hide = !currentUser || !!inLessonFocus;
  shellRail.classList.toggle('hidden', hide);
  if (hide) shellRail.setAttribute('hidden', '');
  else shellRail.removeAttribute('hidden');
}

function syncPracticeFullscreenUi() {
  const shell = document.getElementById('practice-stage-shell');
  const btn = document.getElementById('practice-fullscreen-btn');
  const label = document.getElementById('practice-fullscreen-label');
  shell?.classList.toggle('is-fullscreen', practiceFullscreen);
  if (btn) btn.setAttribute('aria-pressed', practiceFullscreen ? 'true' : 'false');
  if (label) label.textContent = practiceFullscreen ? 'Exit full screen' : 'Full screen';
  const icon = btn?.querySelector('[data-lucide]');
  if (icon) {
    icon.setAttribute('data-lucide', practiceFullscreen ? 'minimize' : 'maximize');
    refreshIcons();
  }
}

function togglePracticeFullscreen(force) {
  practiceFullscreen = typeof force === 'boolean' ? force : !practiceFullscreen;
  syncPracticeFullscreenUi();
}

function exitPracticeFullscreenIfNeeded() {
  if (!practiceFullscreen) return;
  togglePracticeFullscreen(false);
}

function setPracticeMode(mode) {
  const wasRunning = practiceRunning;
  pausePracticeTimer();
  practiceRunning = false;
  practiceMode = mode;
  if (!practiceOverrideSource) {
    practiceChordOverride = null;
    practiceOverrideLabel = null;
  }
  syncPracticeModeButtons();
  syncPracticeOrderControls();
  // Mode switch changes the exercise type — start the playhead fresh.
  practiceClock = null;
  refreshPracticeSession();
  if (wasRunning) resumePracticeTimer({ click: true });
}

function setPracticeOrder(order) {
  practiceProgressionOrder = order === 'random' ? 'random' : 'sequence';
  syncPracticeOrderControls();
  applyPracticeSettingChange();
}

function nudgeTranspose(delta) {
  const next = practiceTranspose + delta;
  const { value, clamped } = clampTranspose(next);
  practiceTranspose = value;
  const hint = document.getElementById('practice-transpose-hint');
  if (hint) hint.classList.toggle('hidden', !clamped && next === value);
  if (clamped || next !== value) hint?.classList.remove('hidden');
  applyPracticeSettingChange();
}

function practiceBeatsPerChord() {
  return practiceIncludeAnds && practiceMode === 'chord' ? 8 : 4;
}

function practiceTickMs() {
  const bpm = practiceSession?.bpm || 85;
  const base = practiceMsPerBeat(bpm);
  return practiceIncludeAnds && practiceMode === 'chord' ? Math.max(1, Math.round(base / 2)) : base;
}

function syncPracticeAndsButton() {
  const btn = document.getElementById('practice-ands-btn');
  if (!btn) return;
  btn.classList.toggle('is-active', practiceIncludeAnds);
  btn.setAttribute('aria-pressed', practiceIncludeAnds ? 'true' : 'false');
}

function togglePracticeAnds() {
  practiceIncludeAnds = !practiceIncludeAnds;
  syncPracticeAndsButton();
  applyPracticeSettingChange();
}

function nudgePracticeBpm(delta) {
  const input = document.getElementById('practice-bpm-input');
  const current = Number(input?.value) || practiceSession?.bpm || 85;
  const next = Math.max(40, Math.min(180, current + Number(delta || 0)));
  if (input) input.value = String(next);
  onPracticeBpmChange();
}

/**
 * Apply a non-destructive settings change (BPM / transpose / &s) without
 * wiping beat, chord index, or loop progress — and keep running if it was.
 */
function applyPracticeSettingChange() {
  const wasRunning = practiceRunning;
  pausePracticeTimer();
  refreshPracticeSession({ preserveProgress: true });
  if (wasRunning) resumePracticeTimer({ click: false });
}

function refreshPracticeSession({ preserveProgress = false } = {}) {
  if (!currentUser) return;
  const difficulty = 'standard';
  const bpmInput = document.getElementById('practice-bpm-input');
  const bpmFromInput = bpmInput ? Number(bpmInput.value) : NaN;
  const bpm =
    practiceBpmOverride ||
    (Number.isFinite(bpmFromInput) && bpmFromInput > 0 ? bpmFromInput : undefined);
  const prevClock = practiceClock;
  const hadProgress =
    !!prevClock && (prevClock.beat > 0 || prevClock.loopsCompleted > 0 || prevClock.chordIndex > 0);

  practiceSession = buildExerciseSession({
    mode: practiceMode,
    difficulty,
    skillLevel: currentUser.skillLevel,
    transpose: practiceTranspose,
    chordProgression: practiceChordOverride || undefined,
    bpm,
    label: practiceChordOverride
      ? practiceOverrideLabel || 'Custom chord drill'
      : undefined,
    progressionOrder: practiceChordOverride ? practiceProgressionOrder : 'sequence'
  });
  practiceTranspose = practiceSession.transpose;
  practiceBpmOverride = null;

  document.getElementById('practice-transpose').textContent =
    practiceTranspose === 0 ? '0' : (practiceTranspose > 0 ? '+' : '') + practiceTranspose;
  const bpmLabel = document.getElementById('practice-bpm');
  if (bpmLabel) bpmLabel.textContent = `${practiceSession.bpm} BPM`;
  if (bpmInput && document.activeElement !== bpmInput) {
    bpmInput.value = String(practiceSession.bpm);
  }
  const hint = document.getElementById('practice-transpose-hint');
  if (hint && practiceSession.transposeClamped) hint.classList.remove('hidden');

  const clockOpts = {
    mode: practiceSession.mode,
    bpm: practiceSession.bpm,
    beatsPerChord: practiceBeatsPerChord(),
    chordCount: Math.max(practiceSession.chordProgression?.length || 1, 1),
    strumTokens: parseStrumTokens(practiceSession.pattern || ''),
    running: practiceRunning
  };
  practiceClock =
    preserveProgress && prevClock
      ? continuePracticeClock(prevClock, clockOpts)
      : createPracticeClock(clockOpts);

  if (preserveProgress && practiceClock) {
    syncPracticePageFromActiveChord();
  } else {
    practiceChordPageIndex = 0;
  }

  syncPracticeOrderControls();
  syncPracticeAndsButton();
  renderPracticeStage();
  renderPracticeTray();
  const status = document.getElementById('practice-status');
  if (status && !practiceRunning) {
    if (preserveProgress && hadProgress) {
      status.textContent =
        practiceSession.mode === 'chord'
          ? `Paused · chord ${currentChordIndex(practiceClock) + 1}/${practiceSession.chordProgression.length} · loops ${practiceClock.loopsCompleted}`
          : `Paused · loops ${practiceClock.loopsCompleted}`;
    } else if (!preserveProgress) {
      status.textContent = 'Ready — press Start to begin a timed session.';
    }
  }
  const startBtn = document.getElementById('practice-start-btn');
  if (startBtn && !practiceRunning) startBtn.textContent = 'Start';
  syncPracticePageNav();
}

function onPracticeBpmChange() {
  practiceBpmOverride = Number(document.getElementById('practice-bpm-input')?.value) || null;
  applyPracticeSettingChange();
}

function practicePageStart() {
  return practiceChordPageIndex * PRACTICE_CHORD_PAGE_SIZE;
}

function syncPracticePageFromActiveChord() {
  const chords = practiceSession?.chordProgression || [];
  if (!chords.length) {
    practiceChordPageIndex = 0;
    return;
  }
  const idx = practiceClock ? currentChordIndex(practiceClock) : 0;
  practiceChordPageIndex = Math.floor(idx / PRACTICE_CHORD_PAGE_SIZE);
}

function syncPracticePageNav() {
  const prev = document.getElementById('practice-page-prev');
  const next = document.getElementById('practice-page-next');
  if (!prev || !next) return;
  const chords = practiceSession?.mode === 'chord' ? practiceSession.chordProgression || [] : [];
  const pages = practiceChordPageCount(chords);
  const show = pages > 1;
  prev.hidden = !show;
  next.hidden = !show;
  prev.disabled = !show;
  next.disabled = !show;
  refreshIcons();
}

function shiftPracticeChordPage(delta) {
  const chords = practiceSession?.chordProgression || [];
  const pages = practiceChordPageCount(chords);
  if (pages <= 1) return;
  practiceChordPageIndex = ((practiceChordPageIndex + Number(delta || 0)) % pages + pages) % pages;
  renderPracticeStage();
  syncPracticePageNav();
}

function renderPracticeStage() {
  const stage = document.getElementById('practice-stage');
  if (!stage || !practiceSession) return;
  stage.innerHTML = renderSharedPracticeStageHtml({
    session: practiceSession,
    clock: practiceClock,
    running: practiceRunning,
    diagramSize: 'lg',
    pageStart: practicePageStart(),
    includeAnds: practiceIncludeAnds && practiceSession.mode === 'chord'
  });
  syncPracticePageNav();
  refreshIcons();
}

function pausePracticeTimer() {
  if (practiceTimerId) clearInterval(practiceTimerId);
  practiceTimerId = null;
}

function stopPracticeRun() {
  pausePracticeTimer();
  practiceRunning = false;
  if (practiceClock) practiceClock.running = false;
  const startBtn = document.getElementById('practice-start-btn');
  if (startBtn) startBtn.textContent = 'Start';
}

function syncPracticeRunStatus() {
  if (!practiceSession || !practiceClock) return;
  const token =
    practiceSession.mode === 'strum' ? currentStrumToken(practiceClock) : '';
  const status = document.getElementById('practice-status');
  if (!status) return;
  status.textContent =
    practiceSession.mode === 'chord'
      ? `Chord ${currentChordIndex(practiceClock) + 1}/${practiceSession.chordProgression.length} · loops ${practiceClock.loopsCompleted}`
      : `Hit “${token}” · loops ${practiceClock.loopsCompleted}`;
}

function resumePracticeTimer({ click = true } = {}) {
  if (!practiceSession) return;
  ensurePracticeAudio();
  if (!practiceClock) {
    practiceClock = createPracticeClock({
      mode: practiceSession.mode,
      bpm: practiceSession.bpm,
      beatsPerChord: practiceBeatsPerChord(),
      chordCount: Math.max(practiceSession.chordProgression?.length || 1, 1),
      strumTokens: parseStrumTokens(practiceSession.pattern || '')
    });
  }
  pausePracticeTimer();
  practiceClock.running = true;
  practiceRunning = true;
  const startBtn = document.getElementById('practice-start-btn');
  if (startBtn) startBtn.textContent = 'Pause';
  const status = document.getElementById('practice-status');
  if (status) {
    status.textContent = `Running @ ${practiceSession.bpm} BPM — follow the highlight.`;
  }

  if (click) playMetronomeClick(true);
  renderPracticeStage();
  syncPracticeRunStatus();

  practiceTimerId = setInterval(() => {
    const result = tickPracticeClock(practiceClock);
    if (!result) return;
    practiceClock = result.clock;
    if (result.hints.chordChanged) syncPracticePageFromActiveChord();
    playMetronomeClick(result.hints.accent);
    renderPracticeStage();
    syncPracticeRunStatus();
  }, practiceTickMs());
}

function togglePracticeRun() {
  if (!practiceSession) refreshPracticeSession();
  if (!practiceSession) return;
  if (practiceRunning) {
    stopPracticeRun();
    const status = document.getElementById('practice-status');
    if (status) status.textContent = 'Paused — press Start to continue.';
    renderPracticeStage();
    return;
  }
  resumePracticeTimer({ click: true });
}

function completePracticeSession() {
  if (!practiceSession) refreshPracticeSession();
  if (!practiceSession) return;
  stopPracticeRun();
  advanceLearningDayIfNeeded(currentUser);
  currentUser.practiceHistory = appendPracticeEvent(currentUser.practiceHistory, {
    type: practiceSession.mode === 'strum' ? 'strumming' : 'chord-transition',
    summary: practiceSession.summary,
    meta: {
      difficulty: practiceSession.difficulty,
      transpose: practiceSession.transpose,
      mode: practiceSession.mode,
      loops: practiceClock?.loopsCompleted || 0,
      completed: true,
      source: practiceOverrideSource || null,
      progressionOrder: practiceSession.progressionOrder || 'sequence',
      chords: practiceSession.chordProgression || []
    }
  });
  persistCurrentUser();
  schedulePromptRefresh();
  // Rebuild so random order reshuffles for the next round
  refreshPracticeSession();
  document.getElementById('practice-status').textContent =
    'Session completed and logged. Press Start for another round.';
  renderAll(['sidebar', 'dashboard']);
}

function openPractice(
  mode,
  { chords = null, bpm = null, source = null, label = null, order = 'sequence' } = {}
) {
  stopPracticeRun();
  exitPracticeFullscreenIfNeeded();
  practiceMode = mode || 'chord';
  practiceChordOverride = Array.isArray(chords) && chords.length ? chords.slice() : null;
  practiceOverrideSource = practiceChordOverride ? source || 'custom' : null;
  practiceOverrideLabel =
    label ||
    (practiceOverrideSource === 'chord-bank'
      ? 'Chord bank drill'
      : practiceOverrideSource === 'song'
        ? 'Sheet music drill'
        : practiceChordOverride
          ? 'Custom chord drill'
          : null);
  practiceProgressionOrder = order === 'random' ? 'random' : 'sequence';
  practiceBpmOverride = bpm;
  practicePalette = uniqueSymbols([...(practiceChordOverride || []), ...bankSymbols()]);
  practiceClock = null;
  practiceChordPageIndex = 0;
  syncPracticeModeButtons();
  syncPracticeOrderControls();
  switchView('practice');
}

function logCurrentPractice() {
  if (!currentUser || !practiceSession) refreshPracticeSession();
  if (!practiceSession) return;
  advanceLearningDayIfNeeded(currentUser);
  currentUser.practiceHistory = appendPracticeEvent(currentUser.practiceHistory, {
    type: practiceSession.mode === 'strum' ? 'strumming' : 'chord-transition',
    summary: practiceSession.summary,
    meta: {
      difficulty: practiceSession.difficulty,
      transpose: practiceSession.transpose,
      mode: practiceSession.mode,
      manual: true
    }
  });
  persistCurrentUser();
  schedulePromptRefresh();
  renderAll(['sidebar', 'dashboard']);
  const status = document.getElementById('practice-status');
  if (status) status.textContent = 'Practice logged to your local profile.';
}

function exportProfile() {
  if (!currentUser) return;
  ensureProfileShape();
  const payload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    profile: { ...currentUser, passwordHash: undefined }
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `riffle-profile-${currentUser.displayName.replace(/\s+/g, '-').toLowerCase()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importProfile(event) {
  const file = event.target.files?.[0];
  if (!file || !currentUser) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      const incoming = data.profile || data;
      if (!incoming || typeof incoming !== 'object') throw new Error('Invalid file');

      currentUser.displayName = incoming.displayName || currentUser.displayName;
      currentUser.skillLevel = incoming.skillLevel || currentUser.skillLevel;
      currentUser.genres = incoming.genres || currentUser.genres;
      currentUser.knownSongs = incoming.knownSongs || currentUser.knownSongs || [];
      currentUser.learningFocus = incoming.learningFocus || currentUser.learningFocus;
      currentUser.skillCheckDone = incoming.skillCheckDone ?? currentUser.skillCheckDone;
      currentUser.preferences = {
        ...currentUser.preferences,
        ...(incoming.preferences || {})
      };
      currentUser.practiceHistory =
        incoming.practiceHistory || currentUser.practiceHistory;
      if (incoming.roadmaps) {
        currentUser.roadmaps = incoming.roadmaps;
        currentUser.activeRoadmapId = incoming.activeRoadmapId || incoming.roadmaps[0]?.id || null;
        currentUser.roadmap = null;
      } else if (incoming.roadmap) {
        currentUser.roadmap = incoming.roadmap;
        currentUser.roadmaps = [];
        currentUser.activeRoadmapId = null;
      }
      migrateRoadmapsOnProfile(currentUser);
      currentUser.chordBank = incoming.chordBank || currentUser.chordBank;
      currentUser.library = incoming.library || currentUser.library;
      currentUser.libraryFolders = incoming.libraryFolders || currentUser.libraryFolders || [];
      currentUser.dayCount = incoming.dayCount || currentUser.dayCount;
      rebuildLearningPrompt();
      persistCurrentUser();
      renderAll();
      refreshPracticeSession();
      alert('Profile imported into this local account.');
    } catch {
      alert('Could not import that JSON file.');
    }
    event.target.value = '';
  };
  reader.readAsText(file);
}

function renderSidebar() {
  document.getElementById('sidebar-name').textContent = currentUser.displayName;
  const active = getActiveRoadmap(currentUser);
  document.getElementById('sidebar-plan').textContent = currentUser.isGuest
    ? 'Guest · local only'
    : active
      ? active.title
      : 'Local profile';
  const guestBanner = document.getElementById('guest-persistence-banner');
  if (guestBanner) {
    guestBanner.hidden = !currentUser.isGuest;
  }
}

function updateLocalClock() {
  const el = document.getElementById('local-clock');
  if (!el) return;
  const now = new Date();
  el.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function escapeXml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ——— Hub map pan/zoom (SVG viewBox — keeps labels crisp) ——— */

function getMapDom(which = 'overview') {
  if (which === 'roadmap') {
    return {
      viewport: document.getElementById('roadmap-map-viewport'),
      canvas: document.getElementById('roadmap-map-canvas'),
      svg: document.getElementById('roadmap-map-svg')
    };
  }
  return {
    viewport: document.getElementById('map-viewport'),
    canvas: document.getElementById('map-canvas'),
    svg: document.getElementById('corridor-map-svg')
  };
}

function parseMapViewBox(value) {
  const p = String(value || '0 0 1200 1000')
    .trim()
    .split(/\s+/)
    .map(Number);
  return {
    x: Number.isFinite(p[0]) ? p[0] : 0,
    y: Number.isFinite(p[1]) ? p[1] : 0,
    w: Number.isFinite(p[2]) && p[2] > 0 ? p[2] : 1200,
    h: Number.isFinite(p[3]) && p[3] > 0 ? p[3] : 1000
  };
}

function syncMapBaseFromModel(which = 'overview') {
  const key = which === 'roadmap' ? 'roadmap' : 'overview';
  const state = mapViews[key];
  if (!state || !corridorModel) return state?.base || null;
  state.base = parseMapViewBox(corridorModel.viewBox);
  const hub = corridorModel.hub;
  if (hub && (state.centerX == null || state.centerY == null)) {
    state.centerX = hub.x;
    state.centerY = hub.y;
  }
  return state.base;
}

function applyMapTransform(which = 'overview') {
  const key = which === 'roadmap' ? 'roadmap' : 'overview';
  const state = mapViews[key];
  const { svg, canvas } = getMapDom(key);
  if (!svg || !state) return;
  if (canvas) canvas.style.transform = '';

  const base = state.base || syncMapBaseFromModel(key) || parseMapViewBox(svg.getAttribute('viewBox'));
  state.base = base;
  const hub = corridorModel?.hub;
  if (state.centerX == null || state.centerY == null) {
    state.centerX = hub?.x ?? base.x + base.w / 2;
    state.centerY = hub?.y ?? base.y + base.h / 2;
  }

  const scale = Math.min(4, Math.max(0.55, state.scale || 1));
  state.scale = scale;
  const w = base.w / scale;
  const h = base.h / scale;
  const x = state.centerX - w / 2;
  const y = state.centerY - h / 2;
  svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
}

function zoomHubMap(factor, which = 'overview') {
  const key = which === 'roadmap' ? 'roadmap' : 'overview';
  const state = mapViews[key];
  state.scale = Math.min(4, Math.max(0.55, state.scale * factor));
  applyMapTransform(key);
}

function resetHubMapView(which = 'overview') {
  const key = which === 'roadmap' ? 'roadmap' : 'overview';
  const hub = corridorModel?.hub;
  syncMapBaseFromModel(key);
  mapViews[key].scale = MAP_DEFAULT_SCALE;
  mapViews[key].centerX = hub?.x ?? mapViews[key].centerX;
  mapViews[key].centerY = hub?.y ?? mapViews[key].centerY;
  applyMapTransform(key);
}

function bindMapPanZoom(which = 'overview') {
  const key = which === 'roadmap' ? 'roadmap' : 'overview';
  const state = mapViews[key];
  if (state.bound) return;
  const { viewport } = getMapDom(key);
  if (!viewport) return;
  state.bound = true;

  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  viewport.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.corridor-station')) return;
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    viewport.classList.add('is-dragging');
    viewport.setPointerCapture?.(e.pointerId);
  });
  viewport.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    const base = state.base || syncMapBaseFromModel(key);
    if (!base) return;
    const rect = viewport.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const visibleW = base.w / state.scale;
    const visibleH = base.h / state.scale;
    state.centerX -= (dx * visibleW) / rect.width;
    state.centerY -= (dy * visibleH) / rect.height;
    applyMapTransform(key);
  });
  const endDrag = (e) => {
    dragging = false;
    viewport.classList.remove('is-dragging');
    try {
      viewport.releasePointerCapture?.(e.pointerId);
    } catch {
      /* ignore */
    }
  };
  viewport.addEventListener('pointerup', endDrag);
  viewport.addEventListener('pointercancel', endDrag);
  viewport.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.08 : 1 / 1.08;
      zoomHubMap(factor, key);
    },
    { passive: false }
  );
}

function syncMapCallout(station, { prefix = 'map' } = {}) {
  const title = document.getElementById(`${prefix}-callout-title`);
  const hint = document.getElementById(`${prefix}-callout-hint`);
  const label = document.getElementById(`${prefix}-callout-label`);
  const action = document.getElementById(`${prefix}-callout-action`);
  if (!station) {
    if (title) title.textContent = '—';
    if (hint) {
      hint.textContent =
        prefix === 'roadmap'
          ? 'Click a station to preview its lessons below.'
          : 'Pick a station on the map.';
    }
    if (action) {
      action.disabled = true;
      action.textContent = 'Open lesson';
    }
    return;
  }
  if (label) {
    label.textContent = station.isHub
      ? 'Central Station'
      : station.isNext
        ? 'Next station'
        : station.kind === 'action'
          ? 'Start here'
          : 'Selected station';
  }
  if (title) title.textContent = station.label;
  if (hint) hint.textContent = station.sub;
  if (action) {
    const locked = station.action === 'locked';
    action.disabled = locked;
    if (station.action === 'generate') action.textContent = 'New roadmap';
    else if (station.action === 'preferences') action.textContent = 'Open Preferences';
    else if (locked) action.textContent = 'Locked';
    else if (station.isHub) action.textContent = 'New roadmap';
    else action.textContent = 'Open lesson';
  }
}

function selectCorridorStation(stationId, { silent, svgRoot, syncList = true } = {}) {
  selectedStationId = stationId;
  const station = corridorModel?.stations?.find((s) => s.id === stationId) || null;
  syncMapCallout(station, { prefix: 'map' });
  syncMapCallout(station, { prefix: 'roadmap' });

  const roots = svgRoot
    ? [svgRoot]
    : [document.getElementById('corridor-map-svg'), document.getElementById('roadmap-map-svg')];
  roots.filter(Boolean).forEach((svg) => {
    svg.querySelectorAll('.corridor-station').forEach((node) => {
      node.classList.toggle('is-selected', node.dataset.stationId === stationId);
    });
  });

  if (syncList && station?.roadmapId && currentUser) {
    const changed = currentUser.activeRoadmapId !== station.roadmapId;
    if (changed) {
      setActiveRoadmap(currentUser, station.roadmapId);
      persistCurrentUser();
      if (!silent) renderRoadmapKeepingSelection(stationId);
    } else if (!silent) {
      highlightRoadmapPhase(station.phaseId);
    }
  }

  if (!silent) refreshIcons();
}

function renderRoadmapKeepingSelection(stationId) {
  const keep = stationId || selectedStationId;
  renderRoadmap({ preserveSelection: keep });
}

function highlightRoadmapPhase(phaseId) {
  const body = document.getElementById('roadmap-body');
  if (!body) return;
  body.querySelectorAll('[data-phase-id]').forEach((el) => {
    const active = phaseId && el.dataset.phaseId === phaseId;
    el.classList.toggle('is-phase-selected', active);
    if (active) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });
}

function activateSelectedStation() {
  const station = corridorModel?.stations?.find((s) => s.id === selectedStationId);
  if (!station || station.action === 'locked') return;
  if (station.action === 'generate' || (station.isHub && station.action === 'generate')) {
    generateRoadmap();
    return;
  }
  if (station.action === 'preferences') {
    switchView('profile');
    return;
  }
  if (station.roadmapId) {
    setActiveRoadmap(currentUser, station.roadmapId);
    persistCurrentUser();
  }
  if (station.phaseId && station.lessonId) {
    openLesson(station.phaseId, station.lessonId, station.roadmapId);
  }
}

function paintHubSvg(svg, model) {
  if (!svg || !model) return;
  svg.setAttribute('viewBox', model.viewBox);

  const routesMarkup = model.routes
    .map(
      (route) => `
    <path class="corridor-route${route.dashed ? ' is-dashed' : ''}" data-route-id="${escapeXml(
      route.id
    )}" d="${route.d}" stroke="${route.color}"></path>`
    )
    .join('');

  const stationsMarkup = model.stations
    .map((station) => {
      const labelY = station.y - (station.isHub ? 36 : 30);
      const trunc =
        station.label.length > 32 ? `${station.label.slice(0, 30)}…` : station.label;
      const locked = station.status === 'locked';
      const classes = [
        'corridor-station',
        locked ? 'is-locked' : '',
        station.isNext ? 'is-next' : '',
        station.isHub ? 'is-hub' : ''
      ]
        .filter(Boolean)
        .join(' ');
      const r = station.isHub ? 18 : 11;
      return `
      <g class="${classes}"
         data-station-id="${escapeXml(station.id)}"
         tabindex="${locked ? -1 : 0}"
         role="button"
         aria-label="${escapeXml(station.label)} — ${escapeXml(station.sub)}"
         aria-disabled="${locked ? 'true' : 'false'}">
        <circle class="station-ring" cx="${station.x}" cy="${station.y}" r="${r + 6}" fill="transparent" stroke="transparent"></circle>
        <circle class="station-disk" cx="${station.x}" cy="${station.y}" r="${r}" fill="${
          locked ? '#B9AE9F' : station.color
        }"></circle>
        ${
          station.status === 'completed'
            ? `<circle cx="${station.x}" cy="${station.y}" r="4.5" fill="#F3EEE6"></circle>`
            : ''
        }
        <text class="station-label" x="${station.x}" y="${labelY}" text-anchor="middle">${escapeXml(
          trunc
        )}</text>
      </g>`;
    })
    .join('');

  const vb = String(model.viewBox || '0 0 1200 1000')
    .split(/\s+/)
    .map(Number);
  const [vbX, vbY, vbW, vbH] = [
    Number.isFinite(vb[0]) ? vb[0] : 0,
    Number.isFinite(vb[1]) ? vb[1] : 0,
    Number.isFinite(vb[2]) ? vb[2] : 1200,
    Number.isFinite(vb[3]) ? vb[3] : 1000
  ];
  svg.innerHTML = `
    <rect x="${vbX}" y="${vbY}" width="${vbW}" height="${vbH}" fill="transparent"></rect>
    ${routesMarkup}
    ${stationsMarkup}
  `;

  svg.querySelectorAll('.corridor-station').forEach((node) => {
    const id = node.dataset.stationId;
    node.addEventListener('click', (e) => {
      e.stopPropagation();
      selectCorridorStation(id, { svgRoot: svg });
    });
    node.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      selectCorridorStation(id, { svgRoot: svg });
      activateSelectedStation();
    });
    node.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectCorridorStation(id, { svgRoot: svg });
        activateSelectedStation();
      }
    });
  });
}

function renderHubMap(which = 'overview') {
  ensureProfileShape();
  corridorModel = buildCorridorMap({
    roadmaps: currentUser?.roadmaps || [],
    activeRoadmapId: currentUser?.activeRoadmapId || null,
    genres: currentUser?.genres || [],
    canGenerate: !!currentUser?.skillLevel
  });

  if (which === 'overview' || which === 'both') {
    const legend = document.getElementById('corridor-legend');
    if (legend) {
      legend.innerHTML = (corridorModel.legend || [])
        .map(
          (item) => `
      <span class="legend-item">
        <span class="swatch" style="background:${item.color}"></span>
        ${escapeXml(item.label)}
      </span>`
        )
        .join('');
    }
    const courseLabel = document.getElementById('overview-course-label');
    if (courseLabel) {
      courseLabel.textContent = corridorModel.courseTitle || 'Central Station';
    }
    paintHubSvg(document.getElementById('corridor-map-svg'), corridorModel);
    syncMapBaseFromModel('overview');
    bindMapPanZoom('overview');
    applyMapTransform('overview');
  }

  if (which === 'roadmap' || which === 'both') {
    paintHubSvg(document.getElementById('roadmap-map-svg'), corridorModel);
    syncMapBaseFromModel('roadmap');
    bindMapPanZoom('roadmap');
    applyMapTransform('roadmap');
  }

  const preferred =
    (corridorModel.next &&
      corridorModel.stations.find(
        (s) =>
          s.roadmapId === corridorModel.next.roadmapId &&
          s.phaseId === corridorModel.next.phaseId
      )?.id) ||
    corridorModel.stations.find((s) => s.isHub)?.id ||
    corridorModel.stations[0]?.id ||
    null;
  selectCorridorStation(preferred, { silent: true, syncList: false });
}

function renderCorridorMap() {
  renderHubMap('overview');
}

function renderDashboard() {
  document.getElementById('dashboard-welcome').textContent =
    `Welcome back, ${currentUser.displayName}. You are on Day ${currentUser.dayCount} of your learning plan.`;

  document.getElementById('stat-skill').textContent = currentUser.skillLevel
    ? currentUser.skillLevel[0].toUpperCase() + currentUser.skillLevel.slice(1)
    : 'Not set';
  document.getElementById('stat-genres').textContent = currentUser.genres.length
    ? currentUser.genres.map((g) => GENRE_LABELS[g] || g).join(', ')
    : 'Not set';
  document.getElementById('stat-chords').textContent = String(
    (currentUser.chordBank || []).length
  );

  const scans = document.getElementById('recent-scans');
  if (currentUser.library?.length) {
    scans.innerHTML = currentUser.library
      .slice(-3)
      .reverse()
      .map(
        (item) => `
      <li class="flex items-center text-sm">
        <i data-lucide="file-text" class="w-4 h-4 text-app-muted mr-3"></i>
        <span class="truncate flex-1">${escapeHtmlText(item.name || item.title || item)}</span>
      </li>
    `
      )
      .join('');
  } else {
    scans.innerHTML =
      '<li class="text-sm text-app-muted">No sheets yet.</li>';
  }

  const activity = document.getElementById('recent-activity');
  const activityPanel = document.getElementById('overview-activity-panel');
  const events = (currentUser.practiceHistory || []).slice(-8).reverse();
  if (activity) {
    if (!events.length) {
      activity.innerHTML =
        '<li class="text-sm text-app-muted">No practice logged yet.</li>';
    } else {
      activity.innerHTML = events
        .map((e) => {
          const when = new Date(e.at).toLocaleString();
          return `
          <li class="flex items-start text-sm gap-3">
            <i data-lucide="activity" class="w-4 h-4 text-app-muted mt-0.5"></i>
            <div>
              <p class="font-medium">${escapeHtmlText(e.summary || e.label || '')}</p>
              <p class="text-xs text-app-muted">${escapeHtmlText(e.type || '')} · ${escapeHtmlText(when)}</p>
            </div>
          </li>
        `;
        })
        .join('');
    }
  }

  const libraryPanel = document.getElementById('overview-library-panel');
  if (libraryPanel) {
    libraryPanel.hidden = !(currentUser.library && currentUser.library.length);
  }
  const strip = document.getElementById('overview-strip');
  if (strip) {
    strip.classList.toggle('is-sparse', !events.length);
  }
  if (activityPanel) {
    activityPanel.hidden = false;
  }

  const nextTitle = document.getElementById('dashboard-next-title');
  const nextSub = document.getElementById('dashboard-next-sub');
  const nextBtnLabel = document.getElementById('dashboard-next-btn-label');
  const secondaryBtn = document.getElementById('dashboard-secondary-btn');
  const headline = document.getElementById('overview-headline');
  const statusText = document.getElementById('overview-status-text');
  const quickDrills = document.querySelectorAll('.overview-quick-drill');
  const active = getActiveRoadmap(currentUser);
  const found = active ? findNextLesson(active) : null;
  const skillDone = !!currentUser.skillCheckDone;

  if (found) {
    if (headline) headline.textContent = 'Practice continues';
    nextTitle.textContent = found.lesson.title;
    nextSub.textContent = `Next station: ${found.lesson.title} (${found.lesson.duration}).`;
    nextBtnLabel.textContent = 'Resume Practice';
    if (secondaryBtn) secondaryBtn.hidden = false;
    if (statusText) statusText.textContent = 'Ready to practice';
    quickDrills.forEach((el) => {
      el.hidden = false;
    });
  } else if (active) {
    if (headline) headline.textContent = 'Practice continues';
    nextTitle.textContent = 'Line complete';
    nextSub.textContent = `${active.title} is complete. Start another line when you are ready.`;
    nextBtnLabel.textContent = 'View Roadmap';
    if (secondaryBtn) secondaryBtn.hidden = true;
    if (statusText) statusText.textContent = 'Line complete';
    quickDrills.forEach((el) => {
      el.hidden = false;
    });
  } else if (!skillDone) {
    if (headline) headline.textContent = 'Start your corridor';
    nextTitle.textContent = 'Skill check';
    nextSub.textContent = 'A short placement check sets your starting skill, then you can build your first line.';
    nextBtnLabel.textContent = 'Continue skill check';
    if (secondaryBtn) secondaryBtn.hidden = true;
    if (statusText) statusText.textContent = 'Placement needed';
    quickDrills.forEach((el) => {
      el.hidden = true;
    });
  } else {
    if (headline) headline.textContent = 'Build your first line';
    nextTitle.textContent = 'No line yet';
    nextSub.textContent = 'Generate a learning line from Central Station so your next station appears here.';
    nextBtnLabel.textContent = 'Build your first line';
    if (secondaryBtn) secondaryBtn.hidden = true;
    if (statusText) statusText.textContent = 'Waiting for a line';
    quickDrills.forEach((el) => {
      el.hidden = true;
    });
  }

  updateLocalClock();
  renderCorridorMap();
}

function renderPreferences() {
  document.querySelectorAll('input[name="skill"]').forEach((input) => {
    input.checked = input.value === currentUser.skillLevel;
  });
  document.querySelectorAll('.genre-check').forEach((input) => {
    input.checked = currentUser.genres.includes(input.value);
  });
  document.getElementById('pref-ai').checked = !!currentUser.preferences.continuousAiAdaptation;
  const prefAssistant = document.getElementById('pref-assistant');
  if (prefAssistant) {
    prefAssistant.checked = currentUser.preferences.assistantEnabled !== false;
  }
  document.getElementById('pref-cloud').checked = !!currentUser.preferences.cloudSync;
  document
    .getElementById('cloud-tools')
    .classList.toggle('hidden', !currentUser.preferences.cloudSync);
  document.getElementById('learning-prompt').textContent =
    currentUser.learningPrompt || 'Save preferences to generate a prompt.';
  const metaEl = document.getElementById('learning-prompt-meta');
  if (metaEl) {
    const meta = currentUser.learningPromptMeta;
    if (meta?.generatedAt) {
      const when = new Date(meta.generatedAt).toLocaleString();
      metaEl.textContent = `Source: ${meta.source} · Updated ${when}`;
    } else {
      metaEl.textContent = 'Not generated yet.';
    }
  }
}

function renderChordFinder() {
  const rootsEl = document.getElementById('chord-finder-roots');
  const qualsEl = document.getElementById('chord-finder-qualities');
  if (!rootsEl || !qualsEl) return;

  const info = getChordInfo(finderRoot, finderQuality);
  const popularOnly = finderQualityFilter === 'popular';
  const groups = listQualityGroups({ popularOnly });
  if (!groups.some((g) => g.qualities.some((q) => q.id === finderQuality))) {
    finderQuality = groups[0]?.qualities[0]?.id || 'major';
  }

  rootsEl.innerHTML = CHORD_ROOTS.map(
    (root) => `
    <button type="button" class="chord-finder-chip${root === finderRoot ? ' is-active is-root' : ''}"
            ${dataAction('setFinderRoot', root)}>${root}</button>`
  ).join('');

  qualsEl.innerHTML = groups
    .map(
      (group) => `
      <div class="chord-finder-family">
        <p class="chord-finder-family__label">${group.family}</p>
        <div class="chord-finder-qualities">
          ${group.qualities
            .map(
              (q) => `
            <button type="button" class="chord-finder-chip${q.id === finderQuality ? ' is-active is-quality' : ''}"
                    ${dataAction('setFinderQuality', q.id)}>${q.label}</button>`
            )
            .join('')}
        </div>
      </div>`
    )
    .join('');

  document.getElementById('chord-finder-popular')?.classList.toggle('is-active', popularOnly);
  document.getElementById('chord-finder-all')?.classList.toggle('is-active', !popularOnly);

  const variations = listVariations(finderRoot, finderQuality);
  if (finderVariation >= variations.length) finderVariation = 0;
  const voicing =
    variations[finderVariation] || lookupChord(chordSymbolFor(finderRoot, finderQuality));

  const title = document.getElementById('chord-finder-title');
  if (title) title.textContent = info.title;

  const infoEl = document.getElementById('chord-finder-info');
  if (infoEl) {
    const aliases = info.aliases.length ? info.aliases.join(', ') : '—';
    infoEl.innerHTML = `
      <div><dt>Name</dt><dd>${info.name}</dd></div>
      <div><dt>Symbols</dt><dd>${aliases}</dd></div>
      <div><dt>Steps</dt><dd>${info.steps}</dd></div>
      <div><dt>Notes</dt><dd class="chord-finder-notes">${info.notesText}</dd></div>
    `;
  }

  const diagram = document.getElementById('chord-finder-diagram');
  const grid = document.getElementById('chord-finder-grid');
  const showDiagrams = finderView === 'diagrams';
  document.getElementById('chord-finder-view-single')?.classList.toggle('is-active', !showDiagrams);
  document.getElementById('chord-finder-view-diagrams')?.classList.toggle('is-active', showDiagrams);
  const notesBtn = document.getElementById('chord-finder-notes-btn');
  if (notesBtn) {
    notesBtn.textContent = finderShowNoteLabels ? 'Show fingers on dots' : 'Show notes on dots';
    notesBtn.classList.toggle('is-active', finderShowNoteLabels);
  }

  if (diagram) {
    diagram.classList.toggle('hidden', showDiagrams);
    if (!showDiagrams) {
      diagram.innerHTML = renderChordDiagramHtml(voicing, {
        size: 'lg',
        active: true,
        showNotes: finderShowNoteLabels,
        label: false
      });
    }
  }

  if (grid) {
    grid.classList.toggle('hidden', !showDiagrams);
    if (showDiagrams) {
      grid.innerHTML = variations
        .map(
          (v, i) => `
          <button type="button" class="chord-finder-grid__item${i === finderVariation ? ' is-active' : ''}"
                  ${dataAction('setFinderVariation', i)}>
            ${renderChordDiagramHtml(v, {
              size: 'md',
              active: i === finderVariation,
              showNotes: finderShowNoteLabels,
              label: `#${i + 1}`
            })}
          </button>`
        )
        .join('');
    }
  }

  const varsEl = document.getElementById('chord-finder-variations');
  if (varsEl) {
    varsEl.innerHTML = variations
      .map(
        (v, i) => `
      <button type="button" class="chord-finder-chip${i === finderVariation ? ' is-active' : ''}"
              ${dataAction('setFinderVariation', i)} title="${(v.notesText || '').replace(/"/g, '')}">${i + 1}</button>`
      )
      .join('');
  }

  const status = document.getElementById('chord-finder-status');
  if (status) {
    status.textContent = `${variations.length} position${variations.length === 1 ? '' : 's'} · sounding ${info.notesText}`;
  }

  renderChordBankList();
}

function renderChordBankList() {
  const list = document.getElementById('chord-bank-list');
  const count = document.getElementById('chord-bank-count');
  const queue = document.getElementById('chord-bank-queue');
  const practiceBtn = document.getElementById('practice-bank-btn');
  const bank = currentUser?.chordBank || [];
  const bankSymbols = new Set(
    bank.map((entry) => entry.symbol || entry.normalized || entry).map(String)
  );
  bankSelectionOrdered = bankSelectionOrdered.filter((symbol) => bankSymbols.has(symbol));

  if (count) count.textContent = String(bank.length);
  if (practiceBtn) practiceBtn.disabled = bankSelectionOrdered.length === 0;

  if (list) {
    if (!bank.length) {
      list.innerHTML = '<li class="text-sm text-app-muted">Empty — add shapes from the finder.</li>';
    } else {
      list.innerHTML = bank
        .map((entry) => {
          const symbol = String(entry.symbol || entry.normalized || entry);
          const selected = bankSelectionOrdered.includes(symbol);
          return `<li><button type="button" class="chord-finder-chip${selected ? ' is-selected' : ''}" ${dataAction('toggleBankSelection', symbol)}>${symbol}</button></li>`;
        })
        .join('');
    }
  }

  if (queue) {
    if (!bankSelectionOrdered.length) {
      queue.innerHTML =
        '<span class="text-sm text-app-muted">Select chords above, then drag here to reorder.</span>';
    } else {
      queue.innerHTML = bankSelectionOrdered
        .map(
          (symbol) => `
        <div class="chord-bank-queue__item" draggable="true"
             data-symbol="${escapeAttrHtml(symbol)}"
             ondragstart="onBankDragStart(event)"
             ondragover="onBankDragOver(event)"
             ondrop="onBankDrop(event)"
             ondragend="onBankDragEnd(event)">
          <span>${escapeHtmlText(symbol)}</span>
        </div>`
        )
        .join('');
    }
  }
}

function toggleBankSelection(symbol) {
  const idx = bankSelectionOrdered.indexOf(symbol);
  if (idx >= 0) bankSelectionOrdered.splice(idx, 1);
  else bankSelectionOrdered.push(symbol);
  renderChordBankList();
}

function clearBankSelection() {
  bankSelectionOrdered = [];
  renderChordBankList();
}

function onBankDragStart(event) {
  bankDragSymbol = event.currentTarget?.dataset?.symbol || null;
  event.currentTarget?.classList.add('is-dragging');
  event.dataTransfer?.setData('text/plain', bankDragSymbol || '');
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}

function onBankDragOver(event) {
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
}

function onBankDrop(event) {
  event.preventDefault();
  const target = event.currentTarget?.dataset?.symbol;
  const from = bankDragSymbol || event.dataTransfer?.getData('text/plain');
  if (!from || !target || from === target) return;
  const fromIdx = bankSelectionOrdered.indexOf(from);
  const toIdx = bankSelectionOrdered.indexOf(target);
  if (fromIdx < 0 || toIdx < 0) return;
  bankSelectionOrdered.splice(fromIdx, 1);
  bankSelectionOrdered.splice(toIdx, 0, from);
  renderChordBankList();
}

function onBankDragEnd(event) {
  event.currentTarget?.classList.remove('is-dragging');
  bankDragSymbol = null;
}

function setFinderRoot(root) {
  finderRoot = root;
  finderVariation = 0;
  renderChordFinder();
}

function setFinderQuality(quality) {
  finderQuality = quality;
  finderVariation = 0;
  renderChordFinder();
}

function setFinderVariation(index) {
  finderVariation = Number(index) || 0;
  renderChordFinder();
}

function setChordFinderView(view) {
  finderView = view === 'single' ? 'single' : 'diagrams';
  renderChordFinder();
}

function toggleFinderNoteLabels() {
  finderShowNoteLabels = !finderShowNoteLabels;
  renderChordFinder();
}

function setFinderQualityFilter(mode) {
  finderQualityFilter = mode === 'all' ? 'all' : 'popular';
  renderChordFinder();
}

function practiceBankSelection() {
  if (!bankSelectionOrdered.length) return;
  openPractice('chord', {
    chords: bankSelectionOrdered.slice(),
    bpm: 80,
    source: 'chord-bank',
    label: 'Chord bank drill',
    order: 'sequence'
  });
}

function addFinderChordToBank() {
  if (!currentUser) return;
  ensureProfileShape();
  const symbol = chordSymbolFor(finderRoot, finderQuality);
  const result = upsertChordBankEntry(currentUser.chordBank || [], symbol);
  currentUser.chordBank = result.bank;
  persistCurrentUser();
  const status = document.getElementById('chord-finder-status');
  if (status) {
    status.textContent = result.created
      ? `${symbol} added to your chord bank.`
      : `${symbol} is already in your chord bank.`;
  }
  renderChordBankList();
  const stat = document.getElementById('stat-chords');
  if (stat) stat.textContent = String((currentUser.chordBank || []).length);
}

function setLibraryStatus(message) {
  const el = document.getElementById('library-status');
  if (el) el.textContent = message || '';
}

function formatSheetDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  } catch {
    return '';
  }
}

function selectedSheet() {
  if (!currentUser || !selectedSheetId) return null;
  return normalizeLibraryItem(getLibraryItem(currentUser.library || [], selectedSheetId));
}

function sheetPreviewPages(item = selectedSheet()) {
  if (!item) return [];
  const pages = getSheetPages(item);
  if (pages.length) return pages;
  if (item.textContent) return [];
  return [];
}

function clampSheetPreviewPage(item = selectedSheet()) {
  const pages = sheetPreviewPages(item);
  const max = Math.max(0, pages.length - 1);
  sheetsPreviewPageIndex = Math.min(Math.max(0, sheetsPreviewPageIndex), max);
  return pages;
}

function renderSheetPageControls(item) {
  const controls = document.getElementById('sheets-page-controls');
  const label = document.getElementById('sheets-page-label');
  const prevBtn = document.getElementById('sheets-page-prev');
  const nextBtn = document.getElementById('sheets-page-next');
  const fullscreenPages = document.getElementById('sheets-fullscreen-pages');
  const fullscreenLabel = document.getElementById('sheets-fullscreen-page-label');
  const pages = sheetPreviewPages(item);
  const show = Boolean(item);
  const multi = pages.length > 1;
  if (controls) {
    controls.classList.toggle('hidden', !show);
    controls.hidden = !show;
  }
  const text = multi
    ? `Page ${sheetsPreviewPageIndex + 1} of ${pages.length}`
    : pages.length === 1
      ? '1 page'
      : 'No image pages yet';
  if (label) label.textContent = text;
  if (prevBtn) {
    prevBtn.hidden = !multi;
    prevBtn.disabled = !multi;
  }
  if (nextBtn) {
    nextBtn.hidden = !multi;
    nextBtn.disabled = !multi;
  }
  if (fullscreenPages) {
    fullscreenPages.classList.toggle('hidden', !multi);
    fullscreenPages.hidden = !multi;
  }
  if (fullscreenLabel) fullscreenLabel.textContent = multi ? text : '';
}

function renderSheetPreviewContent(item, targetEl, { interactive = false } = {}) {
  if (!targetEl) return false;
  const pages = clampSheetPreviewPage(item);
  let clickable = false;
  if (pages.length) {
    const src = pages[sheetsPreviewPageIndex] || pages[0];
    targetEl.innerHTML = `<img src="${escapeAttrHtml(src)}" alt="${escapeAttrHtml(
      `${item.title || 'Sheet'} page ${sheetsPreviewPageIndex + 1}`
    )}">`;
    clickable = true;
  } else if (item.mediaDataUrl && item.type === 'pdf') {
    targetEl.innerHTML = `<p class="text-sm text-app-muted mb-2">Embedded PDF preview not available in-browser. Chart text from extract:</p><pre>${escapeHtmlText(
      item.textContent || '(no text extracted)'
    )}</pre>`;
    clickable = Boolean(item.textContent);
  } else if (item.textContent) {
    targetEl.innerHTML = `<pre>${escapeHtmlText(item.textContent)}</pre>`;
    clickable = true;
  } else {
    targetEl.innerHTML = `<p class="text-sm text-app-muted">No preview yet for this sheet.</p>`;
  }
  if (interactive) {
    targetEl.classList.toggle('is-clickable', clickable);
    targetEl.onclick = clickable ? () => openSheetFullscreen() : null;
    targetEl.setAttribute('role', clickable ? 'button' : 'presentation');
    if (clickable) {
      targetEl.tabIndex = 0;
      targetEl.onkeydown = (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openSheetFullscreen();
        }
      };
    } else {
      targetEl.removeAttribute('tabindex');
      targetEl.onkeydown = null;
    }
  }
  return clickable;
}

function destroySheetPageEditor() {
  if (sheetsPageEditor) {
    sheetsPageEditor.destroy();
    sheetsPageEditor = null;
  }
  sheetsEditorPageIndex = null;
}

function syncSheetEditToolbar() {
  const editControls = document.getElementById('sheets-edit-controls');
  const editBtn = document.getElementById('sheets-edit-btn');
  const hint = document.getElementById('sheets-fullscreen-hint');
  const overlay = document.getElementById('sheets-fullscreen');
  const pages = sheetPreviewPages(selectedSheet());
  const canEdit = Boolean(pages.length);
  if (editBtn) {
    editBtn.hidden = !canEdit || sheetsEditMode;
    editBtn.textContent = 'Edit';
    editBtn.classList.toggle('is-active', false);
    editBtn.disabled = !canEdit;
  }
  if (editControls) {
    editControls.classList.toggle('hidden', !sheetsEditMode);
    editControls.hidden = !sheetsEditMode;
  }
  if (hint) {
    const showHint = sheetsFullscreenOpen && pages.length > 0;
    hint.classList.toggle('hidden', !showHint);
    hint.hidden = !showHint;
    hint.textContent = sheetsEditMode
      ? sheetsEditTool === 'crop'
        ? 'Drag the handles on the image edges to crop — release to apply'
        : 'Draw, highlight, crop, or erase — Save keeps changes and exits edit'
      : pages.length > 1
        ? 'Scroll or click sides to change pages · Edit to mark up this page'
        : 'Edit to mark up this page';
  }
  overlay?.classList.toggle('is-editing', sheetsEditMode);
  sheetsPageEditor?.setInteractive(sheetsEditMode);
  document.querySelectorAll('#sheets-edit-controls .sheets-edit-tools .btn-secondary').forEach((btn) => {
    const id = btn.id || '';
    const tool = id.replace('sheets-tool-', '');
    btn.classList.toggle('is-active', tool === sheetsEditTool);
  });
  document.querySelectorAll('#sheets-edit-controls .sheets-edit-swatch').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-color') === sheetsEditColor);
  });
  const colorWheel = document.getElementById('sheets-color-wheel');
  if (colorWheel && document.activeElement !== colorWheel) {
    colorWheel.value = normalizeHexColor(sheetsEditColor);
  }
  const brushInput = document.getElementById('sheets-brush-size');
  if (brushInput) {
    if (document.activeElement !== brushInput) {
      brushInput.value = String(sheetsEditBrushSize);
    }
    syncSheetBrushSliderThumb(brushInput, sheetsEditBrushSize);
  }
  sheetsPageEditor?.setBrushScale(sheetsEditBrushSize / 100);
}

function syncSheetBrushSliderThumb(input, sizePct) {
  if (!input) return;
  const pct = Math.min(300, Math.max(25, Number(sizePct) || 100));
  // Scale the thumb itself (0.7× → 2.3×) so size change is obvious.
  const scale = 0.7 + ((pct - 25) / (300 - 25)) * 1.6;
  input.style.setProperty('--brush-thumb-scale', scale.toFixed(3));
  input.setAttribute('aria-valuetext', `${Math.round(pct)}% brush`);
}

async function mountSheetPageEditor(src, pageIndex) {
  const stage = document.getElementById('sheets-fullscreen-stage');
  if (!stage || !src) return;
  if (sheetsPageEditor && sheetsEditorPageIndex === pageIndex) {
    sheetsPageEditor.setTool(sheetsEditTool);
    sheetsPageEditor.setColor(sheetsEditColor);
    sheetsPageEditor.setBrushScale(sheetsEditBrushSize / 100);
    sheetsPageEditor.setInteractive(sheetsEditMode);
    return;
  }
  destroySheetPageEditor();
  stage.innerHTML = `<canvas class="sheets-edit-canvas" aria-label="Sheet music page"></canvas>`;
  const canvas = stage.querySelector('canvas');
  if (!canvas) return;
  sheetsPageEditor = createSheetPageEditor(canvas, {
    onDirty: () => {}
  });
  sheetsEditorPageIndex = pageIndex;
  sheetsPageEditor.setTool(sheetsEditTool);
  sheetsPageEditor.setColor(sheetsEditColor);
  sheetsPageEditor.setBrushScale(sheetsEditBrushSize / 100);
  sheetsPageEditor.setInteractive(sheetsEditMode);
  await sheetsPageEditor.load(src);
}

function syncSheetFullscreenUi() {
  const overlay = document.getElementById('sheets-fullscreen');
  const title = document.getElementById('sheets-fullscreen-title');
  const stage = document.getElementById('sheets-fullscreen-stage');
  const item = selectedSheet();
  if (!overlay) return;
  if (!sheetsFullscreenOpen || !item) {
    sheetsFullscreenOpen = false;
    sheetsEditMode = false;
    destroySheetPageEditor();
    overlay.classList.add('hidden');
    overlay.hidden = true;
    overlay.classList.remove('is-editing');
    if (stage) stage.innerHTML = '';
    syncSheetEditToolbar();
    return;
  }
  overlay.classList.remove('hidden');
  overlay.hidden = false;
  if (title) title.textContent = item.title || 'Sheet music';
  const pages = clampSheetPreviewPage(item);
  if (pages.length) {
    const src = pages[sheetsPreviewPageIndex] || pages[0];
    mountSheetPageEditor(src, sheetsPreviewPageIndex).catch((err) => {
      setLibraryStatus(err?.message || 'Could not open sheet page.');
      destroySheetPageEditor();
      renderSheetPreviewContent(item, stage, { interactive: false });
      syncSheetEditToolbar();
    });
  } else {
    destroySheetPageEditor();
    renderSheetPreviewContent(item, stage, { interactive: false });
  }
  renderSheetPageControls(item);
  syncSheetEditToolbar();
  bindSheetFullscreenGestures();
}

function openSheetFullscreen() {
  const item = selectedSheet();
  if (!item) return;
  const pages = sheetPreviewPages(item);
  if (!pages.length && !item.textContent) return;
  sheetsFullscreenOpen = true;
  sheetsEditMode = false;
  sheetsWheelPageAccum = 0;
  syncSheetFullscreenUi();
}

function closeSheetFullscreen() {
  if (!sheetsFullscreenOpen) return;
  if (sheetsEditMode && sheetsPageEditor?.isDirty?.()) {
    if (!window.confirm('Discard unsaved edits to this page?')) return;
  }
  sheetsFullscreenOpen = false;
  sheetsEditMode = false;
  destroySheetPageEditor();
  syncSheetFullscreenUi();
}

function shiftSheetPreviewPage(delta) {
  if (sheetsEditMode && sheetsPageEditor?.isDirty?.()) {
    if (!window.confirm('Discard unsaved edits and change pages?')) return;
  }
  // While tools are active, only explicit Prev/Next (and this confirm path) turn pages —
  // wheel/side-click stay disabled so drawing isn't interrupted.
  const item = selectedSheet();
  const pages = sheetPreviewPages(item);
  if (pages.length < 2) return;
  sheetsPreviewPageIndex =
    (sheetsPreviewPageIndex + delta + pages.length) % pages.length;
  sheetsWheelPageAccum = 0;
  destroySheetPageEditor();
  renderSheetsDetail();
  if (sheetsFullscreenOpen) syncSheetFullscreenUi();
}

function bindSheetFullscreenGestures() {
  const stage = document.getElementById('sheets-fullscreen-stage');
  if (!stage || sheetsFullscreenGesturesBound) return;
  sheetsFullscreenGesturesBound = true;

  stage.addEventListener(
    'wheel',
    (event) => {
      if (!sheetsFullscreenOpen || sheetsEditMode) return;
      const pages = sheetPreviewPages(selectedSheet());
      if (pages.length < 2) return;
      event.preventDefault();
      sheetsWheelPageAccum += event.deltaY;
      if (Math.abs(sheetsWheelPageAccum) < 70) return;
      const dir = sheetsWheelPageAccum > 0 ? 1 : -1;
      sheetsWheelPageAccum = 0;
      shiftSheetPreviewPage(dir);
    },
    { passive: false }
  );

  stage.addEventListener('click', (event) => {
    if (!sheetsFullscreenOpen || sheetsEditMode) return;
    if (event.target.closest('button, a, input, select, textarea, label')) return;
    const pages = sheetPreviewPages(selectedSheet());
    if (pages.length < 2) return;
    const rect = stage.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const ratio = x / Math.max(1, rect.width);
    if (ratio <= 0.36) shiftSheetPreviewPage(-1);
    else if (ratio >= 0.64) shiftSheetPreviewPage(1);
  });
}

function toggleSheetEditMode() {
  const item = selectedSheet();
  const pages = sheetPreviewPages(item);
  if (!sheetsFullscreenOpen || !pages.length) {
    setLibraryStatus('Open a sheet page in full screen to edit.');
    return;
  }
  if (sheetsEditMode) return;
  sheetsEditMode = true;
  sheetsEditTool = 'draw';
  sheetsPageEditor?.setTool(sheetsEditTool);
  syncSheetEditToolbar();
}

function cancelSheetEditMode() {
  if (!sheetsEditMode) return;
  if (sheetsPageEditor?.isDirty?.()) {
    if (!window.confirm('Discard unsaved edits to this page?')) return;
    destroySheetPageEditor();
    sheetsEditMode = false;
    syncSheetFullscreenUi();
    return;
  }
  sheetsEditMode = false;
  syncSheetEditToolbar();
}

function setSheetEditTool(tool) {
  sheetsEditTool = tool === 'highlight' || tool === 'crop' || tool === 'erase' ? tool : 'draw';
  sheetsPageEditor?.setTool(sheetsEditTool);
  syncSheetEditToolbar();
}

function normalizeHexColor(value) {
  const raw = String(value || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`.toLowerCase();
  }
  return '#000000';
}

function setSheetEditColor(color) {
  sheetsEditColor = normalizeHexColor(color);
  sheetsPageEditor?.setColor(sheetsEditColor);
  syncSheetEditToolbar();
}

function setSheetEditBrushSize(value) {
  const next = Number(value);
  sheetsEditBrushSize = Number.isFinite(next)
    ? Math.min(300, Math.max(25, Math.round(next)))
    : 100;
  const brushInput = document.getElementById('sheets-brush-size');
  if (brushInput) {
    brushInput.value = String(sheetsEditBrushSize);
    syncSheetBrushSliderThumb(brushInput, sheetsEditBrushSize);
  }
  if (sheetsPageEditor) {
    sheetsPageEditor.setBrushScale(sheetsEditBrushSize / 100);
  }
}

function undoSheetEdit() {
  sheetsPageEditor?.undo();
}

function clearSheetEditMarks() {
  sheetsPageEditor?.clearMarks();
}

function saveSheetEdit() {
  const item = selectedSheet();
  if (!currentUser || !item || !sheetsPageEditor) return;
  const pages = getSheetPages(item).slice();
  if (!pages.length) return;
  const dataUrl = sheetsPageEditor.exportJpeg(0.92);
  pages[sheetsPreviewPageIndex] = dataUrl;
  const updated = updateLibraryItem(currentUser.library, item.id, {
    mediaPages: pages,
    mediaDataUrl: pages[0] || null,
    byteSize: pages.reduce((sum, page) => sum + Math.ceil((page.length * 3) / 4), 0)
  });
  currentUser.library = updated.library;
  persistCurrentUser();
  sheetsEditMode = false;
  destroySheetPageEditor();
  setLibraryStatus('Saved edits to this page.');
  renderSheetsDetail();
  syncSheetFullscreenUi();
}

function sheetListItemHtml(item) {
  const chords = item.extractedChords || [];
  const active = item.id === selectedSheetId ? ' is-active' : '';
  const star = item.favorite ? '★ ' : '';
  const pageCount = getSheetPages(item).length;
  const pageHint = pageCount > 1 ? ` · ${pageCount} pages` : '';
  return `
    <li role="listitem">
      <button type="button" class="sheets-list-item${active}" draggable="true"
              data-sheet-id="${escapeAttrHtml(item.id)}"
              ${dataAction('selectSheet', item.id)}
              ondragstart="onSheetDragStart(event, '${escapeJsString(item.id)}')"
              ondragend="onSheetDragEnd(event)">
        <div class="sheets-list-item__title">
          <span>${star}${escapeHtmlText(item.title)}</span>
          <span class="text-xs text-app-muted">${escapeHtmlText(item.type)}${escapeHtmlText(pageHint)}</span>
        </div>
        <p class="sheets-list-item__meta">
          ${
            chords.length
              ? escapeHtmlText(chords.slice(0, 6).join(' · ')) + (chords.length > 6 ? '…' : '')
              : 'No chords yet'
          }
          · ${escapeHtmlText(formatSheetDate(item.updatedAt))}
        </p>
      </button>
    </li>`;
}

function folderColorSwatchesHtml(folderId, activeColor) {
  const noneActive = !activeColor ? ' is-active' : '';
  const swatches = [
    `<button type="button" class="sheets-folder-swatch sheets-folder-swatch--none${noneActive}"
             title="No color"
             aria-label="No color"
             ${dataAction('setLibraryFolderColor', folderId, null)}></button>`
  ];
  for (const color of FOLDER_COLORS) {
    const active = activeColor === color.id ? ' is-active' : '';
    swatches.push(
      `<button type="button" class="sheets-folder-swatch${active}"
               style="--folder-swatch:${escapeAttrHtml(color.hex)}"
               title="${escapeAttrHtml(color.label)}"
               aria-label="${escapeAttrHtml(color.label)}"
               ${dataAction('setLibraryFolderColor', folderId, color.id)}></button>`
    );
  }
  return `<div class="sheets-folder-swatches" role="group" aria-label="Folder colors">${swatches.join(
    ''
  )}</div>`;
}

function folderGroupHtml(folderId, name, items, { canEdit = false, color = null } = {}) {
  const expanded = sheetsExpandedFolders.has(folderId);
  const colorOpen = sheetsColorPickerFolderId === folderId;
  const chevron = expanded ? '▾' : '▸';
  const isRealFolder = folderId !== '__unfiled__';
  const hex = folderColorHex(color);
  const colorClass = [
    hex ? 'has-color' : '',
    expanded ? 'is-expanded' : '',
    colorOpen ? 'is-color-open' : '',
    isRealFolder ? 'is-draggable' : ''
  ]
    .filter(Boolean)
    .join(' ');
  const colorStyle = hex ? ` style="--folder-color:${escapeAttrHtml(hex)}"` : '';
  const actions = canEdit
    ? `<div class="sheets-folder-actions">
         <button type="button" class="sheets-folder-action${
           colorOpen ? ' is-active' : ''
         }" aria-expanded="${colorOpen ? 'true' : 'false'}"
                 ${dataAction('toggleLibraryFolderColorPicker', folderId)}>Color</button>
         <button type="button" class="sheets-folder-action" ${dataAction(
           'renameLibraryFolder',
           folderId
         )}>Rename</button>
         <button type="button" class="sheets-folder-action" ${dataAction(
           'removeLibraryFolder',
           folderId
         )}>Delete</button>
         ${
           colorOpen
             ? folderColorSwatchesHtml(folderId, color)
             : ''
         }
       </div>`
    : '';
  const folderDragAttrs = isRealFolder
    ? `draggable="true"
               ondragstart="onFolderDragStart(event, '${escapeJsString(folderId)}')"
               ondragend="onFolderDragEnd(event)"`
    : '';
  return `
    <div class="sheets-folder-group${colorClass ? ` ${colorClass}` : ''}" role="listitem" data-folder-id="${escapeAttrHtml(
      folderId
    )}"${colorStyle}
         ondragover="onSheetFolderDragOver(event, '${escapeJsString(folderId)}')"
         ondragleave="onSheetFolderDragLeave(event)"
         ondrop="onSheetFolderDrop(event, '${escapeJsString(folderId)}')">
      <div class="sheets-folder-bar">
        <button type="button" class="sheets-folder-head" ${folderDragAttrs}
                ${dataAction('toggleLibraryFolderExpanded', folderId)} aria-expanded="${
                  expanded ? 'true' : 'false'
                }">
          <span class="sheets-folder-head__chevron" aria-hidden="true">${chevron}</span>
          <span class="sheets-folder-head__swatch" aria-hidden="true"></span>
          <span class="sheets-folder-head__name">${escapeHtmlText(name)}</span>
          <span class="sheets-folder-head__count">${items.length}</span>
        </button>
        ${actions}
      </div>
      <ul class="sheets-folder-items" ${expanded ? '' : 'hidden'}>
        ${
          items.length
            ? items.map(sheetListItemHtml).join('')
            : '<li class="text-sm text-app-muted px-3 py-2">Empty folder</li>'
        }
      </ul>
    </div>`;
}

function renderLibraryReview() {
  const panel = document.getElementById('library-review');
  const list = document.getElementById('library-review-list');
  const title = document.getElementById('library-review-title');
  if (!panel || !list) return;
  if (!libraryReview) {
    panel.classList.add('hidden');
    list.innerHTML = '';
    return;
  }
  panel.classList.remove('hidden');
  if (title) title.textContent = libraryReview.title || '';
  list.innerHTML = libraryReview.symbols
    .map(
      (symbol, index) => `
      <div class="library-review-row">
        <input type="text" value="${escapeAttrHtml(symbol)}"
               onchange="updateLibraryReviewChord(${index}, this.value)"
               class="field-input border border-app-border rounded-md px-2 py-1.5 text-sm">
        <button type="button" class="btn-secondary text-sm" ${dataAction('removeLibraryReviewChord', index)}>Remove</button>
      </div>`
    )
    .join('');
}

function renderLibrary() {
  renderChordFinder();
}

function renderSheetsStats() {
  const el = document.getElementById('sheets-stats');
  if (!el || !currentUser) return;
  const stats = libraryStats(currentUser.library || []);
  el.innerHTML = `
    <div class="sheets-stat"><strong>${stats.total}</strong><span>Sheets</span></div>
    <div class="sheets-stat"><strong>${stats.withChords}</strong><span>With chords</span></div>
    <div class="sheets-stat"><strong>${stats.favorites}</strong><span>Favorites</span></div>
    <div class="sheets-stat"><strong>${stats.chordCount}</strong><span>Chord slots</span></div>
  `;
}

function renderSheetsList() {
  const list = document.getElementById('library-list');
  const count = document.getElementById('library-count');
  if (!list || !currentUser) return;
  const items = queryLibraryItems(currentUser.library || [], {
    query: sheetsQuery,
    filter: sheetsFilter,
    sort: sheetsSort
  });
  const folders = listLibraryFolders(currentUser.libraryFolders || []);
  if (count) count.textContent = String(items.length);
  if (!items.length && !folders.length) {
    list.innerHTML =
      '<p class="text-sm text-app-muted p-3">No sheets match — import a file or clear filters.</p>';
    return;
  }
  if (selectedSheetId && !items.some((item) => item.id === selectedSheetId)) {
    // keep selection even if filtered out; list just won't highlight it
  } else if (!selectedSheetId && items[0]) {
    selectedSheetId = items[0].id;
  }

  const byFolder = new Map();
  for (const folder of folders) byFolder.set(folder.id, []);
  const unfiled = [];
  for (const item of items) {
    if (item.folderId && byFolder.has(item.folderId)) byFolder.get(item.folderId).push(item);
    else unfiled.push(item);
  }

  const searching = Boolean(String(sheetsQuery || '').trim()) || sheetsFilter !== 'all';
  if (searching) {
    list.innerHTML = items.length
      ? `<ul class="sheets-folder-items">${items.map(sheetListItemHtml).join('')}</ul>`
      : '<p class="text-sm text-app-muted p-3">No sheets match — import a file or clear filters.</p>';
    return;
  }

  const parts = folders.map((folder) =>
    folderGroupHtml(folder.id, folder.name, byFolder.get(folder.id) || [], {
      canEdit: true,
      color: folder.color
    })
  );
  parts.push(folderGroupHtml('__unfiled__', 'Unfiled', unfiled));
  list.innerHTML = parts.join('');
}

function renderSheetsFolderSelect(item) {
  const select = document.getElementById('sheets-folder-select');
  if (!select || !currentUser) return;
  const folders = listLibraryFolders(currentUser.libraryFolders || []);
  const current = item?.folderId || '';
  select.innerHTML =
    `<option value="">Unfiled</option>` +
    folders
      .map(
        (folder) =>
          `<option value="${escapeAttrHtml(folder.id)}"${
            folder.id === current ? ' selected' : ''
          }>${escapeHtmlText(folder.name)}</option>`
      )
      .join('');
  if (document.activeElement !== select) select.value = current;
}

function renderSheetsDetail() {
  const empty = document.getElementById('sheets-empty');
  const detail = document.getElementById('sheets-detail');
  const item = selectedSheet();
  if (!empty || !detail) return;
  if (!item) {
    empty.classList.remove('hidden');
    detail.classList.add('hidden');
    closeSheetFullscreen();
    renderLibraryReview();
    return;
  }
  empty.classList.add('hidden');
  detail.classList.remove('hidden');

  const titleInput = document.getElementById('sheets-title-input');
  const notesInput = document.getElementById('sheets-notes-input');
  const tagsInput = document.getElementById('sheets-tags-input');
  const meta = document.getElementById('sheets-meta-line');
  const favBtn = document.getElementById('sheets-favorite-btn');
  const practiceBtn = document.getElementById('sheets-practice-btn');
  const bankBtn = document.getElementById('sheets-bank-btn');
  const preview = document.getElementById('sheets-preview');
  const chips = document.getElementById('sheets-chord-chips');
  const chords = item.extractedChords || [];
  const pages = clampSheetPreviewPage(item);

  if (titleInput && document.activeElement !== titleInput) titleInput.value = item.title || '';
  if (notesInput && document.activeElement !== notesInput) notesInput.value = item.notes || '';
  if (tagsInput && document.activeElement !== tagsInput) {
    tagsInput.value = (item.tags || []).join(', ');
  }
  renderSheetsFolderSelect(item);
  if (meta) {
    const pagePart = pages.length > 1 ? ` · ${pages.length} pages` : '';
    meta.textContent = `${item.type}${pagePart} · updated ${formatSheetDate(item.updatedAt)}${
      item.lastExtractAt ? ` · extracted ${formatSheetDate(item.lastExtractAt)}` : ''
    }`;
  }
  if (favBtn) {
    favBtn.textContent = item.favorite ? 'Unfavorite' : 'Favorite';
    favBtn.setAttribute('aria-pressed', item.favorite ? 'true' : 'false');
    favBtn.classList.toggle('is-active', Boolean(item.favorite));
  }
  if (practiceBtn) practiceBtn.disabled = !chords.length;
  if (bankBtn) bankBtn.disabled = !chords.length;

  renderSheetPreviewContent(item, preview, { interactive: true });
  renderSheetPageControls(item);
  if (sheetsFullscreenOpen) syncSheetFullscreenUi();

  if (chips) {
    chips.innerHTML = chords.length
      ? chords
          .map((symbol) => `<span class="sheets-chord-chip">${escapeHtmlText(symbol)}</span>`)
          .join('')
      : '<span class="text-sm text-app-muted">Extract chords, then accept them to practice.</span>';
  }

  renderLibraryReview();
}

function renderSheets() {
  ensureProfileShape();
  if (selectedSheetId && !getLibraryItem(currentUser?.library || [], selectedSheetId)) {
    selectedSheetId = null;
    closeSheetFullscreen();
  }
  renderSheetsStats();
  renderSheetsList();
  renderSheetsDetail();
  refreshIcons();
}

function onSheetsQueryChange() {
  sheetsQuery = document.getElementById('sheets-search')?.value || '';
  sheetsFilter = document.getElementById('sheets-filter')?.value || 'all';
  sheetsSort = document.getElementById('sheets-sort')?.value || 'updated';
  renderSheetsList();
}

function selectSheet(itemId) {
  selectedSheetId = itemId;
  sheetsPreviewPageIndex = 0;
  document.getElementById('sheets-chart-editor')?.classList.add('hidden');
  renderSheetsList();
  renderSheetsDetail();
}

function toggleLibraryFolderExpanded(folderId) {
  if (sheetsExpandedFolders.has(folderId)) sheetsExpandedFolders.delete(folderId);
  else sheetsExpandedFolders.add(folderId);
  if (sheetsColorPickerFolderId && sheetsColorPickerFolderId !== folderId) {
    sheetsColorPickerFolderId = null;
  }
  renderSheetsList();
}

function toggleLibraryFolderColorPicker(folderId) {
  sheetsColorPickerFolderId =
    sheetsColorPickerFolderId === folderId ? null : folderId;
  renderSheetsList();
}

function createLibraryFolder() {
  if (!currentUser) return;
  ensureProfileShape();
  const name = window.prompt('Folder name', 'Setlist');
  if (name == null) return;
  try {
    const created = addLibraryFolder(currentUser.libraryFolders, { name });
    currentUser.libraryFolders = created.folders;
    sheetsExpandedFolders.add(created.folder.id);
    persistCurrentUser();
    setLibraryStatus(`Created folder “${created.folder.name}”.`);
    renderSheets();
  } catch (err) {
    setLibraryStatus(err?.message || 'Could not create folder.');
  }
}

function renameLibraryFolder(folderId) {
  if (!currentUser) return;
  const folder = (currentUser.libraryFolders || []).find((entry) => entry.id === folderId);
  if (!folder) return;
  const name = window.prompt('Rename folder', folder.name);
  if (name == null) return;
  try {
    const updated = updateLibraryFolder(currentUser.libraryFolders, folderId, { name });
    currentUser.libraryFolders = updated.folders;
    persistCurrentUser();
    setLibraryStatus(`Renamed folder to “${updated.folder.name}”.`);
    renderSheets();
  } catch (err) {
    setLibraryStatus(err?.message || 'Could not rename folder.');
  }
}

function removeLibraryFolder(folderId) {
  if (!currentUser) return;
  const folder = (currentUser.libraryFolders || []).find((entry) => entry.id === folderId);
  if (!folder) return;
  if (!window.confirm(`Delete folder “${folder.name}”? Songs inside stay in the library as unfiled.`)) {
    return;
  }
  const removed = deleteLibraryFolder(currentUser.libraryFolders, currentUser.library, folderId);
  currentUser.libraryFolders = removed.folders;
  currentUser.library = removed.library;
  sheetsExpandedFolders.delete(folderId);
  persistCurrentUser();
  setLibraryStatus(`Deleted folder “${folder.name}”.`);
  renderSheets();
}

function saveSelectedSheetFolder() {
  const item = selectedSheet();
  if (!currentUser || !item) return;
  const folderId = document.getElementById('sheets-folder-select')?.value || null;
  moveSheetToFolder(item.id, folderId || null);
}

function moveSheetToFolder(itemId, folderId) {
  if (!currentUser || !itemId) return false;
  ensureProfileShape();
  const item = getLibraryItem(currentUser.library || [], itemId);
  if (!item) return false;
  const nextFolderId = folderId && folderId !== '__unfiled__' ? folderId : null;
  if ((item.folderId || null) === nextFolderId) return false;
  if (nextFolderId && !(currentUser.libraryFolders || []).some((folder) => folder.id === nextFolderId)) {
    return false;
  }
  const updated = updateLibraryItem(currentUser.library, itemId, {
    folderId: nextFolderId
  });
  currentUser.library = updated.library;
  sheetsExpandedFolders.add(nextFolderId || '__unfiled__');
  persistCurrentUser();
  const folderName = nextFolderId
    ? (currentUser.libraryFolders || []).find((folder) => folder.id === nextFolderId)?.name ||
      'folder'
    : 'Unfiled';
  setLibraryStatus(`Moved “${item.title}” to ${folderName}.`);
  renderSheets();
  return true;
}

function clearSheetFolderDropTargets() {
  document
    .querySelectorAll('.sheets-folder-group.is-drop-target, .sheets-folder-group.is-folder-drop-target')
    .forEach((el) => {
      el.classList.remove('is-drop-target', 'is-folder-drop-target');
    });
}

function parseLibraryDragPayload(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  if (text.startsWith('sheet:')) return { kind: 'sheet', id: text.slice(6) };
  if (text.startsWith('folder:')) return { kind: 'folder', id: text.slice(7) };
  // Legacy plain sheet ids
  return { kind: 'sheet', id: text };
}

function onSheetDragStart(event, itemId) {
  sheetDragId = itemId;
  folderDragId = null;
  event.stopPropagation();
  event.currentTarget?.classList.add('is-dragging');
  event.dataTransfer?.setData('text/plain', `sheet:${itemId}`);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}

function onSheetDragEnd(event) {
  sheetDragId = null;
  event.currentTarget?.classList.remove('is-dragging');
  clearSheetFolderDropTargets();
}

function onFolderDragStart(event, folderId) {
  if (!folderId || folderId === '__unfiled__') {
    event.preventDefault();
    return;
  }
  folderDragId = folderId;
  sheetDragId = null;
  sheetsColorPickerFolderId = null;
  const group = event.currentTarget?.closest('.sheets-folder-group');
  group?.classList.add('is-dragging');
  event.dataTransfer?.setData('text/plain', `folder:${folderId}`);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}

function onFolderDragEnd(event) {
  folderDragId = null;
  const group = event.currentTarget?.closest('.sheets-folder-group');
  group?.classList.remove('is-dragging');
  clearSheetFolderDropTargets();
}

function onSheetFolderDragOver(event, folderId) {
  const draggingFolder = Boolean(folderDragId);
  const draggingSheet = Boolean(sheetDragId);
  if (!draggingFolder && !draggingSheet && !event.dataTransfer?.types?.includes('text/plain')) {
    return;
  }
  // Folders reorder onto other real folders only; sheets can land anywhere including Unfiled.
  if (draggingFolder && (folderId === '__unfiled__' || folderId === folderDragId)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  const group = event.currentTarget;
  if (draggingFolder) {
    group?.classList.add('is-folder-drop-target');
    group?.classList.remove('is-drop-target');
    return;
  }
  group?.classList.add('is-drop-target');
  group?.classList.remove('is-folder-drop-target');
  if (folderId && folderId !== '__unfiled__' && !sheetsExpandedFolders.has(folderId)) {
    sheetsExpandedFolders.add(folderId);
    const items = group?.querySelector('.sheets-folder-items');
    if (items) items.hidden = false;
    const head = group?.querySelector('.sheets-folder-head');
    if (head) head.setAttribute('aria-expanded', 'true');
    const chevron = group?.querySelector('.sheets-folder-head__chevron');
    if (chevron) chevron.textContent = '▾';
  }
}

function onSheetFolderDragLeave(event) {
  const group = event.currentTarget;
  if (!group) return;
  const related = event.relatedTarget;
  if (related && group.contains(related)) return;
  group.classList.remove('is-drop-target', 'is-folder-drop-target');
}

function onSheetFolderDrop(event, folderId) {
  event.preventDefault();
  event.currentTarget?.classList.remove('is-drop-target', 'is-folder-drop-target');
  const payload =
    (folderDragId ? { kind: 'folder', id: folderDragId } : null) ||
    (sheetDragId ? { kind: 'sheet', id: sheetDragId } : null) ||
    parseLibraryDragPayload(event.dataTransfer?.getData('text/plain'));
  sheetDragId = null;
  folderDragId = null;
  if (!payload?.id) return;
  if (payload.kind === 'folder') {
    moveFolderBefore(payload.id, folderId === '__unfiled__' ? null : folderId);
    return;
  }
  moveSheetToFolder(payload.id, folderId);
}

function moveFolderBefore(sourceId, targetId) {
  if (!currentUser || !sourceId) return;
  if (sourceId === targetId) return;
  ensureProfileShape();
  const next = reorderLibraryFolders(currentUser.libraryFolders || [], sourceId, targetId);
  currentUser.libraryFolders = next;
  persistCurrentUser();
  const moved = next.find((folder) => folder.id === sourceId);
  setLibraryStatus(moved ? `Moved folder “${moved.name}”.` : 'Folder order updated.');
  renderSheetsList();
}

function setLibraryFolderColor(folderId, color) {
  if (!currentUser || !folderId || folderId === '__unfiled__') return;
  ensureProfileShape();
  try {
    const updated = updateLibraryFolder(currentUser.libraryFolders, folderId, {
      color
    });
    if (!updated.folder) return;
    currentUser.libraryFolders = updated.folders;
    sheetsColorPickerFolderId = null;
    persistCurrentUser();
    setLibraryStatus(
      color
        ? `Set “${updated.folder.name}” to ${
            FOLDER_COLORS.find((entry) => entry.id === color)?.label || 'color'
          }.`
        : `Cleared color on “${updated.folder.name}”.`
    );
    renderSheetsList();
  } catch (err) {
    setLibraryStatus(err?.message || 'Could not update folder color.');
  }
}

function toggleLibraryPaste() {
  document.getElementById('library-paste-panel')?.classList.toggle('hidden');
}

function afterSheetSaved(item, statusMessage) {
  selectedSheetId = item.id;
  setLibraryStatus(statusMessage);
  switchView('sheets');
  renderSheets();
  const dashStat = document.getElementById('stat-chords');
  if (dashStat) dashStat.textContent = String((currentUser.chordBank || []).length);
}

async function importLibraryPaste() {
  if (!currentUser) return;
  ensureProfileShape();
  const title =
    document.getElementById('library-paste-title')?.value?.trim() || 'Pasted chart';
  const text = document.getElementById('library-paste-text')?.value || '';
  try {
    const { library, item } = addLibraryItem(currentUser.library, {
      title,
      type: 'text',
      textContent: text,
      byteSize: text.length
    });
    currentUser.library = library;
    persistCurrentUser();
    const result = extractChords({ text });
    beginLibraryReview(item.id, item.title, result);
    document.getElementById('library-paste-text').value = '';
    document.getElementById('library-paste-panel')?.classList.add('hidden');
    afterSheetSaved(
      item,
      result.status === 'ok'
        ? `Saved “${item.title}” with ${result.candidates.length} chord candidates.`
        : `Saved “${item.title}”. ${result.warnings[0] || 'Edit chords manually.'}`
    );
  } catch (err) {
    setLibraryStatus(err?.message || 'Could not save chart.');
  }
}

function setSheetCameraStatus(message) {
  const el = document.getElementById('sheet-camera-status');
  if (el) el.textContent = message || '';
}

function syncSheetCameraUi() {
  const video = document.getElementById('sheet-camera-video');
  const preview = document.getElementById('sheet-camera-preview');
  const captureBtn = document.getElementById('sheet-camera-capture-btn');
  const retakeBtn = document.getElementById('sheet-camera-retake-btn');
  const keepBtn = document.getElementById('sheet-camera-keep-btn');
  const saveBtn = document.getElementById('sheet-camera-save-btn');
  const thumbs = document.getElementById('sheet-camera-thumbs');
  const reviewing = Boolean(sheetCameraPendingCapture);

  if (video) video.classList.toggle('hidden', reviewing);
  if (preview) {
    preview.classList.toggle('hidden', !reviewing);
    if (reviewing) preview.src = sheetCameraPendingCapture;
  }
  captureBtn?.classList.toggle('hidden', reviewing);
  retakeBtn?.classList.toggle('hidden', !reviewing);
  keepBtn?.classList.toggle('hidden', !reviewing);
  if (saveBtn) {
    saveBtn.disabled = !(sheetCameraPages.length || sheetCameraPendingCapture);
    saveBtn.textContent =
      sheetCameraPages.length || sheetCameraPendingCapture
        ? `Save & extract (${sheetCameraPages.length + (sheetCameraPendingCapture ? 1 : 0)})`
        : 'Save & extract';
  }
  if (thumbs) {
    thumbs.innerHTML = sheetCameraPages
      .map(
        (page, index) => `
        <div class="sheet-camera-thumb">
          <img src="${escapeAttrHtml(page)}" alt="Page ${index + 1}">
          <button type="button" class="sheet-camera-thumb__remove" aria-label="Remove page ${index + 1}"
                  ${dataAction('removeSheetCameraPage', index)}>×</button>
        </div>`
      )
      .join('');
  }
}

async function stopSheetCameraStream() {
  if (!sheetCameraStream) return;
  sheetCameraStream.getTracks().forEach((track) => track.stop());
  sheetCameraStream = null;
  const video = document.getElementById('sheet-camera-video');
  if (video) video.srcObject = null;
}

async function startSheetCameraStream() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera access is not available in this browser.');
  }
  await stopSheetCameraStream();
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1920 },
      height: { ideal: 1080 }
    }
  });
  sheetCameraStream = stream;
  const video = document.getElementById('sheet-camera-video');
  if (video) {
    video.srcObject = stream;
    await video.play().catch(() => {});
  }
}

async function openSheetCameraScan() {
  if (!currentUser) return;
  sheetCameraPages = [];
  sheetCameraPendingCapture = null;
  setSheetCameraStatus('Starting camera…');
  openDialog('sheet-camera-modal', { initialFocus: '#sheet-camera-capture-btn' });
  syncSheetCameraUi();
  refreshIcons();
  try {
    await startSheetCameraStream();
    setSheetCameraStatus('Align the sheet in frame, then capture.');
  } catch (err) {
    setSheetCameraStatus(
      err?.message ||
        'Could not open the camera. You can still use “Use device camera roll” below.'
    );
  }
}

async function closeSheetCameraScan() {
  await stopSheetCameraStream();
  sheetCameraPendingCapture = null;
  sheetCameraPages = [];
  syncSheetCameraUi();
  closeDialog('sheet-camera-modal');
}

function captureSheetCameraPage() {
  const video = document.getElementById('sheet-camera-video');
  const canvas = document.getElementById('sheet-camera-canvas');
  if (!video || !canvas) return;
  if (!video.videoWidth || !video.videoHeight) {
    setSheetCameraStatus('Camera is still warming up — try again in a moment.');
    return;
  }
  if (sheetCameraPages.length >= LIBRARY_MAX_PAGES) {
    setSheetCameraStatus(`You can capture at most ${LIBRARY_MAX_PAGES} pages.`);
    return;
  }
  const maxEdge = 2200;
  const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  const ctx = canvas.getContext('2d');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  sheetCameraPendingCapture = canvas.toDataURL('image/jpeg', 0.92);
  syncSheetCameraUi();
  setSheetCameraStatus('Review the capture — keep it, retake, or save.');
}

function retakeSheetCameraPage() {
  sheetCameraPendingCapture = null;
  syncSheetCameraUi();
  setSheetCameraStatus('Align the sheet in frame, then capture.');
}

function keepSheetCameraPage() {
  if (!sheetCameraPendingCapture) return;
  if (sheetCameraPages.length >= LIBRARY_MAX_PAGES) {
    setSheetCameraStatus(`You can capture at most ${LIBRARY_MAX_PAGES} pages.`);
    return;
  }
  sheetCameraPages.push(sheetCameraPendingCapture);
  sheetCameraPendingCapture = null;
  syncSheetCameraUi();
  setSheetCameraStatus(`Saved page ${sheetCameraPages.length}. Capture another or finish.`);
}

function removeSheetCameraPage(index) {
  if (index < 0 || index >= sheetCameraPages.length) return;
  sheetCameraPages.splice(index, 1);
  syncSheetCameraUi();
  setSheetCameraStatus(
    sheetCameraPages.length
      ? `${sheetCameraPages.length} page${sheetCameraPages.length === 1 ? '' : 's'} ready.`
      : 'Align the sheet in frame, then capture.'
  );
}

async function saveSheetCameraScan() {
  if (!currentUser) return;
  const pages = sheetCameraPages.slice();
  if (sheetCameraPendingCapture) pages.push(sheetCameraPendingCapture);
  if (!pages.length) {
    setSheetCameraStatus('Capture at least one page first.');
    return;
  }
  if (pages.length > LIBRARY_MAX_PAGES) {
    setSheetCameraStatus(`You can capture at most ${LIBRARY_MAX_PAGES} pages.`);
    return;
  }

  ensureProfileShape();
  setSheetCameraStatus(`Extracting chords from ${pages.length} page${pages.length === 1 ? '' : 's'}…`);
  const saveBtn = document.getElementById('sheet-camera-save-btn');
  if (saveBtn) saveBtn.disabled = true;

  try {
    const texts = [];
    for (const page of pages) {
      const detection = await detectChordsFromImageSource(page);
      if (detection.text) texts.push(detection.text);
    }
    const textContent = texts.join('\n\n');
    const stamp = new Date().toISOString().slice(0, 10);
    const title = `Camera scan ${stamp}`;
    const { library, item } = addLibraryItem(currentUser.library, {
      title,
      type: 'image',
      textContent,
      mediaPages: pages,
      mediaDataUrl: pages[0],
      byteSize: pages.reduce((sum, page) => sum + Math.ceil((page.length * 3) / 4), 0)
    });
    currentUser.library = library;
    persistCurrentUser();
    const result = extractChords({ text: textContent });
    beginLibraryReview(item.id, item.title, result);
    await closeSheetCameraScan();
    afterSheetSaved(
      item,
      result.status === 'ok'
        ? `Saved “${item.title}” with ${pages.length} page${pages.length === 1 ? '' : 's'} and ${result.candidates.length} chord candidates.`
        : `Saved “${item.title}” with ${pages.length} page${pages.length === 1 ? '' : 's'}. ${
            result.warnings[0] || 'Edit chords manually.'
          }`
    );
  } catch (err) {
    setSheetCameraStatus(err?.message || 'Could not save the camera scan.');
    if (saveBtn) saveBtn.disabled = false;
  }
}

async function importFromSheetCameraRoll(event) {
  await closeSheetCameraScan();
  return importLibraryFile(event);
}

async function importLibraryFile(event) {
  if (!currentUser) return;
  const input = event?.target;
  const files = input?.files ? Array.from(input.files) : [];
  if (input) input.value = '';
  if (!files.length) return;

  const invalid = files.find((file) => !isAllowedLibraryFile(file));
  if (invalid) {
    setLibraryStatus('Use .txt, .pdf, .png, .jpg, .jpeg, or .webp files.');
    return;
  }

  ensureProfileShape();
  ensurePdfWorker();

  const imageFiles = files.filter((file) => libraryFileType(file) === 'image');
  const otherFiles = files.filter((file) => libraryFileType(file) !== 'image');

  try {
    // Multiple images in one pick become one multi-page sheet.
    if (imageFiles.length > 1 && otherFiles.length === 0) {
      setLibraryStatus(`Reading ${imageFiles.length} pages…`);
      const pages = [];
      const texts = [];
      for (const file of imageFiles.slice(0, LIBRARY_MAX_PAGES)) {
        const pageUrls = await mediaPagesFromFile(file, {
          maxPages: 1,
          maxBytes: LIBRARY_PAGES_CAP_BYTES
        });
        if (pageUrls[0]) pages.push(pageUrls[0]);
        const detection = await detectChordsFromFile(file);
        if (detection.text) texts.push(detection.text);
      }
      if (!pages.length) throw new Error('Could not read those images.');
      const textContent = texts.join('\n\n');
      const title =
        imageFiles[0].name.replace(/\.[^.]+$/, '') || `Sheet (${pages.length} pages)`;
      const { library, item } = addLibraryItem(currentUser.library, {
        title,
        type: 'image',
        textContent,
        mediaPages: pages,
        byteSize: pages.reduce((sum, page) => sum + Math.ceil((page.length * 3) / 4), 0)
      });
      currentUser.library = library;
      persistCurrentUser();
      const result = extractChords({ text: textContent });
      beginLibraryReview(item.id, item.title, result);
      afterSheetSaved(
        item,
        result.status === 'ok'
          ? `Saved “${item.title}” with ${pages.length} pages and ${result.candidates.length} chord candidates.`
          : `Saved “${item.title}” with ${pages.length} pages. ${
              result.warnings[0] || 'Edit chords manually.'
            }`
      );
      return;
    }

    const file = files[0];
    setLibraryStatus(`Reading ${file.name}…`);
    const type = libraryFileType(file);
    let textContent = null;
    let mediaDataUrl = null;
    let mediaPages = [];
    let detection = null;
    if (type === 'text') {
      textContent = await file.text();
      detection = { text: textContent, result: extractChords({ text: textContent }) };
    } else {
      mediaPages = await mediaPagesFromFile(file, {
        maxPages: LIBRARY_MAX_PAGES,
        maxBytes: LIBRARY_PAGES_CAP_BYTES
      });
      mediaDataUrl = mediaPages[0] || (await readFileAsDataUrl(file, LIBRARY_MEDIA_CAP_BYTES));
      detection = await detectChordsFromFile(file);
      textContent = detection.text;
    }
    const title = file.name.replace(/\.[^.]+$/, '') || file.name;
    const { library, item } = addLibraryItem(currentUser.library, {
      title,
      type,
      textContent,
      mediaDataUrl,
      mediaPages,
      byteSize: file.size
    });
    currentUser.library = library;
    persistCurrentUser();
    beginLibraryReview(item.id, item.title, detection.result);
    const pageNote = mediaPages.length > 1 ? ` (${mediaPages.length} pages)` : '';
    const warn =
      !mediaPages.length && !mediaDataUrl && type !== 'text'
        ? ' File was too large to embed; extract was still run.'
        : '';
    afterSheetSaved(
      item,
      detection.result.status === 'ok'
        ? `Saved “${item.title}”${pageNote} with ${detection.result.candidates.length} chord candidates.${warn}`
        : `Saved “${item.title}”${pageNote}. ${
            detection.result.warnings[0] || 'Edit chords manually.'
          }${warn}`
    );
  } catch (err) {
    setLibraryStatus(err?.message || 'Could not import file.');
  }
}

async function addPagesToSelectedSheet(event) {
  const item = selectedSheet();
  if (!currentUser || !item) return;
  const input = event?.target;
  const files = input?.files ? Array.from(input.files) : [];
  if (input) input.value = '';
  if (!files.length) return;

  const invalid = files.find((file) => {
    const type = libraryFileType(file);
    return type !== 'image' && type !== 'pdf';
  });
  if (invalid) {
    setLibraryStatus('Add page accepts image or PDF files.');
    return;
  }

  ensurePdfWorker();
  setLibraryStatus('Adding page(s)…');
  try {
    const existing = getSheetPages(item);
    const nextPages = existing.slice();
    for (const file of files) {
      if (nextPages.length >= LIBRARY_MAX_PAGES) break;
      const rendered = await mediaPagesFromFile(file, {
        maxPages: LIBRARY_MAX_PAGES - nextPages.length,
        maxBytes: LIBRARY_PAGES_CAP_BYTES
      });
      for (const page of rendered) {
        if (nextPages.length >= LIBRARY_MAX_PAGES) break;
        nextPages.push(page);
      }
    }
    if (nextPages.length === existing.length) {
      setLibraryStatus('No new pages could be added (limit or read error).');
      return;
    }
    const updated = updateLibraryItem(currentUser.library, item.id, {
      mediaPages: nextPages,
      mediaDataUrl: nextPages[0] || null,
      type: item.type === 'note' || item.type === 'text' ? 'image' : item.type,
      byteSize: nextPages.reduce((sum, page) => sum + Math.ceil((page.length * 3) / 4), 0)
    });
    currentUser.library = updated.library;
    persistCurrentUser();
    sheetsPreviewPageIndex = Math.max(0, nextPages.length - 1);
    setLibraryStatus(
      `Sheet now has ${nextPages.length} page${nextPages.length === 1 ? '' : 's'}.`
    );
    renderSheets();
  } catch (err) {
    setLibraryStatus(err?.message || 'Could not add page.');
  }
}

function createLibraryNote() {
  if (!currentUser) return;
  ensureProfileShape();
  const title = window.prompt('Note title', 'Practice notes');
  if (title == null) return;
  try {
    const { library, item } = addLibraryItem(currentUser.library, {
      title: title.trim() || 'Practice notes',
      type: 'note',
      textContent: '',
      notes: ''
    });
    currentUser.library = library;
    persistCurrentUser();
    afterSheetSaved(item, `Created note “${item.title}”.`);
  } catch (err) {
    setLibraryStatus(err?.message || 'Could not create note.');
  }
}

function beginLibraryReview(itemId, title, result) {
  selectedSheetId = itemId;
  const progression =
    result?.candidates?.map((c) => c.symbol || c.normalized).filter(Boolean) || [];
  const unique = uniqueChordOrder(progression);
  libraryReview = {
    itemId,
    title,
    symbols: unique.length ? unique : [''],
    progression: progression.slice()
  };
  renderLibraryReview();
}

function updateLibraryReviewChord(index, value) {
  if (!libraryReview) return;
  const previous = libraryReview.symbols[index];
  libraryReview.symbols[index] = value;
  const next = String(value || '').trim();
  const prev = String(previous || '').trim();
  if (!libraryReview.progression) libraryReview.progression = [];
  if (prev && next && prev !== next) {
    libraryReview.progression = libraryReview.progression.map((chord) =>
      chord === prev ? next : chord
    );
  } else if (!prev && next) {
    libraryReview.progression.push(next);
  }
}

function removeLibraryReviewChord(index) {
  if (!libraryReview) return;
  const removed = String(libraryReview.symbols[index] || '').trim();
  libraryReview.symbols.splice(index, 1);
  if (removed) {
    libraryReview.progression = (libraryReview.progression || []).filter(
      (chord) => chord !== removed
    );
  }
  if (!libraryReview.symbols.length) libraryReview.symbols.push('');
  renderLibraryReview();
}

function addLibraryReviewChord() {
  if (!libraryReview) return;
  libraryReview.symbols.push('');
  renderLibraryReview();
}

function cancelLibraryReview() {
  libraryReview = null;
  renderLibraryReview();
}

function acceptLibraryReview() {
  if (!currentUser || !libraryReview) return;
  ensureProfileShape();
  const symbols = sanitizeReviewSymbols(libraryReview.symbols);
  if (!symbols.length) {
    setLibraryStatus('Add at least one valid chord before accepting.');
    return;
  }
  const progression = sanitizeReviewSymbols(libraryReview.progression || symbols);
  const accepted = acceptChords(
    currentUser.library,
    currentUser.chordBank,
    libraryReview.itemId,
    symbols,
    { progression }
  );
  currentUser.library = accepted.library;
  currentUser.chordBank = accepted.chordBank;
  persistCurrentUser();
  selectedSheetId = libraryReview.itemId;
  libraryReview = null;
  setLibraryStatus(
    `Accepted ${symbols.length} chord${symbols.length === 1 ? '' : 's'} into your bank.`
  );
  renderSheets();
  const stat = document.getElementById('stat-chords');
  if (stat) stat.textContent = String((currentUser.chordBank || []).length);
}

function reextractSelectedSheet() {
  const item = selectedSheet();
  if (!item) return;
  const result = extractChords({ text: item.textContent || '' });
  const savedProgression = practiceChordsForItem(item);
  if (result.status === 'empty' && savedProgression.length) {
    beginLibraryReview(item.id, item.title, {
      status: 'ok',
      candidates: savedProgression.map((symbol) => ({ symbol, normalized: symbol })),
      warnings: []
    });
    setLibraryStatus('Loaded previously accepted chords for editing.');
  } else {
    beginLibraryReview(item.id, item.title, result);
    const uniqueCount = uniqueChordOrder(
      result.candidates?.map((c) => c.symbol || c.normalized).filter(Boolean) || []
    ).length;
    setLibraryStatus(
      result.status === 'ok'
        ? `Found ${uniqueCount} chord${uniqueCount === 1 ? '' : 's'} — edit if needed.`
        : result.warnings[0] || 'Edit chords manually.'
    );
  }
  renderSheetsDetail();
}

function practiceSelectedSheet() {
  const item = selectedSheet();
  const chords = practiceChordsForItem(item);
  if (!chords.length) {
    setLibraryStatus('Accept extracted chords before practicing.');
    return;
  }
  openPractice('chord', {
    chords: chords.slice(),
    bpm: 80,
    source: 'song',
    label: item.title || 'Sheet music drill',
    order: 'sequence'
  });
}

function acceptSelectedSheetToBank() {
  const item = selectedSheet();
  if (!currentUser || !item?.extractedChords?.length) return;
  ensureProfileShape();
  const accepted = acceptChords(
    currentUser.library,
    currentUser.chordBank,
    item.id,
    item.extractedChords
  );
  currentUser.library = accepted.library;
  currentUser.chordBank = accepted.chordBank;
  persistCurrentUser();
  setLibraryStatus(
    accepted.created.length
      ? `Added ${accepted.created.length} new chord${accepted.created.length === 1 ? '' : 's'} to your bank.`
      : 'Those chords are already in your bank.'
  );
  renderSheets();
  const stat = document.getElementById('stat-chords');
  if (stat) stat.textContent = String((currentUser.chordBank || []).length);
}

function saveSelectedSheetMeta() {
  const item = selectedSheet();
  if (!currentUser || !item) return;
  const title = document.getElementById('sheets-title-input')?.value?.trim() || item.title;
  const notes = document.getElementById('sheets-notes-input')?.value || '';
  const tagsRaw = document.getElementById('sheets-tags-input')?.value || '';
  const tags = tagsRaw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  const updated = updateLibraryItem(currentUser.library, item.id, { title, notes, tags });
  currentUser.library = updated.library;
  persistCurrentUser();
  renderSheets();
}

function toggleSelectedSheetFavorite() {
  const item = selectedSheet();
  if (!currentUser || !item) return;
  const updated = updateLibraryItem(currentUser.library, item.id, {
    favorite: !item.favorite
  });
  currentUser.library = updated.library;
  persistCurrentUser();
  renderSheets();
}

function duplicateSelectedSheet() {
  const item = selectedSheet();
  if (!currentUser || !item) return;
  const duplicated = duplicateLibraryItem(currentUser.library, item.id);
  if (!duplicated.item) return;
  currentUser.library = duplicated.library;
  persistCurrentUser();
  afterSheetSaved(duplicated.item, `Duplicated “${item.title}”.`);
}

function removeSelectedSheet() {
  const item = selectedSheet();
  if (!currentUser || !item) return;
  if (!window.confirm(`Delete “${item.title}” from your library?`)) return;
  const removedId = item.id;
  currentUser.library = deleteLibraryItem(currentUser.library, removedId);
  if (libraryReview?.itemId === removedId) libraryReview = null;
  selectedSheetId = null;
  void mediaStore.deleteItem(currentUser.id, removedId);
  persistCurrentUser();
  setLibraryStatus('Sheet deleted.');
  renderSheets();
}

function openSelectedSheetChart() {
  const item = selectedSheet();
  const editor = document.getElementById('sheets-chart-editor');
  const text = document.getElementById('sheets-chart-text');
  if (!item || !editor || !text) return;
  text.value = item.textContent || '';
  editor.classList.remove('hidden');
}

function closeSelectedSheetChart() {
  document.getElementById('sheets-chart-editor')?.classList.add('hidden');
}

function saveSelectedSheetChart() {
  const item = selectedSheet();
  if (!currentUser || !item) return;
  const text = document.getElementById('sheets-chart-text')?.value || '';
  const updated = updateLibraryItem(currentUser.library, item.id, {
    textContent: text,
    type: item.type === 'note' ? 'note' : item.type === 'text' ? 'text' : item.type
  });
  currentUser.library = updated.library;
  persistCurrentUser();
  const result = extractChords({ text });
  beginLibraryReview(item.id, item.title, result);
  closeSelectedSheetChart();
  setLibraryStatus(
    result.status === 'ok'
      ? `Chart saved — ${result.candidates.length} candidates ready to review.`
      : result.warnings[0] || 'Chart saved. Edit chords manually.'
  );
  renderSheets();
}

/**
 * Re-render profile-backed panels. Pass section names to limit work (PERF-003):
 * 'sidebar' | 'dashboard' | 'preferences' | 'roadmap' | 'library' | 'sheets' | 'assistant'
 * @param {string[] | string | null} [sections]
 */
function renderAll(sections = null) {
  if (!currentUser) return;
  ensureProfileShape();
  (currentUser.roadmaps || []).forEach((rm) => refreshRoadmapAvailability(rm));
  currentUser.roadmap = getActiveRoadmap(currentUser);
  const want =
    sections == null ? null : new Set(Array.isArray(sections) ? sections : [sections]);
  const run = (name, fn) => {
    if (!want || want.has(name)) fn();
  };
  run('sidebar', renderSidebar);
  run('dashboard', renderDashboard);
  run('preferences', renderPreferences);
  run('roadmap', renderRoadmap);
  run('library', renderLibrary);
  run('sheets', renderSheets);
  run('assistant', syncAssistantVisibility);
  refreshIcons(document.getElementById('app-shell') || document.body);
}

function switchView(viewId) {
  if (viewId !== 'lesson') stopLessonTimer();
  if (viewId !== 'practice') {
    stopPracticeRun();
    exitPracticeFullscreenIfNeeded();
  }
  if (viewId !== 'sheets') closeSheetFullscreen();

  document.querySelectorAll('.view-section').forEach((el) => el.classList.add('hidden'));
  const targetView = document.getElementById(viewId);
  if (targetView) targetView.classList.remove('hidden');

  const shell = document.getElementById('app-shell');
  const main = document.querySelector('#app-shell > main');
  const lessonFocus = viewId === 'lesson';
  const practiceFocus = viewId === 'practice';
  shell?.classList.toggle('lesson-focus-mode', lessonFocus);
  syncShellRailVisibility(lessonFocus);
  if (main) {
    main.classList.toggle('p-8', viewId !== 'dashboard' && !lessonFocus && !practiceFocus);
    main.classList.toggle('lesson-focus-main', lessonFocus);
    main.classList.toggle('practice-focus-main', practiceFocus);
  }

  document.querySelectorAll('#shell-rail .nav-link').forEach((el) => {
    el.classList.remove('text-app-accent', 'bg-app-field', 'is-active');
    el.classList.add('text-app-muted', 'hover:text-app-text', 'hover:bg-app-field');
  });

  const navId = viewId === 'lesson' ? 'roadmap' : viewId === 'dashboard' ? 'dashboard' : viewId;
  const activeNav = document.getElementById('nav-' + navId);
  if (activeNav) {
    activeNav.classList.remove('text-app-muted', 'hover:text-app-text', 'hover:bg-app-field');
    activeNav.classList.add('text-app-accent', 'bg-app-field', 'is-active');
  }

  if (viewId === 'practice') refreshPracticeSession({ preserveProgress: true });
  if (viewId === 'library') renderLibrary();
  if (viewId === 'sheets') renderSheets();
  if (viewId === 'dashboard') renderHubMap('overview');
  if (viewId === 'roadmap') renderRoadmap({ preserveSelection: selectedStationId });
  refreshIcons(targetView || shell || document.body);
}

document.getElementById('pref-cloud').addEventListener('change', () => {
  document
    .getElementById('cloud-tools')
    .classList.toggle('hidden', !document.getElementById('pref-cloud').checked);
});

document.getElementById('pref-assistant')?.addEventListener('change', () => {
  if (!currentUser) return;
  currentUser.preferences.assistantEnabled = document.getElementById('pref-assistant').checked;
  persistCurrentUser();
  syncAssistantVisibility();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && sheetsFullscreenOpen && !activeDialogId) {
    event.preventDefault();
    if (sheetsEditMode) cancelSheetEditMode();
    else closeSheetFullscreen();
    return;
  }
  if (event.key === 'Escape' && practiceFullscreen && !activeDialogId) {
    event.preventDefault();
    exitPracticeFullscreenIfNeeded();
    return;
  }
  if (
    sheetsFullscreenOpen &&
    !sheetsEditMode &&
    !activeDialogId &&
    (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
  ) {
    event.preventDefault();
    shiftSheetPreviewPage(event.key === 'ArrowLeft' ? -1 : 1);
    return;
  }
  if (!activeDialogId) return;
  const dialog = document.getElementById(activeDialogId);
  if (!dialog || dialog.classList.contains('hidden')) return;

  if (event.key === 'Escape') {
    if (activeDialogId === 'skill-check-modal') {
      event.preventDefault();
      return;
    }
    if (activeDialogId === 'roadmap-intake-modal') {
      event.preventDefault();
      closeRoadmapIntake();
      return;
    }
    if (activeDialogId === 'auth-gate') {
      event.preventDefault();
      return;
    }
    if (activeDialogId === 'sheet-camera-modal') {
      event.preventDefault();
      closeSheetCameraScan();
      return;
    }
  }

  if (event.key !== 'Tab') return;
  const focusables = getFocusable(dialog);
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

async function boot() {
  refreshIcons();
  updateLocalClock();
  if (clockTimerId) clearInterval(clockTimerId);
  clockTimerId = setInterval(updateLocalClock, 30000);
  initAssistantResize();
  try {
    const sessionId = store.getSession();
    const profile = sessionId ? store.getProfile(sessionId) : null;
    if (profile) {
      await enterApp(profile);
    } else {
      setAuthTab('signin');
      syncShellRailVisibility(false);
      openDialog('auth-gate', { initialFocus: '#auth-email' });
    }
  } catch (err) {
    if (err.code === 'STORAGE_CORRUPT') {
      alert('Local profile data looks corrupt. Clear site data for this page or continue as a new guest.');
    }
    setAuthTab('signin');
    syncShellRailVisibility(false);
    openDialog('auth-gate', { initialFocus: '#auth-email' });
  }
}

const domActions = {
  setAuthTab,
  handleAuthSubmit,
  continueAsGuest,
  signOut,
  advanceSkillCheck,
  rerunSkillCheck,
  savePreferences,
  generateRoadmap,
  closeRoadmapIntake,
  confirmRoadmapIntake,
  selectRoadmapLine,
  deleteRoadmapLine,
  openLesson,
  openNextLesson,
  resumePrimaryAction,
  closeSkillCheck,
  completeCurrentLesson,
  toggleLessonStep,
  lessonCompleteStep,
  lessonPrevStep,
  toggleLessonTimer,
  onLessonBpmChange,
  openPracticeFromLesson,
  onPracticeBpmChange,
  regenerateLearningPrompt,
  resetLearningPrompt,
  setPracticeMode,
  setPracticeOrder,
  nudgeTranspose,
  togglePracticeAnds,
  nudgePracticeBpm,
  refreshPracticeSession,
  openPractice,
  logCurrentPractice,
  togglePracticeRun,
  completePracticeSession,
  shiftPracticeChordPage,
  toggleShellRail,
  togglePracticeFullscreen,
  appendPracticeChord,
  removePracticeChordAt,
  clearPracticeSequence,
  setFinderRoot,
  setFinderQuality,
  setFinderVariation,
  setChordFinderView,
  toggleFinderNoteLabels,
  setFinderQualityFilter,
  practiceBankSelection,
  toggleBankSelection,
  clearBankSelection,
  addFinderChordToBank,
  toggleLibraryPaste,
  importLibraryPaste,
  importLibraryFile,
  openSheetCameraScan,
  closeSheetCameraScan,
  captureSheetCameraPage,
  retakeSheetCameraPage,
  keepSheetCameraPage,
  removeSheetCameraPage,
  saveSheetCameraScan,
  importFromSheetCameraRoll,
  createLibraryNote,
  createLibraryFolder,
  renameLibraryFolder,
  removeLibraryFolder,
  setLibraryFolderColor,
  toggleLibraryFolderColorPicker,
  toggleLibraryFolderExpanded,
  saveSelectedSheetFolder,
  onSheetsQueryChange,
  selectSheet,
  openSheetFullscreen,
  closeSheetFullscreen,
  shiftSheetPreviewPage,
  toggleSheetEditMode,
  cancelSheetEditMode,
  setSheetEditTool,
  setSheetEditColor,
  setSheetEditBrushSize,
  undoSheetEdit,
  clearSheetEditMarks,
  saveSheetEdit,
  addPagesToSelectedSheet,
  updateLibraryReviewChord,
  removeLibraryReviewChord,
  addLibraryReviewChord,
  cancelLibraryReview,
  acceptLibraryReview,
  reextractSelectedSheet,
  practiceSelectedSheet,
  acceptSelectedSheetToBank,
  saveSelectedSheetMeta,
  toggleSelectedSheetFavorite,
  duplicateSelectedSheet,
  removeSelectedSheet,
  openSelectedSheetChart,
  closeSelectedSheetChart,
  saveSelectedSheetChart,
  exportProfile,
  importProfile,
  switchView,
  activateSelectedStation,
  zoomHubMap,
  resetHubMapView,
  toggleAssistantPanel,
  sendAssistantMessage,
  clearAssistantChat
};

registerDomActions(domActions);
bindDomActions(document);

// Drag/drop still uses window.* until a dedicated pointer-delegation pass.
Object.assign(window, {
  ...domActions,
  onPracticePaletteDragStart,
  onPracticeSeqDragStart,
  onPracticeTrayDragEnd,
  onPracticeSeqDragOver,
  onPracticeSeqDrop,
  onPracticeSeqItemDragOver,
  onPracticeSeqItemDrop,
  onBankDragStart,
  onBankDragOver,
  onBankDrop,
  onBankDragEnd,
  onSheetDragStart,
  onSheetDragEnd,
  onFolderDragStart,
  onFolderDragEnd,
  onSheetFolderDragOver,
  onSheetFolderDragLeave,
  onSheetFolderDrop
});

Object.defineProperty(window, 'skillCheckChoice', {
  get() {
    return skillCheckChoice;
  },
  set(v) {
    skillCheckChoice = v;
  },
  configurable: true
});

boot();
