import { BALANCE } from '../../config/balance.config';
import { segmentToCircle } from '../math/collision';
import { dist, pointToSegment } from '../math/vec2';
import type { HazardDefinition, LevelDefinition, Vec2 } from '../types';
import { evaluateHazardAtTime } from '../simulation/hazard-sim';

const CELL_SIZE = 10;
const COLS = Math.floor(BALANCE.playfield.logicalWidth / CELL_SIZE); // 40
const ROWS = Math.floor(BALANCE.playfield.logicalHeight / CELL_SIZE); // 70
const SAFE_CLEARANCE = 16;

export interface SolvabilityReport {
  readonly solvable: boolean;
  readonly shortestPathLength: number;
  readonly path: readonly Vec2[];
  readonly reason?: string;
}

function cellToWorld(col: number, row: number): Vec2 {
  return {
    x: col * CELL_SIZE + CELL_SIZE * 0.5,
    y: row * CELL_SIZE + CELL_SIZE * 0.5,
  };
}

function worldToCell(p: Vec2): { col: number; row: number } {
  return {
    col: Math.max(0, Math.min(COLS - 1, Math.floor(p.x / CELL_SIZE))),
    row: Math.max(0, Math.min(ROWS - 1, Math.floor(p.y / CELL_SIZE))),
  };
}

function cellIndex(col: number, row: number): number {
  return row * COLS + col;
}

function isStepSafe(
  a: Vec2,
  b: Vec2,
  hazards: readonly HazardDefinition[],
  unlockedGroups: ReadonlySet<string>,
  patrolSampleTimeSec: number,
  includePatrol: boolean,
): boolean {
  const m = BALANCE.playfield.wallMargin;
  if (
    b.x < m ||
    b.x > BALANCE.playfield.logicalWidth - m ||
    b.y < m ||
    b.y > BALANCE.playfield.logicalHeight - m
  ) {
    return false;
  }

  for (const h of hazards) {
    if (h.type === 'WALL_PILLAR') {
      const r = (h.radius ?? BALANCE.entities.defaultPillarRadius) + SAFE_CLEARANCE;
      if (segmentToCircle(a, b, h.a, r).hit) return false;
      continue;
    }

    if (h.type === 'STATIC_LASER') {
      if (h.linkGroupId && unlockedGroups.has(h.linkGroupId)) continue;
      if (!h.b) continue;
      const hitDist = (h.thickness ?? BALANCE.entities.defaultLaserThickness) * 0.5 + SAFE_CLEARANCE;
      if (
        pointToSegment(b, h.a, h.b).distance < hitDist ||
        pointToSegment(a, h.a, h.b).distance < hitDist
      ) {
        return false;
      }
      continue;
    }

    if (includePatrol && h.type === 'PATROL_LASER') {
      if (h.linkGroupId && unlockedGroups.has(h.linkGroupId)) continue;
      const active = evaluateHazardAtTime(h, patrolSampleTimeSec, unlockedGroups);
      if (!active.b) continue;
      const hitDist = active.thickness * 0.5 + 12;
      if (pointToSegment(b, active.a, active.b).distance < hitDist) {
        return false;
      }
    }
  }

  return true;
}

interface AStarResult {
  readonly found: boolean;
  readonly length: number;
  readonly path: readonly Vec2[];
}

