# 0021. Pracownicy salonu: właściciel i zaproszeni

**Status:** przyjęta, 2026-12

**Kontekst:** salon ma dziś jednego właściciela, a w praktyce pracuje w nim kilka osób, które muszą widzieć agendę.

**Decyzja:**

- Właściciel zostaje w `businesses.owner_user_id`. Pracownicy są w nowej tabeli `business_staff`.
- Jedno konto należy do najwyżej jednego salonu (unikalny `user_id`).
- Właściciel zaprasza adresem e-mail (`staff_invitations`, ważne 7 dni). Zaproszenie przyjmuje pierwsze logowanie z potwierdzonym tym adresem.
- Pracownik widzi agendę i odwołuje wizyty.
- Zespołem zarządza tylko właściciel; pracownik, obcy salon i niezalogowany dostają ten sam 403.
- Limity: 20 otwartych zaproszeń, 50 osób.
- Każda zmiana trafia do audit logu: `staff_invited`, `staff_invitation_revoked`, `staff_joined`, `staff_removed`.

**Po co:** odpowiedź na pytanie z `docs/aws.md` o wielu pracowników. Uprawnienia zostają w aplikacji, a Cognito czy inny dostawca OIDC tylko potwierdza tożsamość.

**Odrzucone:**

- Grupy w Cognito: wiązałyby aplikację z jednym dostawcą.
- Konto w kilku salonach: wymaga wyboru salonu w panelu, a dziś nikt tego nie potrzebuje.
- Linki z tokenem w mailu: aplikacja nie wysyła poczty.

**Skutki:**

- Usunięcie pracownika działa od następnego żądania, bo sesja sprawdza członkostwo przy każdym żądaniu.
- `GET /api/auth/me` ma nowe opcjonalne pole `business.role` (rozszerzenie kontraktu).
- Testy: `apps/api/test/integration/team.test.ts` oraz e2e w `panel.spec.ts`.
