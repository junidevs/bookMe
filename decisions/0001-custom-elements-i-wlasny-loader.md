# 0001. Custom elements i własny loader zamiast Module Federation

**Status:** przyjęta, 2026-12

**Kontekst:** widgety mają działać na stronach salonów, które nie mają bundlera ani naszego frameworka.

**Decyzja:** każdy moduł to custom element z shadow DOM, zbudowany do jednego pliku z wersją w ścieżce (`/mfe/<moduł>/v1/<wersja>/index.js`). `modules/loader` czyta `manifest.json`, pobiera plik, gdy element zbliża się do ekranu, i uruchamia go tylko przy zgodnej sumie SRI.

**Skutki:** jeden `<script>` na cudzej stronie wystarcza. Każdy moduł ma własny framework i wdrożenie. Stare wersje muszą zostać na serwerze (S3), żeby otwarte strony działały. Moduły nie dzielą zależności, więc każdy niesie swój framework.
