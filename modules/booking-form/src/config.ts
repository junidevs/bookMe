import { InjectionToken } from '@angular/core';
import type { ApiClient } from '@bookme/contracts';
import type { Lang } from '@bookme/i18n';

export interface FormConfig {
  slug: string;
  lang: Lang;
  api: ApiClient;
}

/** What the widget host passes to the form; works the same with AOT and in JIT tests. */
export const FORM_CONFIG = new InjectionToken<FormConfig>('bookme.form-config');
