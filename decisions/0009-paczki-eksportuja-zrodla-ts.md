# 0009. Wewnętrzne paczki eksportują źródła `.ts`

**Status:** przyjęta, 2026-12

**Kontekst:** Node 26 uruchamia `.ts` wprost, a każda aplikacja i tak ma swój bundler (Next, Nuxt, Vite, Angular CLI).

**Decyzja:** `packages/*` eksportują pliki `.ts` bez kroku budowania. Importy względne mają rozszerzenie `.ts` (`allowImportingTsExtensions`). Next dostaje je przez `transpilePackages`.

**Po co:** zmiana w kontraktach jest od razu widoczna w API, widgetach i skryptach. Nie ma folderów `dist` do pilnowania ani watcherów.

**Odrzucone:** budowanie paczek do `dist` przez `tsc`. Dawałoby to drugi krok w `pnpm dev` i ryzyko nieaktualnego `dist`.

**Skutki:** Node nie usuwa typów z plików w `node_modules`. Dlatego obraz `dev-idp` przenosi pakiety workspace poza `node_modules` (patrz `infra/docker/Dockerfile`).
