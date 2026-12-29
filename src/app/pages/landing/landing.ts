import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoDirective } from '@jsverse/transloco';

import { injectClock } from '@/core/live';
import { bestOrder, DEPOT, lengthOf, type Place, whereabouts } from '@/core/routes';
import { Logo } from '@/shared/logo';
import { MadeBy } from '@/shared/made-by';
import { Preferences } from '@/shared/preferences';
import { RoadSign } from '@/shared/road-sign';
import { type Pin, TownMap } from '@/shared/town-map';
import { AppButton } from '@/ui';

const DOORS: Place[] = [
  { x: 750, y: 150 },
  { x: 200, y: 500 },
  { x: 850, y: 500 },
  { x: 250, y: 150 },
  { x: 600, y: 600 },
  { x: 400, y: 200 },
];
/** The clock of this page runs faster than a van does. */
const HURRY = 14;

@Component({
  selector: 'app-landing',
  imports: [AppButton, Logo, MadeBy, Preferences, RoadSign, RouterLink, TownMap, TranslocoDirective],
  templateUrl: './landing.html',
  host: { class: 'flex min-h-dvh flex-col overflow-x-clip' },
})
export class Landing {
  protected readonly parts = ['plan', 'drive', 'track'] as const;
  private readonly now = injectClock();
  private readonly start = Date.now();

  /** The doors as they were pressed, or the short way round. */
  protected readonly isBest = signal(false);
  private readonly doors = signal<Place[]>(DOORS);
  private readonly order = computed(() => (this.isBest() ? bestOrder(DEPOT, this.doors()) : this.doors()));
  protected readonly blocks = computed(() => Math.round(lengthOf([DEPOT, ...this.order()]) / 50));
  protected readonly pins = computed<Pin[]>(() =>
    this.order().map(({ x, y }, index) => ({
      x,
      y,
      id: `${x} ${y}`,
      label: '',
      text: String(index + 1),
      look: this.isBest() ? 'fill-accent' : 'fill-chart-3',
    })),
  );
  protected readonly routes = computed(() => [
    { id: 'run', places: [DEPOT, ...this.order()], look: this.isBest() ? 'stroke-accent' : 'stroke-chart-3' },
  ]);
  protected readonly vans = computed(() => {
    const places = [DEPOT, ...this.order()];
    // Six seconds from door to door, and round again.
    const seconds = (this.now() - this.start) / 1000;
    const leg = Math.floor(seconds / 6) % (places.length - 1);
    const since = new Date(this.now() - (seconds % 6) * 1000 * HURRY).toISOString();
    return [
      {
        id: 'van',
        look: this.isBest() ? 'fill-accent' : 'fill-chart-3',
        ...whereabouts(places[leg] ?? DEPOT, places[leg + 1], since, this.now()),
      },
    ];
  });

  /** A door of the visitor's own, or one less. */
  protected handleDoor(place: Place | null): void {
    if (!place) return;
    this.doors.update((doors) => {
      const others = doors.filter(({ x, y }) => x !== place.x || y !== place.y);
      return others.length < doors.length && others.length > 1 ? others : [...others, place];
    });
  }
}