function runAStar(
  start: Vec2,
  goal: Vec2,
  goalRadius: number,
  hazards: readonly HazardDefinition[],
  unlockedGroups: ReadonlySet<string>,
  patrolSampleTimeSec: number,
  includePatrol: boolean,
): AStarResult {
  const startCell = worldToCell(start);
  const startIdx = cellIndex(startCell.col, startCell.row);
  const totalCells = COLS * ROWS;

  const gScore = new Float64Array(totalCells).fill(Number.POSITIVE_INFINITY);
  const fScore = new Float64Array(totalCells).fill(Number.POSITIVE_INFINITY);
  const cameFrom = new Int32Array(totalCells).fill(-1);
  const closed = new Uint8Array(totalCells);
  const openSet: number[] = [startIdx];

  gScore[startIdx] = 0;
  fScore[startIdx] = dist(start, goal);

  const portalEdges = new Map<number, Vec2[]>();
  for (const h of hazards) {
    if (h.type !== 'ONE_WAY_PORTAL' || !h.b) continue;
    const entryCell = worldToCell(h.a);
    const radiusCells = Math.ceil((h.radius ?? 22) / CELL_SIZE);
    for (let dr = -radiusCells; dr <= radiusCells; dr++) {
      for (let dc = -radiusCells; dc <= radiusCells; dc++) {
        const nc = entryCell.col + dc;
        const nr = entryCell.row + dr;
        if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
        if (dist(cellToWorld(nc, nr), h.a) <= (h.radius ?? 22) + 4) {
          const idx = cellIndex(nc, nr);
          const list = portalEdges.get(idx) ?? [];
          list.push(h.b);
          portalEdges.set(idx, list);
        }
      }
    }
  }

  const dirs: readonly [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  while (openSet.length > 0) {
    let bestPos = 0;
    let bestF = fScore[openSet[0] ?? 0] ?? Number.POSITIVE_INFINITY;
    for (let i = 1; i < openSet.length; i++) {
      const idx = openSet[i] ?? 0;
      const f = fScore[idx] ?? Number.POSITIVE_INFINITY;
      if (f < bestF) {
        bestF = f;
        bestPos = i;
      }
    }

    const currentIdx = openSet.splice(bestPos, 1)[0];
    if (currentIdx === undefined) break;
    if (closed[currentIdx] === 1) continue;
    closed[currentIdx] = 1;

    const cRow = Math.floor(currentIdx / COLS);
    const cCol = currentIdx % COLS;
    const currentPos = currentIdx === startIdx ? start : cellToWorld(cCol, cRow);

    if (dist(currentPos, goal) <= goalRadius) {
      const path: Vec2[] = [goal];
      let trace = currentIdx;
      while (trace !== -1 && trace !== startIdx) {
        const tr = Math.floor(trace / COLS);
        const tc = trace % COLS;
        path.push(cellToWorld(tc, tr));
        trace = cameFrom[trace] ?? -1;
      }
      path.push(start);
      path.reverse();
      return {
        found: true,
        length: (gScore[currentIdx] ?? 0) + dist(currentPos, goal),
        path,
      };
    }

    // Standard 8-direction neighbors
    for (const [dc, dr] of dirs) {
      const nc = cCol + dc;
      const nr = cRow + dr;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
      const nIdx = cellIndex(nc, nr);
      if (closed[nIdx] === 1) continue;

      const nextPos = cellToWorld(nc, nr);
      if (!isStepSafe(currentPos, nextPos, hazards, unlockedGroups, patrolSampleTimeSec, includePatrol)) {
        continue;
      }

      const tentativeG = (gScore[currentIdx] ?? Number.POSITIVE_INFINITY) + dist(currentPos, nextPos);
      if (tentativeG < (gScore[nIdx] ?? Number.POSITIVE_INFINITY)) {
        cameFrom[nIdx] = currentIdx;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + dist(nextPos, goal);
        if (!openSet.includes(nIdx)) {
          openSet.push(nIdx);
        }
      }
    }

    // Zero-cost portal warp edges
    const warps = portalEdges.get(currentIdx);
    if (warps) {
      for (const dest of warps) {
        const destCell = worldToCell(dest);
        const dIdx = cellIndex(destCell.col, destCell.row);
        if (closed[dIdx] === 1) continue;
        const tentativeG = gScore[currentIdx] ?? Number.POSITIVE_INFINITY;
        if (tentativeG < (gScore[dIdx] ?? Number.POSITIVE_INFINITY)) {
          cameFrom[dIdx] = currentIdx;
          gScore[dIdx] = tentativeG;
          fScore[dIdx] = tentativeG + dist(cellToWorld(destCell.col, destCell.row), goal);
          if (!openSet.includes(dIdx)) {
            openSet.push(dIdx);
          }
        }
      }
    }
  }

  return { found: false, length: Number.POSITIVE_INFINITY, path: [] };
}

export function validateLevelSolvability(level: LevelDefinition): SolvabilityReport {
  // 1. Validate blink laser fairness & endpoints
  for (const h of level.hazards) {
    if (h.type === 'BLINK_LASER' && (h.inactiveMs ?? 900) < 750) {
      return {
        solvable: false,
        shortestPathLength: 0,
        path: [],
        reason: `BLINK_LASER ${h.id} has unfair inactiveMs < 750`,
      };
    }
  }

  // 2. Validate spawn & exit are clear of static hazards
  const unlockedNone = new Set<string>();
  if (!isStepSafe(level.spawn, level.spawn, level.hazards, unlockedNone, 0, false)) {
    return {
      solvable: false,
      shortestPathLength: 0,
      path: [],
      reason: 'Spawn is blocked by a static hazard',
    };
  }
  if (!isStepSafe(level.exit, level.exit, level.hazards, unlockedNone, 0, false)) {
    return {
      solvable: false,
      shortestPathLength: 0,
      path: [],
      reason: 'Exit is blocked by a static hazard',
    };
  }

  // 3. Validate diamonds are not buried inside pillars or static lasers
  for (const d of level.diamonds) {
    for (const h of level.hazards) {
      if (h.type === 'WALL_PILLAR') {
        const r = (h.radius ?? BALANCE.entities.defaultPillarRadius) + 8;
        if (dist(d.pos, h.a) < r) {
          return {
            solvable: false,
            shortestPathLength: 0,
            path: [],
            reason: `Diamond ${d.id} overlaps pillar ${h.id}`,
          };
        }
      } else if (h.type === 'STATIC_LASER' && h.b) {
        const minD = (h.thickness ?? BALANCE.entities.defaultLaserThickness) * 0.5 + 8;
        if (pointToSegment(d.pos, h.a, h.b).distance < minD) {
          return {
            solvable: false,
            shortestPathLength: 0,
            path: [],
            reason: `Diamond ${d.id} overlaps static laser ${h.id}`,
          };
        }
      }
    }
  }

  // 4. Two-stage validation if LOCK_SWITCH is present
  const switches = level.hazards.filter((h) => h.type === 'LOCK_SWITCH' && h.linkGroupId);
  if (switches.length > 0) {
    const firstSwitch = switches[0];
    if (!firstSwitch || !firstSwitch.linkGroupId) {
      return { solvable: false, shortestPathLength: 0, path: [], reason: 'Invalid lock switch' };
    }
    const stage1 = runAStar(
      level.spawn,
      firstSwitch.a,
      (firstSwitch.radius ?? 20) + 4,
      level.hazards,
      unlockedNone,
      0,
      false,
    );
    if (!stage1.found) {
      return {
        solvable: false,
        shortestPathLength: 0,
        path: [],
        reason: 'LOCK_SWITCH unreachable from spawn',
      };
    }

    const unlockedAll = new Set<string>(
      switches.map((s) => s.linkGroupId).filter((g): g is string => g !== undefined),
    );
    const stage2 = runAStar(
      firstSwitch.a,
      level.exit,
      Math.max(14, level.exitRadius - 4),
      level.hazards,
      unlockedAll,
      0,
      false,
    );
    if (!stage2.found) {
      return {
        solvable: false,
        shortestPathLength: 0,
        path: [],
        reason: 'Exit unreachable after unlocking LOCK_SWITCH',
      };
    }

    return {
      solvable: true,
      shortestPathLength: stage1.length + stage2.length,
      path: [...stage1.path, ...stage2.path.slice(1)],
    };
  }

  // 5. Standard & Patrol phase checks
  const hasPatrol = level.hazards.some((h) => h.type === 'PATROL_LASER');
  if (!hasPatrol) {
    const res = runAStar(
      level.spawn,
      level.exit,
      Math.max(14, level.exitRadius - 4),
      level.hazards,
      unlockedNone,
      0,
      false,
    );
    return {
      solvable: res.found,
      shortestPathLength: res.length,
      path: res.path,
      reason: res.found ? undefined : 'No clearance corridor from spawn to exit',
    };
  }

  // Test across multiple patrol time phases so at least one clear timing window exists
  const sampleTimes = [0, 0.4, 0.8, 1.2];
  for (const t of sampleTimes) {
    const res = runAStar(
      level.spawn,
      level.exit,
      Math.max(14, level.exitRadius - 4),
      level.hazards,
      unlockedNone,
      t,
      true,
    );
    if (res.found) {
      return {
        solvable: true,
        shortestPathLength: res.length,
        path: res.path,
      };
    }
  }

  return {
    solvable: false,
    shortestPathLength: 0,
    path: [],
    reason: 'Patrol lasers seal all phase windows',
  };
}
