# 0008. Jedna komenda stawia lokalny Kubernetes

**Status:** przyjęta, 2026-12

**Kontekst:** system ma ruszać na świeżym klonie z samym Node, pnpm i Dockerem, na trzech systemach.

**Decyzja:** `scripts/start.ts` używa tylko wbudowanych modułów Node. Pobiera k3d i kubectl w przypiętych wersjach do `.tools/` i sprawdza ich SHA-256. Buduje obrazy z jednego `Dockerfile` przez `docker buildx bake` i wdraża Kustomize `infra/k8s/local`. Pody działają bez roota, z dyskiem tylko do odczytu, w profilu `restricted`, z NetworkPolicy default-deny.

**Skutki:** te same manifesty idą na produkcję (nakładki `production` i `aws`). Lokalne sekrety są jawne i działają tylko na localhost.
