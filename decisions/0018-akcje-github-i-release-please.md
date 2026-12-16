# 0018. Akcje GitHuba, release-please i wydania części

**Status:** przyjęta, 2026-12

**Kontekst:** akcje muszą być przypięte do SHA, ale plan nie pozwala odpytywać GitHuba z tej maszyny.

**Decyzja:**

- Workflowy mają tagi, a `node scripts/pin-actions.ts` zamienia je na SHA przed pierwszym pushem. CI odrzuca nieprzypięte akcje.
- release-please prowadzi osobną wersję każdej części, bez wtyczki `node-workspace`.
- Obrazy powstają tylko dla wydanych części.

**Po co:** nie zgaduję SHA. Każda część ma własne wdrożenie, więc zmiana w `ui` nie wymusza wydania wszystkich modułów.

**Skutki:** pierwszy push bez uruchomienia `pin-actions.ts` zatrzyma CI na jobie „Names and pinned actions”.
