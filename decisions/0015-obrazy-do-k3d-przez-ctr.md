# 0015. Obrazy wczytywane do k3d przez `ctr import`

**Status:** przyjęta, 2026-12

**Kontekst:**

- `k3d image import` na Windows psuje ścieżki z literą dysku.
- Przy magazynie containerd w Docker Desktop nie wczytuje indeksów wieloplatformowych.
- k3d zgłaszał sukces mimo błędu.

**Decyzja:** `scripts/start.ts` zapisuje obraz przez `docker save --platform linux/<arch>`, kopiuje go do węzła i wczytuje przez `ctr -n k8s.io images import`. Potem sprawdza `crictl images`.

**Po co:** `pnpm start` działa tak samo na Windows, macOS i Linuksie. Błędne wczytanie wychodzi od razu, a nie jako `ImagePullBackOff`.

**Skutki:** start trwa trochę dłużej, bo obrazy są kopiowane w całości.
