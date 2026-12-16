/**
 * Polish and English texts for every part of bookMe. A key missing in English is a type error.
 * Params are written `{name}`.
 */
export type Lang = 'pl' | 'en';
export const langs: readonly Lang[] = ['pl', 'en'];

const pl = {
  'brand.name': 'bookMe',
  'lang.switch': 'English',
  'lang.switchLabel': 'Zmień język na angielski',
  'card.title': 'Umów wizytę w {business}',
  'calendar.services': 'Usługa',
  'calendar.days': 'Dzień',
  'calendar.time': 'Godzina',
  'calendar.prevWeek': 'Poprzedni tydzień',
  'calendar.nextWeek': 'Następny tydzień',
  'calendar.closed': 'zamknięte',
  'calendar.noSlots': 'Tego dnia nie ma wolnych terminów. Wybierz inny dzień.',
  'calendar.slider': 'Godzina wizyty',
  'calendar.next': 'Dalej',
  'calendar.loading': 'Wczytuję terminy…',
  'calendar.summary': '{duration}, {price}',
  'form.title': 'Twoje dane',
  'form.name': 'Imię',
  'form.email': 'E-mail',
  'form.submit': 'Zarezerwuj za {price}',
  'form.change': 'Zmień termin',
  'form.sending': 'Rezerwuję…',
  'form.nameRequired': 'Wpisz imię.',
  'form.emailInvalid': 'Wpisz poprawny adres e-mail.',
  'form.waiting': 'Najpierw wybierz termin w kalendarzu.',
  'confirm.title': 'Zarezerwowane. Fotel czeka.',
  'confirm.addToCalendar': 'Dodaj do kalendarza',
  'confirm.another': 'Umów kolejną wizytę',
  'error.slot_taken': 'Ktoś właśnie zajął ten termin. Wybierz inny.',
  'error.slot_unavailable': 'Ten termin jest już niedostępny. Wybierz inny.',
  'error.rate_limited': 'Za dużo prób. Spróbuj za chwilę.',
  'error.network': 'Brak połączenia. Sprawdź internet i spróbuj ponownie.',
  'error.generic': 'Coś poszło nie tak. Spróbuj ponownie.',
  'module.failed': 'Nie udało się wczytać tej części strony.',
  'module.retry': 'Spróbuj ponownie',
  'reviews.title': 'Opinie',
  'reviews.summary': '{average} na 5, z {count} opinii',
  'reviews.stars': '{rating} na 5 gwiazdek',
  'strip.hours': '{days}, {opens} do {closes}',
  'page.nextSlots': 'Najbliższe wolne terminy',
  'page.noNextSlots': 'Brak wolnych terminów w najbliższych dniach.',
  'page.dragToTurn': 'Przeciągnij, żeby obrócić salon',
  'page.turnLeft': 'Obróć salon w lewo',
  'page.turnRight': 'Obróć salon w prawo',
  'page.sceneLabel': 'Salon {business}: zielona ściana z listew, fotel, lustro w łuku i rośliny.',
  'page.modelLabel': 'Makieta salonu z góry: trzy stanowiska, {services}.',
  'page.timeLabel': '{from} do {to}',
  'page.pin': '{service}, {price}',
  'page.footer': 'Rezerwacje: bookMe',
  'page.skip': 'Przejdź do rezerwacji',
  'panel.title': 'Agenda',
  'panel.login': 'Zaloguj się',
  'panel.logout': 'Wyloguj',
  'panel.loginIntro': 'Panel właściciela salonu. Zaloguj się, żeby zobaczyć wizyty.',
  'panel.empty': 'Brak wizyt w tych dniach.',
  'panel.cancel': 'Odwołaj',
  'panel.cancelConfirm': 'Odwołać wizytę {customer} o {time}?',
  'panel.cancelled': 'odwołana',
  'panel.confirmed': 'potwierdzona',
  'panel.noBusiness': 'To konto nie ma jeszcze salonu.',
  'panel.prev': 'Wcześniej',
  'panel.next': 'Później',
  'panel.truncated': 'Pokazuję pierwsze wizyty. Zawęź zakres dni.',
  'panel.staffNote': 'Konto pracownika: widzisz agendę i możesz odwoływać wizyty.',
  'nav.main': 'Menu panelu',
  'nav.groupSalon': 'Salon',
  'nav.groupCatalog': 'Katalog',
  'nav.dashboard': 'Pulpit',
  'nav.agenda': 'Agenda',
  'nav.team': 'Zespół',
  'nav.services': 'Usługi',
  'nav.reviews': 'Opinie',
  'nav.openSite': 'Strona rezerwacji',
  'mode.change': 'Motyw: {mode}. Zmień',
  'mode.system': 'jak w systemie',
  'mode.light': 'jasny',
  'mode.dark': 'ciemny',
  'dash.subtitle': 'Stan salonu w skrócie.',
  'dash.today': 'Wizyty dziś',
  'dash.todayLeft': 'do końca dnia: {count}',
  'dash.week': 'Wizyty (7 dni)',
  'dash.weekNote': 'od dziś, potwierdzone',
  'dash.revenue': 'Przychód (7 dni)',
  'dash.revenueNote': 'brutto, z potwierdzonych wizyt',
  'dash.cancelled': 'Odwołane (7 dni)',
  'dash.cancelledNote': 'terminy znów wolne',
  'dash.todo': 'Do zrobienia',
  'dash.todayRest': 'Wizyty do końca dnia',
  'dash.tomorrow': 'Wizyty jutro',
  'dash.invitations': 'Otwarte zaproszenia',
  'dash.people': 'Osoby w zespole',
  'dash.recentReviews': 'Opinie z 30 dni',
  'dash.next': 'Najbliższe wizyty',
  'dash.nextNote': 'Kolejne potwierdzone wizyty.',
  'dash.noNext': 'Brak potwierdzonych wizyt w tym tygodniu.',
  'dash.load': 'Obłożenie tygodnia',
  'dash.loadNote': 'Potwierdzone wizyty dzień po dniu.',
  'dash.loadDay': '{day}: {count}',
  'dash.all': 'Wszystkie',
  'dash.services': 'Usługi',
  'dash.servicesNote': 'w ofercie',
  'dash.rating': 'Średnia ocen',
  'dash.ratingNote': 'z {count} opinii',
  'dash.hours': 'Godziny otwarcia',
  'dash.team': 'Zespół',
  'dash.teamNote': 'razem z właścicielem',
  'agenda.subtitle': 'Wizyty dzień po dniu. Odwołanie zwalnia termin na stronie.',
  'services.subtitle': 'Usługi, ceny i godziny widoczne na stronie rezerwacji.',
  'services.duration': 'Czas',
  'services.price': 'Cena',
  'services.station': 'Stanowisko {n}',
  'services.closed': 'zamknięte',
  'services.readOnly': 'Podgląd. Usługi i godziny zmienia się dziś w danych salonu, nie w panelu.',
  'reviewsPanel.subtitle': 'Co piszą klienci. Te same opinie widać na stronie rezerwacji.',
  'reviewsPanel.empty': 'Salon nie ma jeszcze opinii.',
  'team.title': 'Zespół',
  'team.intro': 'Pracownicy widzą agendę i mogą odwoływać wizyty. Zespołem zarządzasz tylko Ty.',
  'team.owner': 'właściciel',
  'team.staff': 'pracownik',
  'team.remove': 'Usuń',
  'team.removeLabel': 'Usuń {name} z zespołu',
  'team.removeConfirm': 'Usunąć {name} z zespołu? Dostęp do panelu zniknie od razu.',
  'team.invitations': 'Zaproszenia',
  'team.invitationExpires': 'ważne do {date}',
  'team.revoke': 'Cofnij',
  'team.revokeLabel': 'Cofnij zaproszenie dla {email}',
  'team.email': 'Adres e-mail pracownika',
  'team.invite': 'Zaproś',
  'team.invited': 'Zapisane. Poproś tę osobę, żeby zalogowała się do panelu adresem {email}.',
  'team.alreadyMember': 'Ta osoba jest już w zespole.',
  'team.limitReached': 'Za dużo otwartych zaproszeń. Cofnij któreś, zanim dodasz kolejne.',
  'team.invalidEmail': 'Wpisz poprawny adres e-mail.',
  'login.title': 'Zaloguj się do bookMe',
  'login.user': 'Login',
  'login.password': 'Hasło',
  'login.submit': 'Zaloguj',
  'login.hint': 'Konto lokalne: anna, dowolne hasło.',
  'login.consent': 'Pozwolić panelowi bookMe na dostęp do Twojego konta?',
  'login.allow': 'Pozwól',
  'login.failed': 'Nie udało się zalogować.',
} as const;

