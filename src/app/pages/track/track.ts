import { Component, computed, inject, input, linkedSignal, resource } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';

import { DispatchApi, type Tracked } from '@/core/dispatch.api';
import { FormatsService } from '@/core/formats.service';
import { injectClock, keepFresh } from '@/core/live';
import { distance, minutesFor, type Place, whereabouts } from '@/core/routes';
import { LoadFailed } from '@/shared/load-failed';
import { Logo } from '@/shared/logo';
import { Preferences } from '@/shared/preferences';
import { RoadSign } from '@/shared/road-sign';
import { type Pin, TownMap } from '@/shared/town-map';
import { AppEmpty, AppSpinner } from '@/ui';

const FRESH_SECONDS = 6;

/** What a customer sees: how many stops away it is. */
@Component({
  selector: 'app-track',
  imports: [AppEmpty, AppSpinner, LoadFailed, Logo, Preferences, RoadSign, TownMap, TranslocoDirective],
  templateUrl: './track.html',
  host: { class: 'flex min-h-dvh flex-col' },
})
export class Track {
  private readonly api = inject(DispatchApi);
  private readonly now = injectClock();
  protected readonly formats = inject(FormatsService);

  /** From the address. */
  readonly code = input.required<string>();

  protected readonly found = resource({
    params: () => this.code(),
    loader: async ({ params }) => ({ order: await this.api.track(params) }),
  });
  /** Stays while it is read again. */
  protected readonly order = linkedSignal<{ order: Tracked | null } | undefined, Tracked | null | undefined>({
    source: () => (this.found.hasValue() ? this.found.value() : undefined),
    computation: (next, previous) => (next ? next.order : previous?.value),
  });

  private readonly van = computed<Place | null>(() => {
    const order = this.order();
    return order?.status === 'on_way'
      ? whereabouts(order.from, order.before[0] ?? order, order.leftAt, this.now())
      : null;
  });
  protected readonly vans = computed(() => {
    const van = this.van();
    return van ? [{ id: 'van', look: 'fill-accent', ...van }] : [];
  });
  protected readonly minutes = computed(() => {
    const [order, van] = [this.order(), this.van()];
    return order && van ? Math.max(1, Math.round(minutesFor([van, ...order.before, order]))) : 0;
  });
  protected readonly isHere = computed(() => {
    const [order, van] = [this.order(), this.van()];
    return !!order && !!van && !order.before.length && distance(van, order) < 60;
  });
  /** Their own door only. */
  protected readonly pins = computed<Pin[]>(() => {
    const order = this.order();
    return order ? [{ id: 'door', x: order.x, y: order.y, label: String(order.number), look: 'fill-accent' }] : [];
  });
  protected readonly inView = computed(() => {
    const order = this.order();
    return order?.status === 'on_way' ? [order.from, ...order.before, order] : undefined;
  });

  constructor() {
    keepFresh(this.found, FRESH_SECONDS);
  }
}
