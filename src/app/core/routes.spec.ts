import { bestOrder, cornerAt, lengthOf, minutesFor, pathThrough, type Place, whereabouts } from './routes';

const START = { x: 500, y: 350 };

describe('a run', () => {
  it('goes the short way round, and forgets nobody', () => {
    const stops = [
      { x: 800, y: 350 },
      { x: 550, y: 350 },
      { x: 700, y: 350 },
      { x: 600, y: 350 },
    ];
    expect(bestOrder(START, stops).map(({ x }) => x)).toEqual([550, 600, 700, 800]);
    expect(bestOrder(START, [])).toEqual([]);
  });

  it('is close to the shortest there is', () => {
    const everyOrder = (stops: Place[]): Place[][] =>
      stops.length
        ? stops.flatMap((stop, index) => everyOrder(stops.toSpliced(index, 1)).map((rest) => [stop, ...rest]))
        : [[]];
    for (let seed = 1; seed <= 20; seed++) {
      const stops = Array.from({ length: 6 }, (_, index) => ({
        x: 50 + ((seed * 7 + index * index * 13) % 19) * 50,
        y: 50 + ((seed * 11 + index * 17) % 13) * 50,
      }));
      const shortest = Math.min(...everyOrder(stops).map((order) => lengthOf([START, ...order])));
      const found = bestOrder(START, stops);
      expect(new Set(found)).toEqual(new Set(stops));
      expect(lengthOf([START, ...found])).toBeLessThanOrEqual(shortest * 1.25);
    }
  });

  it('follows the streets', () => {
    expect(pathThrough([START, { x: 600, y: 400 }])).toBe('M500 350 H600 V400');
    expect(minutesFor([START, { x: 600, y: 350 }, { x: 600, y: 450 }])).toBeCloseTo(4 * 0.6 + 3);
    expect(cornerAt({ x: 1200, y: 338 })).toEqual({ x: 950, y: 350 });
  });
});

describe('a van', () => {
  const now = Date.parse('2026-05-01T10:00:00Z');
  const to = { x: 600, y: 450 };
  it('moves with the clock, and waits at the door', () => {
    expect(whereabouts(START, to, '2026-05-01T09:59:24Z', now)).toEqual({ x: 550, y: 350 });
    expect(whereabouts(START, to, '2026-05-01T09:58:12Z', now)).toEqual({ x: 600, y: 400 });
    expect(whereabouts(START, to, '2026-05-01T06:00:00Z', now).y).toBeLessThan(450);
    expect(whereabouts(START, to, null, now)).toEqual(START);
  });
});
