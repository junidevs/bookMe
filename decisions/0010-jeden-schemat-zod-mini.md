# 0010. Jeden zestaw schematów w `zod/mini`

**Status:** przyjęta, 2026-12

**Kontekst:** te same dane sprawdza przeglądarka (widgety muszą być małe, CSP blokuje `eval`) i serwer.

**Decyzja:**

- Schematy są pisane raz, w `packages/contracts` w `zod/mini`, i działają w trybie `jitless`.
- NestJS przyjmuje je przez Standard Schema (`@Body({ schema })` i globalny `StandardSchemaValidationPipe`).
- Nieznane pola obiekt po cichu usuwa.

**Po co:** jedna definicja zamiast dwóch, które się rozjadą. Usuwanie nieznanych pól chroni przed mass assignment, a starszy widget nie dostaje 400, gdy API doda pole.

**Odrzucone:** pełny Zod w API, bo to druga kopia schematów; `class-validator`, bo zakazuje go plan.

**Skutki:** `@Headers()` nie przyjmuje `schema`, więc `Idempotency-Key` sprawdza kontroler tym samym schematem.
