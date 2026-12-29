/** Each driver's colour: on the map, and beside their name. */
const COLOURS = [
  { fill: 'fill-accent', stroke: 'stroke-accent', dot: 'bg-accent' },
  { fill: 'fill-chart-2', stroke: 'stroke-chart-2', dot: 'bg-chart-2' },
  { fill: 'fill-chart-3', stroke: 'stroke-chart-3', dot: 'bg-chart-3' },
  { fill: 'fill-chart-4', stroke: 'stroke-chart-4', dot: 'bg-chart-4' },
  { fill: 'fill-chart-5', stroke: 'stroke-chart-5', dot: 'bg-chart-5' },
] as const;

export const colourOf = (colour: number) => COLOURS[colour - 1] ?? COLOURS[0];
