import { GENRE_LABELS, findNextLesson, findLessonInPhase } from './roadmap.js';

/** Cozy route inks — one per roadmap line */
export const ROUTE_PALETTE = [
  '#355E57', // sea-glass
  '#8B5E3C', // walnut clay
  '#4A6840', // moss
  '#A65D4E', // ember clay
  '#6A5B7A', // dusk plum
  '#4F6F8B' // soft slate
];

const HUB = { x: 560, y: 480 };
const VIEW = { w: 1200, h: 1000 };
const VIEW_PAD = 90;

/**
 * @param {string[]} genres
 * @returns {{ id: string, label: string, color: string }[]}
 */
export function genreRoutes(genres = []) {
  return genres.map((id, i) => ({
    id,
    label: GENRE_LABELS[id] || id,
    color: ROUTE_PALETTE[i % ROUTE_PALETTE.length]
  }));
}

/**
 * Hub map: Central Station + one railroad per roadmap.
 * Each phase is a station along that line.
 *
 * @param {{
 *   roadmaps?: object[],
 *   activeRoadmapId?: string | null,
 *   genres?: string[],
 *   canGenerate?: boolean
 * }} input
 */
export function buildCorridorMap({
  roadmaps = [],
  activeRoadmapId = null,
  genres = [],
  canGenerate = true
} = {}) {
  const list = Array.isArray(roadmaps) ? roadmaps.filter(Boolean) : [];
  const legend = [];
  const routes = [];
  const stations = [];

  stations.push({
    id: 'central',
    kind: 'hub',
    x: HUB.x,
    y: HUB.y,
    label: 'Central Station',
    sub: list.length
      ? `${list.length} line${list.length === 1 ? '' : 's'} · click a station to practice`
      : 'Your practice hub — start a new line',
    status: 'available',
    color: '#2A221C',
    phaseId: null,
    lessonId: null,
    roadmapId: null,
    action: canGenerate ? 'generate' : 'preferences',
    isHub: true
  });

  if (!list.length) {
    const preview = genreRoutes(genres);
    preview.forEach((g, i) => {
      const angle = (-Math.PI / 2) + (i - (preview.length - 1) / 2) * 0.55;
      const end = polar(HUB, 280, angle);
      legend.push({ id: g.id, label: g.label, color: g.color, status: 'preview' });
      routes.push({
        id: `preview-${g.id}`,
        label: g.label,
        color: g.color,
        d: `M ${HUB.x} ${HUB.y} L ${end.x} ${end.y}`,
        dashed: true,
        status: 'preview',
        roadmapId: null
      });
    });
    if (!preview.length) {
      const end = polar(HUB, 260, -Math.PI / 2);
      routes.push({
        id: 'preview-empty',
        label: 'New line',
        color: ROUTE_PALETTE[0],
        d: `M ${HUB.x} ${HUB.y} L ${end.x} ${end.y}`,
        dashed: true,
        status: 'preview',
        roadmapId: null
      });
    }
    return {
      viewBox: fitViewBox(stations, routes),
      hub: HUB,
      routes,
      stations,
      legend,
      next: null,
      empty: true,
      courseTitle: 'Central Station'
    };
  }

  let globalNext = null;
  const active = list.find((r) => r.id === activeRoadmapId) || list[0];
  if (active) {
    const nextFound = findNextLesson(active);
    if (nextFound) {
      globalNext = {
        roadmapId: active.id,
        phaseId: nextFound.phase.id,
        lessonId: nextFound.lesson.id
      };
    }
  }

  list.forEach((roadmap, ri) => {
    const color = ROUTE_PALETTE[ri % ROUTE_PALETTE.length];
    const isActive = roadmap.id === (active?.id || null);
    legend.push({
      id: roadmap.id,
      label: roadmap.title,
      color,
      status: isActive ? 'active' : roadmap.phases?.every((p) => p.status === 'completed')
        ? 'completed'
        : 'available'
    });

    const angle = angleForIndex(ri, list.length);
    const phases = roadmap.phases || [];
    const count = Math.max(phases.length, 1);
    const reach = 120 + count * 110;
    const points = [];

    phases.forEach((phase, pi) => {
      const t = (pi + 1) / (count + 0.15);
      const dist = 110 + t * (reach - 40);
      const wobble = ((pi % 2) * 2 - 1) * 12;
      const pt = polar(HUB, dist, angle + wobble * 0.002);
      // slight perpendicular offset for visual interest
      const perp = angle + Math.PI / 2;
      pt.x += Math.cos(perp) * wobble * 0.35;
      pt.y += Math.sin(perp) * wobble * 0.35;
      points.push(pt);

      const lesson = findLessonInPhase(phase);
      const isNext =
        globalNext &&
        globalNext.roadmapId === roadmap.id &&
        globalNext.phaseId === phase.id;
      const locked = phase.status === 'locked';
      stations.push({
        id: `${roadmap.id}:${phase.id}`,
        kind: 'phase',
        x: pt.x,
        y: pt.y,
        label: shortPhaseLabel(phase.title),
        sub: `${roadmap.title} · ${statusLabel(phase.status)}`,
        status: phase.status,
        isNext: !!isNext,
        color,
        phaseId: phase.id,
        lessonId: lesson?.id || null,
        roadmapId: roadmap.id,
        action: locked ? 'locked' : lesson ? 'open' : 'locked'
      });
    });

    let d = `M ${HUB.x} ${HUB.y}`;
    points.forEach((pt) => {
      d += ` L ${pt.x} ${pt.y}`;
    });

    routes.push({
      id: roadmap.id,
      label: roadmap.title,
      color,
      d,
      dashed: false,
      status: isActive ? 'active' : 'idle',
      roadmapId: roadmap.id
    });
  });

  return {
    viewBox: fitViewBox(stations, routes),
    hub: HUB,
    routes,
    stations,
    legend,
    next: globalNext,
    empty: false,
    courseTitle: active?.title || 'Central Station'
  };
}

