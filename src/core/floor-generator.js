import { hashSeed, Random } from './random.js';

const DIRECTIONS = Object.freeze([
  ['east', 1, 0],
  ['west', -1, 0],
  ['south', 0, 1],
  ['north', 0, -1],
]);
const BRANCH_TYPES = Object.freeze(['treasure', 'shop', 'elite', 'healing', 'secret']);
const PATH_LENGTH = 12;
const FALLBACK_PATH = Object.freeze([
  { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 },
  { x: 4, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 1 }, { x: 5, y: 2 },
  { x: 4, y: 2 }, { x: 3, y: 2 }, { x: 2, y: 2 }, { x: 1, y: 2 },
]);

const roomKey = (x, y) => `${x},${y}`;

function countOccupiedNeighbors(x, y, occupied) {
  return DIRECTIONS.reduce(
    (count, [, deltaX, deltaY]) => count + Number(occupied.has(roomKey(x + deltaX, y + deltaY))),
    0,
  );
}

function buildCriticalPath(random) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const path = [{ x: 0, y: 0 }];
    const occupied = new Set(['0,0']);
    let x = 0;
    let y = 0;

    while (path.length < PATH_LENGTH) {
      const candidates = random.shuffle([...DIRECTIONS]).filter(([, deltaX, deltaY]) => {
        const nextX = x + deltaX;
        const nextY = y + deltaY;
        const key = roomKey(nextX, nextY);
        return !occupied.has(key)
          && Math.abs(nextX) < 6
          && Math.abs(nextY) < 6
          && countOccupiedNeighbors(nextX, nextY, occupied) === 1;
      });

      if (candidates.length === 0) break;
      const [, deltaX, deltaY] = candidates[0];
      x += deltaX;
      y += deltaY;
      occupied.add(roomKey(x, y));
      path.push({ x, y });
    }

    if (path.length === PATH_LENGTH) return path;
  }

  return FALLBACK_PATH.map((point) => ({ ...point }));
}

function findBranchLocations(path, random) {
  const pathCells = new Set(path.map(({ x, y }) => roomKey(x, y)));
  const candidatesByKey = new Map();
  for (const base of path.slice(1, -2)) {
    for (const [, deltaX, deltaY] of DIRECTIONS) {
      const x = base.x + deltaX;
      const y = base.y + deltaY;
      const key = roomKey(x, y);
      if (pathCells.has(key) || Math.abs(x) >= 7 || Math.abs(y) >= 7) continue;
      if (countOccupiedNeighbors(x, y, pathCells) !== 1) continue;
      candidatesByKey.set(key, { x, y });
    }
  }
  const candidates = random.shuffle([...candidatesByKey.values()]);

  function select(index, chosen) {
    if (chosen.length === BRANCH_TYPES.length) return chosen;
    if (candidates.length - index < BRANCH_TYPES.length - chosen.length) return null;
    for (let candidateIndex = index; candidateIndex < candidates.length; candidateIndex += 1) {
      const candidate = candidates[candidateIndex];
      const touchesChosen = chosen.some((point) => Math.abs(point.x - candidate.x) + Math.abs(point.y - candidate.y) === 1);
      if (touchesChosen) continue;
      const result = select(candidateIndex + 1, [...chosen, candidate]);
      if (result) return result;
    }
    return null;
  }

  return select(0, []);
}

/** Generates a deterministic floor containing exactly seventeen rooms. */
export function generateFloor(floor, seed) {
  const random = new Random(hashSeed(seed, floor));
  let path = buildCriticalPath(random);
  let branchLocations = findBranchLocations(path, random);
  if (!branchLocations) {
    path = FALLBACK_PATH.map((point) => ({ ...point }));
    branchLocations = findBranchLocations(path, random);
  }
  if (!branchLocations) throw new Error('Unable to place all required special rooms.');
  const rooms = path.map((point, index) => ({
    id: roomKey(point.x, point.y),
    ...point,
    type: index === 0 ? 'start' : index === path.length - 1 ? 'boss' : 'combat',
    cleared: index === 0,
    visited: false,
    path: index,
    doors: {},
  }));

  BRANCH_TYPES.forEach((type, index) => {
    const point = branchLocations[index];
    rooms.push({
      id: roomKey(point.x, point.y),
      ...point,
      type,
      cleared: false,
      visited: false,
      path: Number.POSITIVE_INFINITY,
      doors: {},
    });
  });

  const roomMap = new Map(rooms.map((room) => [room.id, room]));
  for (const room of rooms) {
    for (const [direction, deltaX, deltaY] of DIRECTIONS) {
      const neighborId = roomKey(room.x + deltaX, room.y + deltaY);
      if (roomMap.has(neighborId)) room.doors[direction] = neighborId;
    }
  }

  if (rooms.length !== 17) throw new Error(`Floor invariant failed: expected 17 rooms, got ${rooms.length}.`);
  return rooms;
}

/** Reconstructs floors produced by the original monolithic v1 runtime. */
export function generateLegacyFloor(floor, seed) {
  const random = new Random(hashSeed(seed, floor));
  const path = buildCriticalPath(random);
  const occupied = new Set(path.map(({ x, y }) => roomKey(x, y)));
  const rooms = path.map((point, index) => ({
    id: roomKey(point.x, point.y),
    ...point,
    type: index === 0 ? 'start' : index === path.length - 1 ? 'boss' : 'combat',
    cleared: index === 0,
    visited: false,
    path: index,
    doors: {},
  }));

  const legacyDirections = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const type of BRANCH_TYPES) {
    let placed = false;
    for (let attempt = 0; attempt < 80 && !placed; attempt += 1) {
      const base = random.pick(path.slice(1, -2));
      const [deltaX, deltaY] = random.pick(legacyDirections);
      const x = base.x + deltaX;
      const y = base.y + deltaY;
      const key = roomKey(x, y);
      if (!occupied.has(key)
        && Math.abs(x) < 7
        && Math.abs(y) < 7
        && countOccupiedNeighbors(x, y, occupied) === 1) {
        occupied.add(key);
        rooms.push({ id: key, x, y, type, cleared: false, visited: false, path: Number.POSITIVE_INFINITY, doors: {} });
        placed = true;
      }
    }
  }

  const roomMap = new Map(rooms.map((room) => [room.id, room]));
  for (const room of rooms) {
    for (const [direction, deltaX, deltaY] of DIRECTIONS) {
      const neighborId = roomKey(room.x + deltaX, room.y + deltaY);
      if (roomMap.has(neighborId)) room.doors[direction] = neighborId;
    }
  }
  return rooms;
}
