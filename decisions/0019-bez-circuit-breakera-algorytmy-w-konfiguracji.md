# 0019. Bez circuit breakera, algorytmy w konfiguracji

**Status:** przyjęta, 2026-12

**Kontekst:** P1 i P2 wymagają odporności i wymienialnej kryptografii.

**Decyzja:**

- API ma jedną zależność (Postgres) z timeoutami, więc nie ma circuit breakera.
- Algorytmy są zmiennymi środowiskowymi: skrót sesji (`SESSION_HASH_ALGORITHM`), podpis tokenu ID (`OIDC_ID_TOKEN_ALG`) i suma modułów (`BOOKME_SRI_ALGORITHM`).

**Po co:** breaker przy jednej bazie tylko zamienia błąd na inny błąd. Algorytm da się wymienić bez zmiany kodu.

**Skutki:** zmiana `SESSION_HASH_ALGORITHM` celowo unieważnia wszystkie sesje.
