import { DestroyRef, inject, Signal, signal } from '@angular/core';

/** La hora, al día mientras la pantalla está abierta y al volver a la app. */
export function clock(): Signal<Date> {
  const now = signal(new Date());
  const tick = () => now.set(new Date());
  const timer = setInterval(tick, 20_000);
  document.addEventListener('visibilitychange', tick);
  inject(DestroyRef).onDestroy(() => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', tick);
  });
  return now;
}
