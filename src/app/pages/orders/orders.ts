import { Component, computed, inject, input, resource } from '@angular/core';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideLink, LucidePackageOpen, LucidePlus, LucideRotateCcw, LucideTrash2 } from '@lucide/angular';

import { injectChange } from '@/core/change';
import { DispatchApi, type Order, type Status, STATUSES } from '@/core/dispatch.api';
import { FormatsService } from '@/core/formats.service';
import { injectListState } from '@/core/list-state';
import { ToastService } from '@/core/toast.service';
import { LoadFailed } from '@/shared/load-failed';
import { PageHeader } from '@/shared/page-header';
import { SearchBox } from '@/shared/search-box';
import { AppButton, AppEmpty, AppSkeleton, AppTable, DialogService } from '@/ui';

import { OrderForm } from './order-form';

const LOOKS: Record<Status, string> = {
  waiting: 'bg-hover text-fg',
  on_way: 'bg-accent text-accent-fg',
  delivered: 'bg-success-subtle text-success',
  missed: 'bg-danger-subtle text-danger',
};

@Component({
  selector: 'app-orders',
  imports: [
    AppButton,
    AppEmpty,
    AppSkeleton,
    AppTable,
    LoadFailed,
    LucideLink,
    LucidePackageOpen,
    LucidePlus,
    LucideRotateCcw,
    LucideTrash2,
    PageHeader,
    SearchBox,
    TranslocoDirective,
  ],
  templateUrl: './orders.html',
})
export class Orders {
  private readonly api = inject(DispatchApi);
  private readonly dialogs = inject(DialogService);
  private readonly toasts = inject(ToastService);
  private readonly transloco = inject(TranslocoService);
  private readonly change = injectChange();
  protected readonly formats = inject(FormatsService);
  protected readonly list = injectListState();
  protected readonly statuses = ['', ...STATUSES] as const;
  protected readonly columns = ['number', 'customer', 'address', 'parcels', 'status'] as const;
  protected readonly looks = LOOKS;

  // From the address.
  readonly search = input('', { transform: (value: unknown) => (typeof value === 'string' ? value : '') });
  readonly status = input('', {
    transform: (value: unknown): Status | '' => STATUSES.find((status) => status === value) ?? '',
  });

  protected readonly orders = resource({ loader: () => this.api.orders() });
  protected readonly shown = computed(() => {
    const term = this.search().toLocaleLowerCase();
    const orders = this.orders.hasValue() ? this.orders.value() : [];
    return orders.filter(
      ({ customer, address, number, status }) =>
        (!this.status() || status === this.status()) &&
        [customer, address, String(number)].some((words) => words.toLocaleLowerCase().includes(term)),
    );
  });

  protected handleAdd(): void {
    this.dialogs.open<boolean>(OrderForm).closed.subscribe((isAdded) => isAdded && this.orders.reload());
  }

  /** The customer's own page. */
  protected async handleLink({ code }: Order): Promise<void> {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/track/${code}`);
      this.toasts.show(this.transloco.translate('orders.copied'));
    } catch {
      this.toasts.show(this.transloco.translate('orders.notCopied'), 'danger');
    }
  }

  protected async handleAgain({ id }: Order): Promise<void> {
    if (await this.change.run(() => this.api.tryAgain(id))) this.orders.reload();
  }

  protected handleRemove({ id, number }: Order): void {
    this.dialogs.confirm({
      title: this.transloco.translate('orders.removeAsk', { number }),
      text: this.transloco.translate('orders.removeText'),
      action: this.transloco.translate('common.delete'),
      onConfirm: async () => {
        if (await this.change.run(() => this.api.removeOrder(id)))
          this.orders.update((orders) => orders?.filter((order) => order.id !== id));
      },
    });
  }
}
