import { Component, inject, resource } from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideLink, LucidePencil, LucidePlus, LucideTrash2, LucideTruck } from '@lucide/angular';

import { injectChange } from '@/core/change';
import { DispatchApi, type Driver } from '@/core/dispatch.api';
import { ToastService } from '@/core/toast.service';
import { colourOf } from '@/shared/colours';
import { LoadFailed } from '@/shared/load-failed';
import { PageHeader } from '@/shared/page-header';
import { AppButton, AppEmpty, AppSkeleton, DialogService } from '@/ui';

import { DriverForm, type DriverOf } from './driver-form';

@Component({
  selector: 'app-drivers',
  imports: [
    AppButton,
    AppEmpty,
    AppSkeleton,
    LoadFailed,
    LucideLink,
    LucidePencil,
    LucidePlus,
    LucideTrash2,
    LucideTruck,
    PageHeader,
    TranslocoDirective,
  ],
  templateUrl: './drivers.html',
})
export class Drivers {
  private readonly api = inject(DispatchApi);
  private readonly dialogs = inject(DialogService);
  private readonly toasts = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly change = injectChange();
  protected readonly colourOf = colourOf;

  protected readonly drivers = resource({ loader: () => this.api.drivers() });

  protected handleForm(driver?: Driver): void {
    const colour = ((this.drivers.hasValue() ? this.drivers.value().length : 0) % 5) + 1;
    this.dialogs
      .open<boolean, DriverOf>(DriverForm, { driver, colour })
      .closed.subscribe((isSaved) => isSaved && this.drivers.reload());
  }

  /** The page they work from. */
  protected async handleLink({ token }: Driver): Promise<void> {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/drive/${token}`);
      this.toasts.show(this.transloco.translate('drivers.copied'));
    } catch {
      this.toasts.show(this.transloco.translate('orders.notCopied'), 'danger');
    }
  }

  protected handleRemove({ id, name }: Driver): void {
    this.dialogs.confirm({
      title: this.transloco.translate('drivers.removeAsk', { name }),
      text: this.transloco.translate('drivers.removeText'),
      action: this.transloco.translate('common.delete'),
      onConfirm: async () => {
        if (await this.change.run(() => this.api.removeDriver(id)))
          this.drivers.update((drivers) => drivers?.filter((driver) => driver.id !== id));
      },
    });
  }
}
