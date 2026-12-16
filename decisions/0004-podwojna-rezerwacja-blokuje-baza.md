# 0004. Podwójną rezerwację blokuje baza

**Status:** przyjęta, 2026-12

**Kontekst:** dwie równoczesne rezerwacje tego samego terminu muszą skończyć się jedną wizytą, także przy kilku instancjach API.

**Decyzja:** ograniczenie `exclude using gist (business_id with =, tstzrange(starts_at, ends_at) with &&) where (status = 'confirmed')` z rozszerzeniem `btree_gist`. Naruszenie zamienia się w 409 `slot_taken`. `Idempotency-Key` sprawia, że ponowione żądanie zwraca tę samą wizytę.

**Skutki:** brak blokad w kodzie. RDS for PostgreSQL 18 ma `btree_gist`. Test integracyjny wysyła równoległe rezerwacje i oczekuje dokładnie jednej udanej.
