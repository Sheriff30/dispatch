import { DestroyRef, inject, type ResourceRef, signal } from '@angular/core';

/** The time, once a second. */
export const injectClock = () => {
  const now = signal(Date.now());
  const timer = setInterval(() => now.set(Date.now()), 1000);
  inject(DestroyRef).onDestroy(() => clearInterval(timer));
  return now.asReadonly();
};

/** Reads something again every few seconds, while someone is looking. */
export const keepFresh = (read: Pick<ResourceRef<unknown>, 'reload'>, seconds: number) => {
  const timer = setInterval(() => {
    if (!document.hidden) read.reload();
  }, seconds * 1000);
  inject(DestroyRef).onDestroy(() => clearInterval(timer));
};
