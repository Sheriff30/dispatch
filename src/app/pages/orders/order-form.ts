import { DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, max, maxLength, min, required } from '@angular/forms/signals';
import { TranslocoDirective } from '@jsverse/transloco';

import { DispatchApi } from '@/core/dispatch.api';
import type { Place } from '@/core/routes';
import { type Problem, submission } from '@/core/submission';
import { type Pin, TownMap } from '@/shared/town-map';
import { AppButton, AppDialog, AppField, AppFormError, AppInput, AppSpinner } from '@/ui';

/** A new order, with its door chosen on the map. Closes with true. */
@Component({
  selector: 'app-order-form',
  imports: [
    AppButton,
    AppDialog,
    AppField,
    AppFormError,
    AppInput,
    AppSpinner,
    FormField,
    FormRoot,
    TownMap,
    TranslocoDirective,
  ],
  template: `
    <app-dialog *transloco="let t" [title]="t('orders.add')">
      <form [formRoot]="form" class="flex flex-col gap-4">
        <app-form-error [kind]="problem()" class="empty:hidden" />
        <div class="flex flex-col gap-1.5">
          <p id="where" class="text-sm font-medium text-fg">{{ t('orders.where') }}</p>
          <app-town-map
            class="aspect-[10/7] w-full rounded-md"
            isPicking
            [label]="t('orders.where')"
            [pins]="pin()"
            (picked)="handlePlace($event)"
          />
        </div>
        <app-field [label]="t('orders.customer')" [control]="form.customer">
          <input appInput type="text" dir="auto" autocomplete="off" [formField]="form.customer" />
        </app-field>
        <app-field [label]="t('orders.address')" [control]="form.address">
          <input appInput type="text" dir="auto" autocomplete="off" [formField]="form.address" />
        </app-field>
        <div class="grid grid-cols-[6rem_1fr] gap-4">
          <app-field [label]="t('orders.parcels')" [control]="form.parcels">
            <input appInput type="number" inputmode="numeric" step="1" dir="ltr" [formField]="form.parcels" />
          </app-field>
          <app-field [label]="t('orders.note')" [control]="form.note">
            <input appInput type="text" dir="auto" autocomplete="off" [formField]="form.note" />
          </app-field>
        </div>
        <button appButton type="submit" size="lg" [isBusy]="form().submitting()">
          @if (form().submitting()) {
            <app-spinner />
          }
          {{ t('common.save') }}
        </button>
      </form>
    </app-dialog>
  `,
})
export class OrderForm {
  private readonly api = inject(DispatchApi);
  private readonly dialog = inject<DialogRef<boolean>>(DialogRef);

  private readonly place = signal<Place | null>(null);
  protected readonly pin = computed<Pin[]>(() => {
    const place = this.place();
    return place ? [{ ...place, id: 'here', label: '', look: 'fill-accent' }] : [];
  });
  private readonly details = signal({ customer: '', address: '', note: '', parcels: 1 });
  protected readonly problem = signal<string | undefined>(undefined);
  protected readonly form = form(
    this.details,
    (path) => {
      required(path.customer);
      maxLength(path.customer, 60);
      required(path.address);
      maxLength(path.address, 120);
      maxLength(path.note, 200);
      required(path.parcels);
      min(path.parcels, 1);
      max(path.parcels, 99);
    },
    { submission: submission(this.problem, () => this.handleSubmit()) },
  );

  protected handlePlace(place: Place | null): void {
    if (!place) return;
    this.place.set(place);
    this.problem.set(undefined);
  }

  private async handleSubmit(): Promise<Problem> {
    const place = this.place();
    if (!place) return { kind: 'noPlace' };
    const { customer, address, note, parcels } = this.details();
    try {
      await this.api.addOrder({
        ...place,
        customer: customer.trim(),
        address: address.trim(),
        note: note.trim(),
        parcels: Math.round(parcels ?? 1),
      });
      this.dialog.close(true);
      return;
    } catch {
      return { kind: 'connection' };
    }
  }
}
