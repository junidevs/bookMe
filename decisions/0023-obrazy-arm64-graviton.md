# 0023. Obrazy dla arm64 (Graviton) budowane krzyżowo

**Status:** przyjęta, 2026-12

**Kontekst:** etap 1 w `docs/aws.md` zakłada tańsze serwery Graviton (arm64), a obrazy powstawały tylko dla amd64.

**Decyzja:**

- Etapy budowania w `infra/docker/Dockerfile` działają na platformie budującej (`FROM --platform=$BUILDPLATFORM`). Pod emulacją QEMU idą tylko końcowe kroki.
- Obrazy końcowe nie mogą zawierać modułów natywnych: build usuwa nieużywane binaria rollup, oxc i sharp, a potem się zatrzymuje, jeśli znajdzie jakikolwiek plik `.node`.
- `PLATFORMS=linux/amd64,linux/arm64` w `docker buildx bake` buduje oba. Workflow wydań robi to z `docker/setup-qemu-action`.

**Po co:** jeden Dockerfile dla obu architektur. Binarny moduł z niewłaściwej platformy nie przejdzie po cichu.

**Odrzucone:** budowanie całości pod QEMU (kilkanaście razy wolniej); osobne runnery arm64 (koszt i konfiguracja).

**Skutki:** sprawdzone lokalnie: obrazy arm64 API i strony działały pod QEMU z Postgresem. Na prawdziwym Gravitonie nie były uruchamiane.
