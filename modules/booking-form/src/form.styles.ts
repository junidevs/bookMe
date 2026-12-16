/**
 * Styles of the form, kept as a string and adopted into the widget's shadow root (no <style>
 * element, so a strict CSP is fine), and no minifier touches them.
 */
export const formStyles = `
bookme-booking-form-root { display: block; }
.step { display: grid; gap: 18px; }
.summary { display: grid; gap: 4px; padding: 16px 18px; border-radius: 16px; background: var(--bm-tile); }
.summary .service { display: flex; align-items: center; gap: 10px; font-weight: 600; }
.summary .when { font-size: 1.375rem; font-weight: 600; letter-spacing: -0.01em; font-variant-numeric: tabular-nums; }
.summary .price { color: var(--bm-muted); font-size: 0.875rem; }
h2 { font-size: 1.25rem; font-weight: 700; letter-spacing: -0.02em; }
form { display: grid; gap: 14px; }
label { display: block; margin-bottom: 6px; font-weight: 600; font-size: 0.875rem; }
input { width: 100%; height: 52px; padding: 0 16px; border: 1px solid var(--bm-field);
  border-radius: var(--bm-radius-field); background: var(--bm-page); color: var(--bm-text); font: inherit; }
input:focus-visible { outline: none; box-shadow: var(--bm-focus); }
input[aria-invalid='true'] { border-color: var(--bm-error); }
.field-error { margin-top: 6px; color: var(--bm-error); font-size: 0.875rem; font-weight: 600; }
.alert { padding: 12px 14px; border-radius: 14px; border: 1px solid var(--bm-error); color: var(--bm-error); font-weight: 600; }
.actions { display: grid; gap: 10px; }
.muted { color: var(--bm-muted); }
.done { display: grid; gap: 14px; }
.done h2 { font-size: 1.75rem; line-height: 1.1; letter-spacing: -0.03em; }
.badge { display: inline-grid; place-items: center; width: 44px; height: 44px; border-radius: 50%;
  background: var(--bm-success); color: var(--bm-page); }
`;