type Key = keyof typeof pl;
export type MessageKey = Key;

const en: Record<Key, string> = {
  'brand.name': 'bookMe',
  'lang.switch': 'Polski',
  'lang.switchLabel': 'Switch language to Polish',
  'card.title': 'Book a visit at {business}',
  'calendar.services': 'Service',
  'calendar.days': 'Day',
  'calendar.time': 'Time',
  'calendar.prevWeek': 'Previous week',
  'calendar.nextWeek': 'Next week',
  'calendar.closed': 'closed',
  'calendar.noSlots': 'No free slots on this day. Pick another day.',
  'calendar.slider': 'Time of the visit',
  'calendar.next': 'Next',
  'calendar.loading': 'Loading slots…',
  'calendar.summary': '{duration}, {price}',
  'form.title': 'Your details',
  'form.name': 'Name',
  'form.email': 'Email',
  'form.submit': 'Book for {price}',
  'form.change': 'Change time',
  'form.sending': 'Booking…',
  'form.nameRequired': 'Enter your name.',
  'form.emailInvalid': 'Enter a valid email address.',
  'form.waiting': 'Pick a time in the calendar first.',
  'confirm.title': 'Booked. Your chair is waiting.',
  'confirm.addToCalendar': 'Add to calendar',
  'confirm.another': 'Book another visit',
  'error.slot_taken': 'Someone has just taken this slot. Pick another one.',
  'error.slot_unavailable': 'This slot is no longer available. Pick another one.',
  'error.rate_limited': 'Too many attempts. Try again in a moment.',
  'error.network': 'No connection. Check your internet and try again.',
  'error.generic': 'Something went wrong. Try again.',
  'module.failed': 'This part of the page could not be loaded.',
  'module.retry': 'Try again',
  'reviews.title': 'Reviews',
  'reviews.summary': '{average} out of 5, from {count} reviews',
  'reviews.stars': '{rating} out of 5 stars',
  'strip.hours': '{days}, {opens} to {closes}',
  'page.nextSlots': 'Next free slots',
  'page.noNextSlots': 'No free slots in the coming days.',
  'page.dragToTurn': 'Drag to turn the salon',
  'page.turnLeft': 'Turn the salon left',
  'page.turnRight': 'Turn the salon right',
  'page.sceneLabel':
    'The {business} salon: a green slatted wall, a chair, an arched mirror and plants.',
  'page.modelLabel': 'Model of the salon from above: three stations, {services}.',
  'page.timeLabel': '{from} to {to}',
  'page.pin': '{service}, {price}',
  'page.footer': 'Bookings: bookMe',
  'page.skip': 'Skip to booking',
  'panel.title': 'Agenda',
  'panel.login': 'Sign in',
  'panel.logout': 'Sign out',
  'panel.loginIntro': 'Salon owner panel. Sign in to see the visits.',
  'panel.empty': 'No visits on these days.',
  'panel.cancel': 'Cancel',
  'panel.cancelConfirm': 'Cancel the visit of {customer} at {time}?',
  'panel.cancelled': 'cancelled',
  'panel.confirmed': 'confirmed',
  'panel.noBusiness': 'This account has no salon yet.',
  'panel.prev': 'Earlier',
  'panel.next': 'Later',
  'panel.truncated': 'Showing the first visits. Narrow the range of days.',
  'panel.staffNote': 'Staff account: you see the agenda and can cancel visits.',
  'nav.main': 'Panel menu',
  'nav.groupSalon': 'Salon',
  'nav.groupCatalog': 'Catalogue',
  'nav.dashboard': 'Dashboard',
  'nav.agenda': 'Agenda',
  'nav.team': 'Team',
  'nav.services': 'Services',
  'nav.reviews': 'Reviews',
  'nav.openSite': 'Booking page',
  'mode.change': 'Theme: {mode}. Change',
  'mode.system': 'system',
  'mode.light': 'light',
  'mode.dark': 'dark',
  'dash.subtitle': 'Your salon at a glance.',
  'dash.today': 'Visits today',
  'dash.todayLeft': 'still to come: {count}',
  'dash.week': 'Visits (7 days)',
  'dash.weekNote': 'from today, confirmed',
  'dash.revenue': 'Revenue (7 days)',
  'dash.revenueNote': 'gross, from confirmed visits',
  'dash.cancelled': 'Cancelled (7 days)',
  'dash.cancelledNote': 'slots free again',
  'dash.todo': 'To do',
  'dash.todayRest': 'Visits still to come today',
  'dash.tomorrow': 'Visits tomorrow',
  'dash.invitations': 'Open invitations',
  'dash.people': 'People on the team',
  'dash.recentReviews': 'Reviews in 30 days',
  'dash.next': 'Next visits',
  'dash.nextNote': 'The next confirmed visits.',
  'dash.noNext': 'No confirmed visits this week.',
  'dash.load': 'This week',
  'dash.loadNote': 'Confirmed visits day by day.',
  'dash.loadDay': '{day}: {count}',
  'dash.all': 'All',
  'dash.services': 'Services',
  'dash.servicesNote': 'on offer',
  'dash.rating': 'Average rating',
  'dash.ratingNote': 'from {count} reviews',
  'dash.hours': 'Opening hours',
  'dash.team': 'Team',
  'dash.teamNote': 'including the owner',
  'agenda.subtitle': 'Visits day by day. Cancelling frees the slot on the booking page.',
  'services.subtitle': 'Services, prices and hours shown on the booking page.',
  'services.duration': 'Duration',
  'services.price': 'Price',
  'services.station': 'Station {n}',
  'services.closed': 'closed',
  'services.readOnly':
    'Read only. Services and hours are changed in the salon data, not in the panel yet.',
  'reviewsPanel.subtitle': 'What customers say. The same reviews appear on the booking page.',
  'reviewsPanel.empty': 'The salon has no reviews yet.',
  'team.title': 'Team',
  'team.intro': 'Staff see the agenda and can cancel visits. Only you manage the team.',
  'team.owner': 'owner',
  'team.staff': 'staff',
  'team.remove': 'Remove',
  'team.removeLabel': 'Remove {name} from the team',
  'team.removeConfirm': 'Remove {name} from the team? Their access to the panel ends at once.',
  'team.invitations': 'Invitations',
  'team.invitationExpires': 'valid until {date}',
  'team.revoke': 'Revoke',
  'team.revokeLabel': 'Revoke the invitation for {email}',
  'team.email': "Staff member's e-mail",
  'team.invite': 'Invite',
  'team.invited': 'Saved. Ask them to sign in to the panel with {email}.',
  'team.alreadyMember': 'This person is already on the team.',
  'team.limitReached': 'Too many open invitations. Revoke one before adding another.',
  'team.invalidEmail': 'Enter a valid e-mail address.',
  'login.title': 'Sign in to bookMe',
  'login.user': 'Login',
  'login.password': 'Password',
  'login.submit': 'Sign in',
  'login.hint': 'Local account: anna, any password.',
  'login.consent': 'Allow the bookMe panel to access your account?',
  'login.allow': 'Allow',
  'login.failed': 'Sign-in failed.',
};

