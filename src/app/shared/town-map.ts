import { booleanAttribute, Component, computed, input, output } from '@angular/core';

import { cornerAt, DEPOT, pathThrough, type Place, TOWN } from '@/core/routes';

export type Pin = Place & {
  id: string;
  label: string;
  /** Written on it: its place in the run. */
  text?: string;
  look: string;
  isDone?: boolean;
};
export type Route = { id: string; places: Place[]; look: string; isPlanned?: boolean };
export type Van = Place & { id: string; look: string };

const range = (last: number) => Array.from({ length: last / TOWN.block - 1 }, (_, index) => (index + 1) * TOWN.block);

/** The town, its streets on a grid, with whatever is going on in them. */
@Component({
  selector: 'app-town-map',
  template: `
    <svg
      [attr.viewBox]="viewBox()"
      preserveAspectRatio="xMidYMid slice"
      class="size-full"
      [class.cursor-crosshair]="isPicking()"
      role="group"
      [attr.aria-label]="label()"
      (click)="handleClick($event)"
      (keydown.escape)="picked.emit(null)"
    >
      <rect x="-500" y="-500" width="2000" height="1700" class="fill-surface-sunken" />
      <path
        d="M-20 560 C 180 520 230 380 420 400 S 640 330 760 330 S 930 200 1020 210"
        fill="none"
        stroke-width="46"
        class="stroke-info/35"
      />
      <rect x="107" y="57" width="136" height="86" rx="8" class="fill-success/20" />
      <rect x="757" y="357" width="86" height="136" rx="8" class="fill-success/20" />
      <rect x="457" y="557" width="136" height="86" rx="8" class="fill-success/20" />
      <circle cx="625" cy="275" r="16" class="fill-success/20" />
      @for (x of columns; track x) {
        <line
          [attr.x1]="x"
          [attr.x2]="x"
          y1="20"
          y2="680"
          [attr.stroke-width]="x % 250 === 0 ? 15 : 7"
          class="stroke-surface"
          stroke-linecap="round"
        />
      }
      @for (y of rows; track y) {
        <line
          [attr.y1]="y"
          [attr.y2]="y"
          x1="20"
          x2="980"
          [attr.stroke-width]="y % 350 === 0 ? 15 : 7"
          class="stroke-surface"
          stroke-linecap="round"
        />
      }
      @for (route of routes(); track route.id) {
        <path
          [attr.d]="draw(route.places)"
          fill="none"
          stroke-width="6"
          stroke-linejoin="round"
          stroke-linecap="round"
          [attr.stroke-dasharray]="route.isPlanned ? '2 11' : null"
          [attr.class]="route.look"
        />
      }
      <g [attr.transform]="at(depot)">
        <rect x="-13" y="-13" width="26" height="26" rx="4" class="fill-fg" />
        <path d="M-7 7V-2L0-7l7 5v9z" class="fill-fg-inverse" />
      </g>
      @for (pin of pins(); track pin.id) {
        <g
          [attr.transform]="at(pin)"
          [attr.role]="isPressable() ? 'button' : pin.label ? 'img' : null"
          [attr.tabindex]="isPressable() ? 0 : null"
          [attr.aria-label]="pin.label || null"
          class="group outline-none"
          [class.cursor-pointer]="isPressable()"
          (click)="handlePin($event, pin.id)"
          (keydown.enter)="handlePin($event, pin.id)"
        >
          @if (pin.label) {
            <title>{{ pin.label }}</title>
          }
          @if (pin.isDone) {
            <circle r="7" [attr.class]="pin.look + ' stroke-surface opacity-60'" stroke-width="2.5" />
          } @else {
            <circle r="24" class="fill-transparent" />
            <path
              d="M0 0C-5-9-16-14-16-26a16 16 0 0 1 32 0C16-14 5-9 0 0z"
              [attr.class]="pin.look + ' stroke-surface group-focus-visible:stroke-fg'"
              stroke-width="2.5"
            />
            @if (pin.text) {
              <text y="-20" text-anchor="middle" class="fill-surface-raised text-[17px] font-bold">{{ pin.text }}</text>
            } @else {
              <circle cy="-26" r="5" class="fill-surface-raised" />
            }
          }
        </g>
      }
      @for (van of vans(); track van.id) {
        <g class="van" [style.transform]="'translate(' + van.x + 'px, ' + van.y + 'px)'">
          <circle r="17" class="fill-surface-raised stroke-fg" stroke-width="3" />
          <path d="M-10-6h12v10h-12zM3-3h4l4 4v3H3z" [attr.class]="van.look" />
          <circle cx="-5" cy="5" r="2.6" class="fill-fg" />
          <circle cx="6" cy="5" r="2.6" class="fill-fg" />
        </g>
      }
    </svg>
  `,
  host: { class: 'block overflow-hidden', dir: 'ltr' },
})
export class TownMap {
  readonly label = input.required<string>();
  readonly pins = input<readonly Pin[]>([]);
  readonly routes = input<readonly Route[]>([]);
  readonly vans = input<readonly Van[]>([]);
  readonly isPressable = input(false, { transform: booleanAttribute });
  /** A press on the map chooses a corner. */
  readonly isPicking = input(false, { transform: booleanAttribute });
  /** What has to be in view; the whole town when left out. */
  readonly focus = input<readonly Place[]>();

  readonly pressed = output<string>();
  readonly picked = output<Place | null>();

  protected readonly columns = range(TOWN.width);
  protected readonly rows = range(TOWN.height);
  protected readonly depot = DEPOT;
  protected readonly draw = pathThrough;

  protected readonly viewBox = computed(() => {
    const places = this.focus();
    if (!places?.length) return `0 0 ${TOWN.width} ${TOWN.height}`;
    const [xs, ys] = [places.map(({ x }) => x), places.map(({ y }) => y)];
    const margin = 90;
    const [left, top] = [Math.min(...xs) - margin, Math.min(...ys) - margin];
    return `${left} ${top} ${Math.max(...xs) - left + margin} ${Math.max(...ys) - top + margin}`;
  });

  protected at({ x, y }: Place): string {
    return `translate(${x} ${y})`;
  }

  protected handlePin(event: Event, id: string): void {
    if (!this.isPressable()) return;
    event.stopPropagation();
    this.pressed.emit(id);
  }

  protected handleClick(event: MouseEvent): void {
    if (!this.isPicking()) return;
    const map = event.currentTarget as SVGSVGElement;
    const toMap = map.getScreenCTM()?.inverse();
    if (toMap) this.picked.emit(cornerAt(new DOMPoint(event.clientX, event.clientY).matrixTransform(toMap)));
  }
}
