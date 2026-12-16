import { createComponent, provideZonelessChangeDetection } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import type { WidgetContext } from '@bookme/widget-kit';
import { BookingFormComponent } from './booking-form.component.ts';
import { FORM_CONFIG } from './config.ts';

/** Angular runs zoneless in its own small application inside the widget's shadow root. */
export async function mountForm({
  container,
  business,
  lang,
  api,
}: WidgetContext): Promise<() => void> {
  const app = await createApplication({
    providers: [
      provideZonelessChangeDetection(),
      { provide: FORM_CONFIG, useValue: { slug: business, lang, api } },
    ],
  });
  const ref = createComponent(BookingFormComponent, {
    environmentInjector: app.injector,
    hostElement: container,
  });
  app.attachView(ref.hostView);
  ref.changeDetectorRef.detectChanges();
  return () => app.destroy();
}
