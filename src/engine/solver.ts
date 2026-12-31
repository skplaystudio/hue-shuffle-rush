import { SOLVER_NODE_LIMIT, TUBE_CAPACITY } from '../config';

export interface SolverMove {
  from: number;
  to: number;
}

export interface SolveResult {
  solvable: boolean;
  moves: SolverMove[];
  nodesVisited: number;
}

export function isTubeComplete(tube: number[]): boolean {
  if (tube.length !== TUBE_CAPACITY) return false;
  const c = tube[0];
  for (let i = 1; i < TUBE_CAPACITY; i++) {
    if (tube[i] !== c) return false;
  }
  return true;
}

export function isTubeMonochromatic(tube: number[]): boolean {
  if (tube.length === 0) return true;
  const c = tube[0];
  for (let i = 1; i < tube.length; i++) {
    if (tube[i] !== c) return false;
  }
  return true;
}

export function isBoardSolved(tubes: number[][]): boolean {
  for (let i = 0; i < tubes.length; i++) {
    const t = tubes[i];
    if (t.length !== 0 && !isTubeComplete(t)) return false;
  }
  return true;
}

export function canMoveItem(tubes: number[][], from: number, to: number): boolean {
  if (from === to) return false;
  const src = tubes[from];
  const dst = tubes[to];
  if (!src || !dst) return false;
  if (src.length === 0 || dst.length >= TUBE_CAPACITY) return false;
  if (dst.length === 0) return true;
  return src[src.length - 1] === dst[dst.length - 1];
}

export function countTopSameColor(tube: number[]): number {
  if (tube.length === 0) return 0;
  const top = tube[tube.length - 1];
  let count = 1;
  for (let i = tube.length - 2; i >= 0; i--) {
    if (tube[i] === top) count++;
    else break;
  }
  return count;
}

export function hasUsefulValidMove(tubes: number[][]): boolean {
  for (let i = 0; i < tubes.length; i++) {
    const src = tubes[i];
    if (src.length === 0 || isTubeComplete(src)) continue;
    const srcMono = isTubeMonochromatic(src);
    for (let j = 0; j < tubes.length; j++) {
      if (i === j) continue;
      const dst = tubes[j];
      if (dst.length >= TUBE_CAPACITY) continue;
      if (dst.length === 0) {
        if (!srcMono) return true;
      } else if (src[src.length - 1] === dst[dst.length - 1]) {
        return true;
      }
    }
  }
  return false;
}

function encodeState(tubes: number[][]): string {
  const parts: string[] = new Array(tubes.length);
  for (let i = 0; i < tubes.length; i++) {
    const t = tubes[i];
    if (t.length === 0) {
      parts[i] = '';
    } else {
      let s = '';
      for (let k = 0; k < t.length; k++) {
        s += t[k].toString(16);
      }
      parts[i] = s;
    }
  }
  parts.sort();
  return parts.join('|');
}

interface CandidateMove {
  from: number;
  to: number;
  count: number;
  score: number;
}

export function solvePuzzle(
  initialTubes: number[][],
  pourAllSame: boolean,
  nodeLimit: number = SOLVER_NODE_LIMIT
): SolveResult {
  const startState = initialTubes.map((t) => t.slice());
  if (isBoardSolved(startState)) {
    return { solvable: true, moves: [], nodesVisited: 0 };
  }

  const visited = new Set<string>();
  visited.add(encodeState(startState));

  let nodesVisited = 0;
  const path: SolverMove[] = [];

  function dfs(state: number[][]): boolean {
    if (isBoardSolved(state)) return true;
    if (nodesVisited >= nodeLimit) return false;
    nodesVisited++;

    // Find first empty tube index so we don't branch symmetrically on multiple empty tubes
    let firstEmptyIdx = -1;
    for (let i = 0; i < state.length; i++) {
      if (state[i].length === 0) {
        firstEmptyIdx = i;
        break;
      }
    }

    const candidates: CandidateMove[] = [];

    for (let i = 0; i < state.length; i++) {
      const src = state[i];
      if (src.length === 0 || isTubeComplete(src)) continue;

      const topColor = src[src.length - 1];
      const topRun = countTopSameColor(src);
      const srcMono = topRun === src.length;

      for (let j = 0; j < state.length; j++) {
        if (i === j) continue;
        const dst = state[j];
        if (dst.length >= TUBE_CAPACITY) continue;

        if (dst.length === 0) {
          if (j !== firstEmptyIdx) continue;
          if (srcMono) continue; // Pointless to move monochromatic stack to empty tube
          const moveCount = pourAllSame ? topRun : 1;
          candidates.push({
            from: i,
            to: j,
            count: moveCount,
            score: 10 + topRun,
          });
          continue;
        }

        if (dst[dst.length - 1] !== topColor) continue;

        const space = TUBE_CAPACITY - dst.length;
        const moveCount = pourAllSame ? Math.min(topRun, space) : 1;
        const dstMono = isTubeMonochromatic(dst);

        // Avoid splitting a mono stack partially onto a non-empty mixed tube unless it empties src
        if (srcMono && !dstMono && topRun > space) {
          continue;
        }

        let score = 30;
        if (dstMono) score += 25;
        if (dst.length + moveCount === TUBE_CAPACITY && dstMono) score += 50; // Completes a tube!
        if (srcMono && topRun <= space) score += 40; // Frees up an entire tube!
        if (!srcMono && topRun <= space) score += 15; // Exposes next color underneath

        candidates.push({
          from: i,
          to: j,
          count: moveCount,
          score,
        });
      }
    }

    if (candidates.length === 0) return false;

    // Sort descending by score
    candidates.sort((a, b) => b.score - a.score);

    for (let k = 0; k < candidates.length; k++) {
      const mv = candidates[k];
      const src = state[mv.from];
      const dst = state[mv.to];

      // Apply move in-place
      for (let m = 0; m < mv.count; m++) {
        dst.push(src.pop()!);
      }

      const key = encodeState(state);
      if (!visited.has(key)) {
        visited.add(key);
        path.push({ from: mv.from, to: mv.to });
        if (dfs(state)) return true;
        path.pop();
      }

      // Revert move in-place
      for (let m = 0; m < mv.count; m++) {
        src.push(dst.pop()!);
      }

      if (nodesVisited >= nodeLimit) return false;
    }

    return false;
  }

  const solvable = dfs(startState);
  return {
    solvable,
    moves: solvable ? path.slice() : [],
    nodesVisited,
  };
}
