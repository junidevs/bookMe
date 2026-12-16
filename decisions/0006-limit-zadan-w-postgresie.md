# 0006. Limit żądań z licznikiem w Postgresie

**Status:** przyjęta, 2026-12

**Kontekst:** limit musi być wspólny dla wszystkich instancji API, a w projekcie nie ma Redisa.

**Decyzja:** `@nestjs/throttler` z własnym magazynem: jedno zapytanie `insert … on conflict do update` na żądanie. Adres klienta pochodzi z `X-Forwarded-For` tylko od adresów z `TRUST_PROXY` (ingress i serwer strony), nigdy z liczby przeskoków. IPv6 jest liczone po /64. Limiter ma domyślną nazwę, więc odpowiedź 429 niesie zwykły `Retry-After`.

**Skutki:** każde żądanie to jeden zapis do bazy. Przy dużym ruchu pierwszą linią staje się AWS WAF, a limit w API zostaje dla kont.