/**
 * Expand viewBox so fanned rails and labels are not clipped.
 * @param {{ x: number, y: number }[]} stations
 * @param {{ d?: string }[]} routes
 */
function fitViewBox(stations = [], routes = []) {
  let minX = HUB.x;
  let maxX = HUB.x;
  let minY = HUB.y;
  let maxY = HUB.y;
  stations.forEach((s) => {
    minX = Math.min(minX, s.x);
    maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y);
    maxY = Math.max(maxY, s.y);
  });
  routes.forEach((route) => {
    const nums = String(route.d || '').match(/-?\d+(\.\d+)?/g);
    if (!nums) return;
    for (let i = 0; i + 1 < nums.length; i += 2) {
      const x = Number(nums[i]);
      const y = Number(nums[i + 1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  });
  const x = Math.min(0, minX - VIEW_PAD);
  const y = Math.min(0, minY - VIEW_PAD - 28);
  const w = Math.max(VIEW.w, maxX + VIEW_PAD - x);
  const h = Math.max(VIEW.h, maxY + VIEW_PAD - y);
  return `${x} ${y} ${w} ${h}`;
}

function angleForIndex(i, n) {
  if (n <= 1) return -Math.PI / 2;
  // Fan upward and outward from central station
  const spread = Math.min(Math.PI * 1.35, 0.55 * (n - 1) + 0.9);
  const start = -Math.PI / 2 - spread / 2;
  return start + (spread * i) / (n - 1);
}

function polar(origin, dist, angle) {
  return {
    x: origin.x + Math.cos(angle) * dist,
    y: origin.y + Math.sin(angle) * dist
  };
}

function shortPhaseLabel(title = '') {
  return title.replace(/^Phase\s*\d+:\s*/i, '').trim() || title;
}

function statusLabel(status) {
  if (status === 'completed') return 'Complete';
  if (status === 'available') return 'Open';
  if (status === 'in-progress') return 'In progress';
  return 'Locked';
}
