# 0034. Repozytorium w formacie SHA-256

**Status:** przyjęta, 2026-12

**Kontekst:** repozytorium na GitHubie (`junidevs/bookMe`) założono w formacie obiektów SHA-256. Git nie łączy formatów: lokalne repo SHA-1 nie da się wypchnąć, a `actions/checkout` przed v6.0.3 zakładał w CI repo SHA-1 i każdy job padał na pobraniu kodu (`mismatched algorithms: client sha1; server sha256`).

**Decyzja:**

- Lokalne repo też jest w SHA-256 (`git init --object-format=sha256`).
- Wszystkie workflowy używają `actions/checkout` v7, który sam rozpoznaje format obiektów (poprawka z v6.0.3).
- `actions/dependency-review-action` nie ma ruchomego tagu `v4`, więc jest przypięty do `v4.9.0`.
- Akcje innych firm zostają przypięte do 40-znakowych SHA (`scripts/pin-actions.ts`), bo ich repozytoria są w SHA-1.

**Po co:** CI pobiera kod bez obejść, a historia ma jeden format na GitHubie i lokalnie.

**Odrzucone:**

- Założenie repozytorium od nowa w SHA-1: właściciel chce zostać przy SHA-256.
- `GIT_DEFAULT_HASH=sha256` w każdym workflowie: działa ze starszym checkoutem, ale to obejście, które nowy checkout robi sam.

**Skutki:** narzędzia, które zakładają 40-znakowe SHA commitów, mogą się mylić. Gitleaks v8.28.0 skanuje historię SHA-256 poprawnie. Przy nowym narzędziu, które czyta historię gita, trzeba sprawdzić je na tym repozytorium.
