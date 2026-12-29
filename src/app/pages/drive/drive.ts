import { Component, computed, inject, input, linkedSignal, resource } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { LucideCheck, LucideX } from '@lucide/angular';

import { injectChange } from '@/core/change';
import { DispatchApi, type Run, type Stop } from '@/core/dispatch.api';
import { injectClock, keepFresh } from '@/core/live';
import { whereabouts } from '@/core/routes';
import { LoadFailed } from '@/shared/load-failed';
import { Logo } from '@/shared/logo';
import { Preferences } from '@/shared/preferences';
import { RoadSign } from '@/shared/road-sign';
import { type Pin, TownMap } from '@/shared/town-map';
import { AppButton, AppEmpty, AppSpinner } from '@/ui';

const FRESH_SECONDS = 10;

/** What a driver works from: the next door, and what came of it. */
@Component({
  selector: 'app-drive',
  imports: [
    AppButton,
    AppEmpty,
    AppSpinner,
    LoadFailed,
    Logo,
    LucideCheck,
    LucideX,
    Preferences,
    RoadSign,
    TownMap,
    TranslocoDirective,
  ],
  templateUrl: './drive.html',
  host: { class: 'mx-auto flex min-h-dvh w-full max-w-lg flex-col' },
})
export class Drive {
  private readonly api = inject(DispatchApi);
  private readonly now = injectClock();
  protected readonly change = injectChange();

  /** From the address. */
  readonly token = input.required<string>();

  protected readonly found = resource({
    params: () => this.token(),
    loader: async ({ params }) => ({ run: await this.api.run(params) }),
  });
  /** Stays while it is read again. */
  protected readonly run = linkedSignal<{ run: Run | null } | undefined, Run | null | undefined>({
    source: () => (this.found.hasValue() ? this.found.value() : undefined),
    computation: (next, previous) => (next ? next.run : previous?.value),
  });
  private readonly left = computed(() => (this.run()?.stops ?? []).filter(({ status }) => status === 'on_way'));
  protected readonly next = computed(() => this.left()[0]);
  protected readonly after = computed(() => this.left().slice(1));
  protected readonly done = computed(() =>
    (this.run()?.stops ?? []).filter(({ status }) => status === 'delivered' || status === 'missed'),
  );
  protected readonly waiting = computed(
    () => (this.run()?.stops ?? []).filter(({ status }) => status === 'waiting').length,
  );

  protected readonly pins = computed<Pin[]>(() =>
    this.left().map((stop, index) => ({
      ...stop,
      label: stop.customer,
      text: String(index + 1),
      look: index ? 'fill-fg-muted' : 'fill-accent',
    })),
  );
  protected readonly route = computed(() => {
    const run = this.run();
    return run && this.next() ? [{ id: 'run', places: [run.from, ...this.left()], look: 'stroke-accent' }] : [];
  });
  protected readonly van = computed(() => {
    const run = this.run();
    return run && this.next()
      ? [{ id: 'me', look: 'fill-accent', ...whereabouts(run.from, this.next(), run.leftAt, this.now()) }]
      : [];
  });
  protected readonly inView = computed(() => {
    const [run, next] = [this.run(), this.next()];
    return run && next ? [run.from, next] : undefined;
  });

  constructor() {
    keepFresh(this.found, FRESH_SECONDS);
  }

  protected async handleDone({ id }: Stop, isDelivered: boolean): Promise<void> {
    await this.change.run(() => this.api.finish(this.token(), id, isDelivered));
    this.found.reload();
  }
}
