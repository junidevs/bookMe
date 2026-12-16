import {
  ChangeDetectionStrategy,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  ViewEncapsulation,
  computed,
  inject,
  signal,
  type OnDestroy,
  type OnInit,
} from '@angular/core';
import {
  ApiError,
  customerSchema,
  emit,
  localDate,
  on,
  type ApiClient,
  type Booking,
  type BookingEventMap,
} from '@bookme/contracts';
import {
  formatLongDate,
  formatPrice,
  formatTime,
  t,
  type Lang,
  type MessageKey,
} from '@bookme/i18n';
import { FORM_CONFIG } from './config.ts';
import { icsFile } from './ics.ts';

type Selection = BookingEventMap['bookme:slot-selected'];

function newKey(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

/** Customer details for a confirmed slot, then the confirmation. */
@Component({
  selector: 'bookme-booking-form-root',
  // No styles of its own: the widget adopts them into its shadow root, which a strict CSP allows.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    @if (booking(); as done) {
      <div class="step done" role="status" aria-live="polite">
        <span class="badge"><bookme-icon name="check"></bookme-icon></span>
        <h2>{{ text('confirm.title') }}</h2>
        <div class="summary">
          <span class="service">{{ serviceName() }}</span>
          <span class="when">{{ when() }}</span>
        </div>
        <div class="actions">
          <bookme-button variant="primary" (click)="addToCalendar()">
            <bookme-icon name="calendar"></bookme-icon>{{ text('confirm.addToCalendar') }}
          </bookme-button>
          <bookme-button (click)="another()">{{ text('confirm.another') }}</bookme-button>
        </div>
      </div>
    } @else if (selection(); as chosen) {
      <div class="step">
        <div class="summary" data-testid="summary">
          <span class="service">
            <bookme-icon [attr.name]="chosen.service.icon"></bookme-icon>{{ serviceName() }}
          </span>
          <span class="when">{{ when() }}</span>
          <span class="price">{{ price() }}</span>
        </div>
        <h2>{{ text('form.title') }}</h2>
        <form novalidate (submit)="submit($event)">
          <div>
            <label for="name">{{ text('form.name') }}</label>
            <input
              id="name"
              name="name"
              autocomplete="name"
              required
              maxlength="100"
              [value]="name()"
              (input)="name.set(value($event))"
              (keydown.enter)="submit($event)"
              [attr.aria-invalid]="nameError() ? 'true' : null"
              [attr.aria-describedby]="nameError() ? 'name-error' : null"
            />
            @if (nameError()) {
              <p class="field-error" id="name-error">{{ nameError() }}</p>
            }
          </div>
          <div>
            <label for="email">{{ text('form.email') }}</label>
            <input
              id="email"
              name="email"
              type="email"
              autocomplete="email"
              required
              maxlength="254"
              [value]="email()"
              (input)="email.set(value($event))"
              (keydown.enter)="submit($event)"
              [attr.aria-invalid]="emailError() ? 'true' : null"
              [attr.aria-describedby]="emailError() ? 'email-error' : null"
            />
            @if (emailError()) {
              <p class="field-error" id="email-error">{{ emailError() }}</p>
            }
          </div>
          @if (problem(); as message) {
            <p class="alert" role="alert">{{ message }}</p>
          }
          <div class="actions">
            <bookme-button
              variant="primary"
              [attr.busy]="sending() ? '' : null"
              (click)="submit($event)"
            >
              {{ sending() ? text('form.sending') : submitLabel() }}
            </bookme-button>
            <bookme-button variant="quiet" (click)="change()">{{
              text('form.change')
            }}</bookme-button>
          </div>
        </form>
      </div>
    } @else {
      <p class="muted">{{ text('form.waiting') }}</p>
    }
  `,
})
export class BookingFormComponent implements OnInit, OnDestroy {
  readonly #config = inject(FORM_CONFIG);
  readonly slug = (): string => this.#config.slug;
  readonly lang = (): Lang => this.#config.lang;
  readonly api = (): ApiClient => this.#config.api;

  readonly selection = signal<Selection | null>(null);
  readonly booking = signal<Booking | null>(null);
  readonly name = signal('');
  readonly email = signal('');
  readonly nameError = signal('');
  readonly emailError = signal('');
  readonly problem = signal('');
  readonly sending = signal(false);
  #key = newKey();
  #off: (() => void)[] = [];

  readonly serviceName = computed(() => this.selection()?.service.name[this.lang()] ?? '');
  readonly when = computed(() => {
    const s = this.selection();
    if (!s) return '';
    const day = formatLongDate(localDate(new Date(s.startsAt), s.timeZone), this.lang());
    return `${day}, ${formatTime(s.startsAt, s.timeZone, this.lang())}`;
  });
  readonly price = computed(() => {
    const s = this.selection()?.service;
    return s ? formatPrice(s.priceMinor, s.currency, this.lang()) : '';
  });
  readonly submitLabel = computed(() => this.text('form.submit', { price: this.price() }));

  ngOnInit(): void {
    const business = this.slug();
    this.#off.push(
      on(
        'bookme:slot-selected',
        (detail) => {
          this.selection.set(detail);
          this.booking.set(null);
          this.problem.set('');
          this.#key = newKey();
        },
        { replay: true, business },
      ),
      on('bookme:slot-cleared', () => this.selection.set(null), { business }),
    );
  }

  ngOnDestroy(): void {
    for (const off of this.#off) off();
  }

  text(key: MessageKey, params?: Record<string, string>): string {
    return t(this.lang(), key, params);
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    const chosen = this.selection();
    if (!chosen || this.sending()) return;
    const customer = customerSchema.safeParse({ name: this.name(), email: this.email() });
    const issues = customer.success ? [] : customer.error.issues.map((i) => String(i.path[0]));
    this.nameError.set(issues.includes('name') ? this.text('form.nameRequired') : '');
    this.emailError.set(issues.includes('email') ? this.text('form.emailInvalid') : '');
    if (!customer.success) return;

    this.sending.set(true);
    this.problem.set('');
    try {
      const booking = await this.api().createBooking(
        this.slug(),
        {
          serviceId: chosen.service.id,
          startsAt: chosen.startsAt,
          customer: customer.data,
          lang: this.lang(),
        },
        this.#key,
      );
      this.booking.set(booking);
      emit('bookme:booking-created', { business: this.slug(), booking });
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'generic';
      const key: MessageKey =
        code === 'slot_taken' ||
        code === 'slot_unavailable' ||
        code === 'rate_limited' ||
        code === 'network'
          ? `error.${code}`
          : 'error.generic';
      this.problem.set(this.text(key));
      // A new attempt after "someone took it" is a new request.
      if (code === 'slot_taken' || code === 'slot_unavailable') this.#key = newKey();
    } finally {
      this.sending.set(false);
    }
  }

  change(): void {
    emit('bookme:slot-cleared', { business: this.slug() });
    this.selection.set(null);
  }

  another(): void {
    this.booking.set(null);
    this.change();
  }

  addToCalendar(): void {
    const s = this.selection();
    const b = this.booking();
    if (!s || !b) return;
    const file = icsFile({
      uid: b.id,
      title: this.serviceName(),
      location: this.slug(),
      startsAt: b.startsAt,
      endsAt: b.endsAt,
    });
    const url = URL.createObjectURL(new Blob([file], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'wizyta.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}
