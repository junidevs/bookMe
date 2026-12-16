# 0030. Pokrycie testami z progami w CI

**Status:** przyjęta, 2026-12

**Kontekst:** audyt jakości (`docs/quality-audit.md`) pokazał, że nie wiadomo, które gałęzie kodu nie mają testów. Pierwszy pomiar wykazał, że wspólny klient API (`packages/contracts/src/client.ts`, ponawianie żądań, timeouty, kody błędów) miał 4% pokrycia we własnych testach.

**Decyzja:**

- Do katalogu w `pnpm-workspace.yaml` doszła `@vitest/coverage-v8` 5.1.2, w tej samej wersji co Vitest. To pierwsza paczka ponad listę 51 z planu. Zgoda właściciela repo: prośba o wdrożenie zaleceń audytu, w tym tego.
- `pnpm coverage` (`scripts/coverage.ts`) mierzy każdą część. Paczki na Vitest mierzy przez V8, testy w przeglądarce tylko w Chromium. Paczki na `node --test` mierzy wbudowanym `--experimental-test-coverage`.
- Wynik to jedna tabela. Skrypt kończy się błędem, gdy linie albo gałęzie spadną poniżej progu danej części.
- Progi to zmierzone pokrycie zaokrąglone w dół do 5.
- Job „Test coverage” w CI wpisuje tabelę do podsumowania przebiegu.

**Po co:** regresja pokrycia zatrzymuje PR, tak jak budżet rozmiaru. Widać też, gdzie dopisać testy.

**Odrzucone:**

- `@vitest/coverage-istanbul`: wolniejszy, bo instrumentuje kod, a V8 wystarcza w Chromium.
- Jeden wspólny próg dla całego repo: część z niskim pokryciem chowałaby się za średnią.
- Pomiar bez progów: liczby, których nikt nie pilnuje, spadają.

**Skutki:**

- Testy w przeglądarce są mierzone tylko w Chromium; Firefox i WebKit działają bez pomiaru w jobie „Components in browsers”.
- Próg API z bazą (85/70) obowiązuje tylko z `TEST_DATABASE_URL`; bez bazy API ma tylko testy jednostkowe i próg 0.
- Obniżenie progu to świadoma zmiana w jednym pliku, opisana w PR.
