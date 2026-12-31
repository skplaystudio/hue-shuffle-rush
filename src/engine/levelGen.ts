import { getDifficultyForLevel, getModeMeta, SOLVER_NODE_LIMIT, TUBE_CAPACITY } from '../config';
import type { GameModeId, GeneratedLevel } from '../types';
import { mulberry32 } from './prng';
import { isTubeComplete, solvePuzzle } from './solver';

const levelCache = new Map<string, GeneratedLevel>();

function generateRawBoard(colors: number, emptyTubes: number, rng: () => number): number[][] {
  const pool: number[] = [];
  for (let c = 0; c < colors; c++) {
    for (let k = 0; k < TUBE_CAPACITY; k++) {
      pool.push(c);
    }
  }

  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const tubes: number[][] = [];
  for (let t = 0; t < colors; t++) {
    tubes.push(pool.slice(t * TUBE_CAPACITY, (t + 1) * TUBE_CAPACITY));
  }
  for (let e = 0; e < emptyTubes; e++) {
    tubes.push([]);
  }
  return tubes;
}

function countAlreadySorted(tubes: number[][]): number {
  let count = 0;
  for (let i = 0; i < tubes.length; i++) {
    if (isTubeComplete(tubes[i])) count++;
  }
  return count;
}

export function generateLevel(mode: GameModeId, level: number): GeneratedLevel {
  const cacheKey = `${mode}:${level}`;
  const cached = levelCache.get(cacheKey);
  if (cached) {
    return {
      ...cached,
      tubes: cached.tubes.map((t) => t.slice()),
    };
  }

  const modeMeta = getModeMeta(mode);
  const diff = getDifficultyForLevel(level);
  const baseSeed = modeMeta.index * 100000 + level;
  const pourAllSame = mode === 'water';

  let chosenTubes: number[][] | null = null;
  let solutionMovesCount = diff.colors * 4;
  let initialHint: { from: number; to: number } | null = null;

  for (let attempt = 0; attempt < 80; attempt++) {
    const rng = mulberry32(baseSeed + attempt * 7919);
    const candidate = generateRawBoard(diff.colors, diff.emptyTubes, rng);

    // Reject boards that are too easy (more than 1 tube already sorted)
    if (countAlreadySorted(candidate) > 1) continue;

    // Also avoid having zero moves on start
    const result = solvePuzzle(candidate, pourAllSame, SOLVER_NODE_LIMIT);
    if (result.solvable && result.moves.length >= diff.colors * 2) {
      chosenTubes = candidate;
      solutionMovesCount = result.moves.length;
      initialHint = result.moves[0] ?? null;
      break;
    }
  }

  // Fallback deterministic constructive shuffle if all random attempts exceeded budget
  if (!chosenTubes) {
    const rng = mulberry32(baseSeed + 999983);
    const fallback = generateRawBoard(diff.colors, diff.emptyTubes, rng);
    chosenTubes = fallback;
    const res = solvePuzzle(fallback, pourAllSame, SOLVER_NODE_LIMIT);
    if (res.solvable) {
      solutionMovesCount = Math.max(diff.colors * 2, res.moves.length);
      initialHint = res.moves[0] ?? null;
    }
  }

  const generated: GeneratedLevel = {
    mode,
    level,
    colors: diff.colors,
    tubes: chosenTubes,
    parMoves: Math.max(diff.colors * 2, Math.round(solutionMovesCount * 1.3)),
    initialHint,
  };

  levelCache.set(cacheKey, {
    ...generated,
    tubes: generated.tubes.map((t) => t.slice()),
  });

  return generated;
}
