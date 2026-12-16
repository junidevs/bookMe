# 0016. Łagodniejsze limity lokalnie, `TRUST_PROXY` tylko dla ingressa

**Status:** przyjęta, 2026-12

**Kontekst:** za load balancerem k3d wszystkie przeglądarki na laptopie mają jeden adres, a e2e w czterech projektach przekraczało limit.

**Decyzja:**

- Lokalnie limit to 1200 żądań i 120 rezerwacji lub logowań na minutę. Produkcja ma 120 i 10.
- Ostry limit ustawia `RATE_LIMIT_STRICT_PER_MINUTE`.
- `X-Forwarded-For` liczy się tylko z adresów z `TRUST_PROXY` (w k3s sieć podów `10.42.0.0/16`).

**Po co:** testy nie dostają 429. Klient nie obejdzie limitu, dopisując sobie nagłówek.

**Odrzucone:** liczba przeskoków (`trustProxy: 1`), bo wtedy wszyscy klienci mają wspólny limit.

**Skutki:** domyślne limity sprawdzają testy integracyjne, nie e2e. Na produkcji `TRUST_PROXY` trzeba zawęzić do podsieci ALB.
