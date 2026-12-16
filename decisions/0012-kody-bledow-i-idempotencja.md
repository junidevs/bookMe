# 0012. Kody błędów rezerwacji i idempotencja

**Status:** przyjęta, 2026-12

**Kontekst:** klient musi odróżnić „ktoś zajął termin” od „ten termin nie istnieje” i bezpiecznie ponowić rezerwację po zerwanym połączeniu.

**Decyzja:**

- 409 `slot_taken`, gdy wyklucza go baza.
- 422 `slot_unavailable` dla terminu spoza siatki albo z przeszłości.
- Nagłówek `Idempotency-Key`: ponowienie z tym samym kluczem i tymi samymi danymi zwraca tę samą wizytę. Ten sam klucz z innymi danymi daje 422 `idempotency_conflict`.
- Kody dopisano do kontraktu.

**Po co:** widget pokazuje właściwy komunikat. Ponowienie po timeoucie nie tworzy drugiej wizyty ani fałszywego `slot_taken`.

**Odrzucone:** 400 dla wszystkiego, bo widget nie wiedziałby, co powiedzieć klientowi.

**Skutki:** klucze idempotencji leżą w bazie razem z rezerwacją.
