import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideRoute, LucideSend, LucideX } from '@lucide/angular';

import { injectChange } from '@/core/change';
import { DispatchApi, type Driver, type Order } from '@/core/dispatch.api';
import { FormatsService } from '@/core/formats.service';
import { injectClock, keepFresh } from '@/core/live';
import { bestOrder, DEPOT, lengthOf, minutesFor, type Place, whereabouts } from '@/core/routes';
import { colourOf } from '@/shared/colours';
import { LoadFailed } from '@/shared/load-failed';
import { type Pin, type Route, TownMap, type Van } from '@/shared/town-map';
import { AppButton, AppSkeleton } from '@/ui';

const FRESH_SECONDS = 8;
const DONE_FOR_MS = 12 * 3_600_000;

type Run = { driver: Driver; stops: Order[]; done: Order[]; minutes: number; from: Place };

/** The map, with who carries what. Choose a driver, then press the pins they should stop at. */
@Component({
  selector: 'app-board',
  imports: [AppButton, AppSkeleton, LoadFailed, LucideRoute, LucideSend, LucideX, TownMap, TranslocoDirective],
  templateUrl: './board.html',
})
export class Board {
  private readonly api = inject(DispatchApi);
  private readonly transloco = inject(TranslocoService);
  private readonly now = injectClock();
  protected readonly formats = inject(FormatsService);
  protected readonly change = injectChange();
  protected readonly colourOf = colourOf;

  protected readonly found = resource({
    loader: async () => {
      const [drivers, orders] = await Promise.all([this.api.drivers(), this.api.orders()]);
      return { drivers, orders };
    },
  });
  /** Stays while it is read again. */
  protected readonly shown = linkedSignal<
    { drivers: Driver[]; orders: Order[] } | undefined,
    { drivers: Driver[]; orders: Order[] } | undefined
  >({
    source: () => (this.found.hasValue() ? this.found.value() : undefined),
    computation: (next, previous) => next ?? previous?.value,
  });
  private readonly orders = computed(() => this.shown()?.orders ?? []);
  protected readonly free = computed(() =>
    this.orders()
      .filter(({ driverId, status }) => !driverId && status === 'waiting')
      .reverse(),
  );

  protected readonly runs = computed<Run[]>(() =>
    (this.shown()?.drivers ?? []).map((driver) => {
      const theirs = this.orders().filter(({ driverId }) => driverId === driver.id);
      const stops = theirs
        .filter(({ status }) => status === 'waiting' || status === 'on_way')
        .sort((a, b) => a.position - b.position);
      const done = theirs.filter(({ doneAt }) => doneAt && Date.now() - Date.parse(doneAt) < DONE_FOR_MS);
      return { driver, stops, done, from: driver.from, minutes: Math.round(minutesFor([driver.from, ...stops])) };
    }),
  );

  private readonly chosenId = signal<string | null>(null);
  protected readonly chosen = computed(() => this.runs().find(({ driver }) => driver.id === this.chosenId()) ?? null);

  protected readonly pins = computed<Pin[]>(() => [
    ...this.free().map((order) => ({ ...this.pinOf(order), look: 'fill-fg' })),
    ...this.runs().flatMap(({ driver, stops, done }) => {
      const look = `${colourOf(driver.colour).fill}${this.isFaded(driver) ? ' opacity-35' : ''}`;
      return [
        ...done.map((order) => ({
          ...this.pinOf(order),
          look: order.status === 'missed' ? 'fill-danger' : look,
          isDone: true,
        })),
        ...stops.map((order, index) => ({ ...this.pinOf(order), look, text: String(index + 1) })),
      ];
    }),
  ]);
  protected readonly routes = computed<Route[]>(() =>
    this.runs().map(({ driver, stops, from }) => ({
      id: driver.id,
      places: stops.length ? [from, ...stops] : [],
      look: `${colourOf(driver.colour).stroke}${this.isFaded(driver) ? ' opacity-25' : ''}`,
      isPlanned: !driver.leftAt,
    })),
  );
  protected readonly vans = computed<Van[]>(() =>
    this.runs()
      .filter(({ driver }) => driver.leftAt)
      .map(({ driver, stops, from }) => ({
        id: driver.id,
        look: colourOf(driver.colour).fill,
        ...whereabouts(from, stops[0], driver.leftAt, this.now()),
      })),
  );

  constructor() {
    keepFresh(this.found, FRESH_SECONDS);
  }

  protected handleChoose({ id }: Driver): void {
    this.chosenId.set(this.chosenId() === id ? null : id);
  }

  /** Gives the order to the chosen driver, or takes it back. */
  protected async handlePin(id: string): Promise<void> {
    const order = this.orders().find((each) => each.id === id);
    if (!order || order.doneAt) return;
    const run = this.chosen();
    // With nobody chosen, a stop shows whose it is.
    if (!run) {
      this.chosenId.set(order.driverId);
      return;
    }
    const isTheirs = order.driverId === run.driver.id;
    // On somebody else's van already.
    if (!isTheirs && order.status === 'on_way') return;
    const stops = isTheirs ? run.stops.filter((stop) => stop.id !== id) : [...run.stops, order];
    await this.save(run, stops);
  }

  protected async handleBest(run: Run): Promise<void> {
    await this.save(run, bestOrder(run.from, run.stops));
  }

  /** How many blocks a better order would save. */
  protected saving({ from, stops }: Run): number {
    return Math.round((lengthOf([from, ...stops]) - lengthOf([from, ...bestOrder(from, stops)])) / 50);
  }

  protected async handleSend({ driver }: Run): Promise<void> {
    if (await this.change.run(() => this.api.sendOff(driver.id))) this.found.reload();
  }

  private async save({ driver }: Run, stops: Order[]): Promise<void> {
    const ids = stops.map(({ id }) => id);
    const place = (order: Order): Order => {
      const index = ids.indexOf(order.id);
      if (index >= 0)
        return { ...order, driverId: driver.id, position: index + 1, status: driver.leftAt ? 'on_way' : 'waiting' };
      return order.driverId === driver.id && !order.doneAt
        ? { ...order, driverId: null, position: 0, status: 'waiting' }
        : order;
    };
    // There at once; the database has the last word.
    this.found.update((found) => found && { ...found, orders: found.orders.map(place) });
    await this.change.run(() => this.api.plan(driver.id, ids));
    this.found.reload();
  }

  private isFaded({ id }: Driver): boolean {
    return !!this.chosenId() && this.chosenId() !== id;
  }

  private pinOf({ id, x, y, number, customer }: Order) {
    return { id, x, y, label: this.transloco.translate<string>('board.pin', { number, customer }) };
  }

  protected readonly depot = DEPOT;
}