export const messages: Record<Lang, Record<Key, string>> = { pl, en };

export function isLang(value: unknown): value is Lang {
  return value === 'pl' || value === 'en';
}

/** The language of an element attribute or document, Polish by default. */
export function toLang(value: string | null | undefined): Lang {
  const short = value?.slice(0, 2).toLowerCase();
  return isLang(short) ? short : 'pl';
}

export function t(lang: Lang, key: Key, params: Record<string, string | number> = {}): string {
  return messages[lang][key].replace(/\{(\w+)\}/g, (_, name: string) =>
    name in params ? String(params[name]) : `{${name}}`,
  );
}

export const locale = (lang: Lang): string => (lang === 'pl' ? 'pl-PL' : 'en-GB');

export function formatPrice(minor: number, currency: string, lang: Lang): string {
  const amount = minor / 100;
  return new Intl.NumberFormat(locale(lang), {
    style: 'currency',
    currency,
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

const plPlural = new Intl.PluralRules('pl-PL');

function plWord(n: number, forms: { one: string; few: string; many: string }): string {
  const rule = plPlural.select(n);
  return rule === 'one' ? forms.one : rule === 'few' ? forms.few : forms.many;
}

/** "45 minut", "2 godziny", "1 h 30 min". */
export function formatDuration(minutes: number, lang: Lang): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (lang === 'en') {
    if (hours === 0) return `${minutes} minutes`;
    if (rest === 0) return hours === 1 ? '1 hour' : `${hours} hours`;
    return `${hours} h ${rest} min`;
  }
  if (hours === 0)
    return `${minutes} ${plWord(minutes, { one: 'minuta', few: 'minuty', many: 'minut' })}`;
  if (rest === 0)
    return `${hours} ${plWord(hours, { one: 'godzina', few: 'godziny', many: 'godzin' })}`;
  return `${hours} godz. ${rest} min`;
}

const plCounts = [
  'zera',
  'jednej',
  'dwóch',
  'trzech',
  'czterech',
  'pięciu',
  'sześciu',
  'siedmiu',
  'ośmiu',
  'dziewięciu',
  'dziesięciu',
];
const enCounts = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];

/** "z czterech opinii" reads better than "z 4 opinii" for small numbers. */
export function countWord(n: number, lang: Lang): string {
  const words = lang === 'pl' ? plCounts : enCounts;
  return words[n] ?? String(n);
}

export function formatNumber(n: number, lang: Lang, digits = 1): string {
  return new Intl.NumberFormat(locale(lang), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n);
}

export function formatTime(iso: string | Date, timeZone: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
}

/** Short weekday name of a calendar date, e.g. "czw" or "Thu". */
export function formatWeekday(date: string, lang: Lang, style: 'short' | 'long' = 'short'): string {
  const text = new Intl.DateTimeFormat(locale(lang), { weekday: style, timeZone: 'UTC' }).format(
    new Date(`${date}T12:00:00Z`),
  );
  return text.replace(/\.$/, '');
}

/** "czwartek, 17 grudnia" or "Thursday 17 December". */
export function formatLongDate(date: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`));
}

/** "Poniedziałek do soboty" for consecutive opening days. */
export function formatDayRange(weekdays: readonly number[], lang: Lang): string {
  if (weekdays.length === 0) return '';
  const sorted = weekdays.toSorted((a, b) => a - b);
  // 2024-01-01 was a Monday.
  const name = (w: number) => formatWeekday(`2024-01-0${w}`, lang, 'long');
  const first = name(sorted[0] ?? 1);
  const capital = first.charAt(0).toUpperCase() + first.slice(1);
  if (sorted.length === 1) return capital;
  const last = name(sorted.at(-1) ?? 1);
  return lang === 'pl' ? `${capital} do ${plGenitive(last)}` : `${capital} to ${last}`;
}

const genitives: Record<string, string> = {
  poniedziałek: 'poniedziałku',
  wtorek: 'wtorku',
  środa: 'środy',
  czwartek: 'czwartku',
  piątek: 'piątku',
  sobota: 'soboty',
  niedziela: 'niedzieli',
};

function plGenitive(day: string): string {
  return genitives[day] ?? day;
}
