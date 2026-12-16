# 0013. Widget Angulara dostaje konfigurację przez `InjectionToken`

**Status:** przyjęta, 2026-12

**Kontekst:** widget-kit montuje komponent przez `createComponent`, bez szablonu hosta. Sygnałowe `input()` działają wtedy tylko z kompilacją AOT hosta (błąd NG0950).

**Decyzja:**

- Konfiguracja (salon, język, klient API) idzie przez `InjectionToken`.
- `ViewEncapsulation.None`, bo style dodaje widget-kit do shadow root.
- Budowanie przez `@angular/build:application`, potem manifest.

**Po co:** jedna funkcja `mount` dla wszystkich frameworków, bez wyjątków dla Angulara.

**Skutki:** zmiana atrybutu `business` lub `lang` montuje komponent od nowa zamiast aktualizować input.
