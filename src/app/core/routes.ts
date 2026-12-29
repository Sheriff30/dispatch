/** A corner of the town. */
export type Place = { x: number; y: number };

export const TOWN = { width: 1000, height: 700, block: 50 } as const;
export const DEPOT: Place = { x: 500, y: 350 };
/** What a van needs for one block, and for one door. */
const BLOCK_MINUTES = 0.6;
const DOOR_MINUTES = 3;

/** Along the streets: there are no short cuts through buildings. */
export const distance = (a: Place, b: Place) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export const lengthOf = (places: readonly Place[]) =>
  places.reduce((sum, place, index) => sum + distance(places[index - 1] ?? place, place), 0);

export const minutesFor = (places: readonly Place[]) =>
  (lengthOf(places) / TOWN.block) * BLOCK_MINUTES + Math.max(0, places.length - 2) * DOOR_MINUTES;

/** The nearest corner to a point on the map. */
export const cornerAt = ({ x, y }: Place): Place => {
  const snap = (value: number, most: number) =>
    Math.min(most - TOWN.block, Math.max(TOWN.block, Math.round(value / TOWN.block) * TOWN.block));
  return { x: snap(x, TOWN.width), y: snap(y, TOWN.height) };
};

/**
 * A short way round: always the nearest one next, and then, as long as it helps, any stretch of it the other way about.
 * Not always the shortest there is, but close, and there at once.
 */
export const bestOrder = <T extends Place>(start: Place, stops: readonly T[]): T[] => {
  const left = [...stops];
  const order: T[] = [];
  let here = start;
  while (left.length) {
    const next = left.reduce((best, stop) => (distance(here, stop) < distance(here, best) ? stop : best));
    order.push(...left.splice(left.indexOf(next), 1));
    here = next;
  }
  const measure = (each: readonly T[]) => lengthOf([start, ...each]);
  let best = order;
  let isBetter = true;
  while (isBetter) {
    isBetter = false;
    for (let from = 0; from < best.length - 1; from++) {
      for (let to = from + 1; to < best.length; to++) {
        const turned = [...best.slice(0, from), ...best.slice(from, to + 1).reverse(), ...best.slice(to + 1)];
        if (measure(turned) < measure(best)) {
          best = turned;
          isBetter = true;
        }
      }
    }
  }
  return best;
};

/** Across first, then up or down. */
export const pathThrough = ([first, ...rest]: readonly Place[]) =>
  first ? `M${first.x} ${first.y}${rest.map(({ x, y }) => ` H${x} V${y}`).join('')}` : '';

/** Where a van is by now: on its way to the next stop, and never quite there before the driver says so. */
export const whereabouts = (from: Place, to: Place | undefined, leftAt: string | null, now = Date.now()): Place => {
  if (!to || !leftAt) return from;
  const full = distance(from, to);
  const gone = Math.min(full * 0.92, ((now - Date.parse(leftAt)) / 60_000 / BLOCK_MINUTES) * TOWN.block);
  const across = Math.abs(to.x - from.x);
  if (gone <= across) return { x: from.x + Math.sign(to.x - from.x) * gone, y: from.y };
  return { x: to.x, y: from.y + Math.sign(to.y - from.y) * (gone - across) };
};
