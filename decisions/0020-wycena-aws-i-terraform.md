# 0020. Wycena AWS z Price List API, Terraform opisany, nie napisany

**Status:** przyjęta, 2026-12

**Kontekst:** AWS Pricing Calculator to aplikacja w przeglądarce, a zapis kosztorysu tworzy publiczny link. Terraformu nie ma na liście narzędzi do pobrania.

**Decyzja:** ceny w `docs/aws.md` pochodzą z Price List API, z linkiem i datą. Infrastruktura w `infra/aws` jest opisana, ale nie napisana.

**Po co:** nic nie jest publikowane, a każda liczba ma źródło. Nie ma kodu, którego nie dało się choćby sprawdzić `terraform validate`.

**Skutki:** przed etapem 1 na AWS trzeba napisać Terraform i przepisać pozycje do kalkulatora.
