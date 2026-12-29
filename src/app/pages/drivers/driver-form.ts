import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, maxLength, required } from '@angular/forms/signals';
import { TranslocoDirective } from '@jsverse/transloco';

import { DispatchApi, type Driver, type DriverDetails } from '@/core/dispatch.api';
import { type Problem, submission } from '@/core/submission';
import { colourOf } from '@/shared/colours';
import { AppButton, AppDialog, AppField, AppFormError, AppInput, AppSpinner } from '@/ui';

/** A driver to change, or the colour a new one starts with. */
export type DriverOf = { driver?: Driver; colour: number };

/** Closes with true. */
@Component({
  selector: 'app-driver-form',
  imports: [
    AppButton,
    AppDialog,
    AppField,
    AppFormError,
    AppInput,
    AppSpinner,
    FormField,
    FormRoot,
    TranslocoDirective,
  ],
  template: `
    <app-dialog *transloco="let t" [title]="t(data.driver ? 'drivers.change' : 'drivers.add')">
      <form [formRoot]="form" class="flex flex-col gap-4">
        <app-form-error [kind]="problem()" class="empty:hidden" />
        <app-field [label]="t('drivers.name')" [control]="form.name">
          <input appInput type="text" dir="auto" autocomplete="off" [formField]="form.name" />
        </app-field>
        <app-field [label]="t('drivers.plate')" [control]="form.plate">
          <input appInput type="text" dir="auto" autocomplete="off" class="font-mono" [formField]="form.plate" />
        </app-field>
        <div class="flex gap-2" role="radiogroup" [attr.aria-label]="t('drivers.colour')">
          @for (each of [1, 2, 3, 4, 5]; track each) {
            <button
              type="button"
              role="radio"
              class="size-9 cursor-pointer rounded-full border-4 border-surface-raised focus-ring aria-checked:outline-2 aria-checked:outline-fg"
              [class]="colourOf(each).dot"
              [attr.aria-checked]="colour() === each"
              [attr.aria-label]="t('drivers.colourOf', { number: each })"
              (click)="colour.set(each)"
            ></button>
          }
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
export class DriverForm {
  private readonly api = inject(DispatchApi);
  private readonly dialog = inject<DialogRef<boolean>>(DialogRef);
  protected readonly data = inject<DriverOf>(DIALOG_DATA);
  protected readonly colourOf = colourOf;

  protected readonly colour = signal(this.data.driver?.colour ?? this.data.colour);
  private readonly details = signal({ name: this.data.driver?.name ?? '', plate: this.data.driver?.plate ?? '' });
  protected readonly problem = signal<string | undefined>(undefined);
  protected readonly form = form(
    this.details,
    (path) => {
      required(path.name);
      maxLength(path.name, 40);
      maxLength(path.plate, 16);
    },
    { submission: submission(this.problem, () => this.handleSubmit()) },
  );

  private async handleSubmit(): Promise<Problem> {
    const { name, plate } = this.details();
    const details: DriverDetails = { name: name.trim(), plate: plate.trim(), colour: this.colour() };
    try {
      await this.api.saveDriver(this.data.driver?.id ?? null, details);
      this.dialog.close(true);
      return;
    } catch {
      return { kind: 'connection' };
    }
  }
}
