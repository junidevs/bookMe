# bookMe na AWS

Plan przeniesienia bookMe z lokalnego k3d na AWS. Aplikacja, obrazy i manifesty zostają te same; wymieniamy tylko to, co lokalnie udaje produkcję. Region: Frankfurt (`eu-central-1`), bo zakładamy klientów z Polski.

Stan na **16 grudnia 2026**. Nic z tego nie zostało wdrożone ani uruchomione na AWS: to opis i wycena, nie sprawdzona konfiguracja.

## Architektura

```
przeglądarka ──► CloudFront (plan Free) ──► S3: /mfe/<moduł>/v1/<wersja>/index.js, manifest.json
     │
     └──► ALB (ACM, TLS 1.3 + ML-KEM, AWS WAF) ──► EKS Auto Mode, namespace bookme
                                                   ├─ web (Next)     ──► api
                                                   ├─ panel (nginx)
                                                   └─ api (NestJS)   ──► RDS for PostgreSQL 18 (Multi-AZ, KMS)
                                                                     └──► Cognito (OIDC)
GitHub Actions ──OIDC──► rola IAM ──► ECR, S3, kubectl apply -k infra/k8s/aws
```

| Dziś lokalnie             | Na AWS                                   | Po co                                                                                  |
| ------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------- |
| moduły w nginx            | S3 i CloudFront                          | stare wersje zostają w S3, więc wdrożenie nie psuje otwartych stron ani cudzych witryn |
| k3d                       | EKS Auto Mode i nakładka `infra/k8s/aws` | te same manifesty, węzłami zarządza AWS                                                |
| Traefik                   | Application Load Balancer                | ruch w dwóch strefach, certyfikat z ACM                                                |
| Postgres w klastrze       | RDS for PostgreSQL 18, Multi-AZ          | kopie, PITR, przełączenie po awarii                                                    |
| `dev-idp`                 | Cognito (lub inny dostawca OIDC)         | zmiana tylko w zmiennych `OIDC_*`                                                      |
| sekrety w manifeście      | Secrets Manager                          | rotacja i dziennik dostępu                                                             |
| limit żądań w API         | AWS WAF przed ALB, limit w API zostaje   | odcina zalew żądań, zanim dotrze do podów                                              |
| `kubectl apply` z laptopa | GitHub Actions przez OIDC                | żadnych stałych kluczy AWS                                                             |

### Co się zmienia w repo

- **`infra/k8s/aws`**: nakładka na `infra/k8s/production`. Zastępuje ingress Traefika ingressem ALB (`ingressClassName: alb`, adnotacje `alb.ingress.kubernetes.io/certificate-arn`, `ssl-policy`, `wafv2-acl-arn`), usuwa `tls.yaml` (TLS kończy się na ALB, certyfikat z ACM), usuwa Postgresa (jest RDS) i wskazuje obrazy w ECR. NetworkPolicy z `production` zostają, z zakresami podsieci ALB i RDS.
- **`infra/aws`**: Terraform dla VPC (dwie strefy, podsieci publiczne i prywatne), EKS Auto Mode, RDS, S3 i CloudFront, WAF, Cognito, Secrets Manager, KMS, ECR, Route 53 i ról IAM dla GitHuba. Jeszcze nie napisany: Terraform nie jest na liście narzędzi, które wolno mi pobrać, więc nie dałoby się go sprawdzić nawet `terraform validate`.
- **Sekrety**: External Secrets Operator albo Secrets Store CSI Driver czyta `DATABASE_URL`, `OIDC_CLIENT_SECRET` i `BACKUP_KEY` z Secrets Managera; w repo zostają tylko nazwy sekretów.
- **`TRUST_PROXY`**: zakresy podsieci publicznych, w których stoi ALB (np. `10.0.0.0/24,10.0.1.0/24`). Nigdy liczba przeskoków (patrz `docs/security-audit.md`, P0).

Ochrona przed podwójną rezerwacją wymaga `btree_gist`. [Jest na liście rozszerzeń RDS for PostgreSQL 18](https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-extensions.html), w wersji 1.8 dla wersji 18.1 do 18.7 (sprawdzone 16.12.2026).

## Etapy

| Etap               | Co działa                                                                                          | Kiedy warto                                    |
| ------------------ | -------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 0. Lokalnie        | k3d na laptopie (`pnpm start`)                                                                     | teraz                                          |
| 1. Pierwszy klient | jeden EC2 z k3s i nakładką `production`, RDS Single-AZ, moduły na CloudFront                       | gdy ktoś naprawdę rezerwuje                    |
| 2. Bez przestojów  | EKS Auto Mode w dwóch strefach, RDS Multi-AZ, ALB i WAF, wdrożenia z GitHuba                       | gdy godzina awarii kosztuje więcej niż klaster |
| 3. Wiele zespołów  | środowisko na każdy PR, autoskalowanie, osobne konta AWS (dev, prod, logi) przez AWS Organizations | gdy moduły rozwija kilka zespołów              |

W etapie 1 TLS kończy się na Traefiku z k3s, z `TLSOption` i cert-managerem z `infra/k8s/production` (sprawdzone lokalnie w P2). Obrazy powstają wtedy także dla `linux/arm64` (Graviton): `PLATFORMS=linux/amd64,linux/arm64 docker buildx bake -f infra/docker/docker-bake.hcl`, a workflow `release` robi to sam ([decyzja 0023](../decisions/0023-obrazy-arm64-graviton.md)). Sprawdzone lokalnie pod emulacją QEMU: obrazy arm64 API i strony uruchomiły się, API odczytało salon z Postgresa, a strona wyrenderowała kartę rezerwacji. Na prawdziwym Gravitonie nie były uruchamiane. Gdyby coś zawiodło, zamiennikiem jest `t3.medium` za 0,048 USD/h.

Nie proponuję App Runnera: AWS [zamknął go dla nowych klientów](https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html) i kieruje do ECS Express Mode.

## Koszty

### Skąd ceny

Wszystkie ceny pochodzą z publicznego [AWS Price List API](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/index.json), czyli tych samych danych, których używa AWS Pricing Calculator. Region to `eu-central-1`, ceny w USD, na żądanie, bez podatku. Pliki pobrałem 16.12.2026. Kalkulatora nie użyłem, bo to interaktywna aplikacja (więcej w pytaniu 1).

| Usługa             | Cennik                                                                                              | Plik z cenami (data publikacji)                                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| EC2, EBS, NAT      | [aws.amazon.com/ec2/pricing/on-demand](https://aws.amazon.com/ec2/pricing/on-demand/)               | [AmazonEC2](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonEC2/current/eu-central-1/index.json) (14.12.2026)                 |
| EKS, Auto Mode     | [aws.amazon.com/eks/pricing](https://aws.amazon.com/eks/pricing/)                                   | [AmazonEKS](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonEKS/current/eu-central-1/index.json) (15.12.2026)                 |
| RDS for PostgreSQL | [aws.amazon.com/rds/postgresql/pricing](https://aws.amazon.com/rds/postgresql/pricing/)             | [AmazonRDS](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/eu-central-1/index.json) (15.12.2026)                 |
| ALB                | [aws.amazon.com/elasticloadbalancing/pricing](https://aws.amazon.com/elasticloadbalancing/pricing/) | [AWSELB](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSELB/current/eu-central-1/index.json) (10.12.2026)                       |
| Publiczne IPv4     | [aws.amazon.com/vpc/pricing](https://aws.amazon.com/vpc/pricing/)                                   | [AmazonVPC](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonVPC/current/eu-central-1/index.json) (14.12.2026)                 |
| WAF                | [aws.amazon.com/waf/pricing](https://aws.amazon.com/waf/pricing/)                                   | [awswaf](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/awswaf/current/eu-central-1/index.json) (03.12.2026)                       |
| CloudFront         | [aws.amazon.com/cloudfront/pricing](https://aws.amazon.com/cloudfront/pricing/)                     | [AmazonCloudFront](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonCloudFront/current/eu-central-1/index.json) (19.10.2026)   |
| S3                 | [aws.amazon.com/s3/pricing](https://aws.amazon.com/s3/pricing/)                                     | [AmazonS3](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonS3/current/eu-central-1/index.json) (14.12.2026)                   |
| Secrets Manager    | [aws.amazon.com/secrets-manager/pricing](https://aws.amazon.com/secrets-manager/pricing/)           | [AWSSecretsManager](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSSecretsManager/current/eu-central-1/index.json) (10.12.2026) |
| KMS                | [aws.amazon.com/kms/pricing](https://aws.amazon.com/kms/pricing/)                                   | [awskms](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/awskms/current/eu-central-1/index.json) (10.12.2026)                       |
| Route 53           | [aws.amazon.com/route53/pricing](https://aws.amazon.com/route53/pricing/)                           | [AmazonRoute53](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRoute53/current/index.json) (10.12.2026)                      |
| ECR                | [aws.amazon.com/ecr/pricing](https://aws.amazon.com/ecr/pricing/)                                   | [AmazonECR](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonECR/current/eu-central-1/index.json) (10.12.2026)                 |
| CloudWatch Logs    | [aws.amazon.com/cloudwatch/pricing](https://aws.amazon.com/cloudwatch/pricing/)                     | [AmazonCloudWatch](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonCloudWatch/current/eu-central-1/index.json) (11.12.2026)   |
| Cognito            | [aws.amazon.com/cognito/pricing](https://aws.amazon.com/cognito/pricing/)                           | [AmazonCognito](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonCognito/current/eu-central-1/index.json) (19.11.2026)         |
| Transfer danych    | [aws.amazon.com/ec2/pricing/on-demand](https://aws.amazon.com/ec2/pricing/on-demand/)               | [AWSDataTransfer](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSDataTransfer/current/eu-central-1/index.json) (10.12.2026)     |

### Ceny jednostkowe, Frankfurt, 16.12.2026

| Pozycja                                                           | Cena (USD)                                                                              |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| EKS, klaster na standardowym wsparciu                             | 0,10 / h (ok. 73 / mies.)                                                               |
| EKS, dopłata za rozszerzone wsparcie (po 14 miesiącach na wersji) | +0,50 / h, razem 0,60 / h                                                               |
| EKS Auto Mode, opłata za t4g.medium / t4g.large / m7g.large       | 0,00461 / 0,00922 / 0,01174 za godzinę węzła                                            |
| EC2 t4g.medium / t4g.large / m7g.large / t3.medium (Linux)        | 0,0384 / 0,0768 / 0,0978 / 0,048 za godzinę                                             |
| EBS gp3                                                           | 0,0952 za GB-miesiąc                                                                    |
| NAT Gateway                                                       | 0,052 / h i 0,052 za przetworzony GB                                                    |
| Publiczny adres IPv4 w użyciu                                     | 0,005 / h                                                                               |
| ALB                                                               | 0,027 / h i 0,008 za LCU-godzinę                                                        |
| RDS PostgreSQL db.t4g.micro / small / medium, Single-AZ           | 0,019 / 0,037 / 0,074 za godzinę                                                        |
| RDS PostgreSQL db.t4g.small / medium / m7g.large, Multi-AZ        | 0,074 / 0,149 / 0,401 za godzinę                                                        |
| RDS gp3, Single-AZ / Multi-AZ                                     | 0,137 / 0,274 za GB-miesiąc                                                             |
| RDS kopie ponad darmowy przydział                                 | 0,103 za GB-miesiąc                                                                     |
| WAF                                                               | 5 za web ACL / mies., 1 za regułę / mies., 0,60 za mln żądań                            |
| CloudFront, plany ryczałtowe                                      | Free 0, Pro 15, Business 200, Premium od 1000 za dystrybucję / mies.                    |
| CloudFront, płatność za użycie (Europa)                           | pierwszy 1 TB i 10 mln żądań bez opłat, potem 0,085 za GB, 0,012 za 10 tys. żądań HTTPS |
| S3 Standard                                                       | 0,0245 za GB-miesiąc                                                                    |
| Secrets Manager                                                   | 0,40 za sekret / mies., 0,05 za 10 tys. wywołań                                         |
| KMS                                                               | 1 za wersję klucza / mies. (płatne pierwsze dwie rotacje)                               |
| Route 53                                                          | 0,50 za strefę / mies.                                                                  |
| ECR                                                               | 0,10 za GB-miesiąc                                                                      |
| CloudWatch Logs                                                   | 0,63 za GB przyjętych logów, 0,0324 za GB-miesiąc przechowywania                        |
| Cognito Essentials / Plus                                         | 10 tys. MAU bez opłat (tylko Essentials), potem 0,015 / 0,020 za MAU                    |
| Transfer z AWS do internetu                                       | 100 GB / mies. bez opłat dla wszystkich usług razem, potem 0,09 za GB                   |

Ceny z planu zgadzają się z dzisiejszymi. EKS kosztuje 0,10 USD/h, a po 14 miesiącach 0,60 USD/h. Opłata Auto Mode we Frankfurcie to 12% ceny węzła: 0,00922 przy t4g.large za 0,0768 USD/h. CloudFront ma plan Free za 0 USD (1 mln żądań, 100 GB, 5 reguł WAF) i Pro za 15 USD (10 mln żądań, 50 TB, 25 reguł). Plany Free i Pro nie obsługują serwerów w prywatnej sieci VPC; potrafi to dopiero plan Business. W planach ryczałtowych [nie ma dopłat za przekroczenie](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/flat-rate-pricing-plan.html). Przy stałym, dużym przekroczeniu AWS może pogorszyć dostarczanie.

### Etap 1: jeden serwer

| Pozycja                                         | USD / mies. |
| ----------------------------------------------- | ----------- |
| EC2 t4g.medium (k3s, wszystkie pody poza bazą)  | 28,03       |
| EBS gp3 30 GB                                   | 2,86        |
| Publiczny adres IPv4 serwera                    | 3,65        |
| RDS db.t4g.small, Single-AZ                     | 27,01       |
| RDS gp3 20 GB                                   | 2,74        |
| RDS kopie: górna granica, 20 GB ponad przydział | 2,06        |
| CloudFront, plan Free (moduły)                  | 0,00        |
| S3 1 GB (moduły, wszystkie wersje)              | 0,02        |
| Secrets Manager, 4 sekrety                      | 1,60        |
| KMS, 1 klucz                                    | 1,00        |
| Route 53, 1 strefa                              | 0,50        |
| ECR, 3 GB obrazów                               | 0,30        |
| CloudWatch Logs, 1 GB                           | 0,66        |
| Cognito Essentials (poniżej 10 tys. MAU)        | 0,00        |
| Transfer do internetu (poniżej 100 GB)          | 0,00        |
| **Razem**                                       | **ok. 70**  |

### Etap 2: bez przestojów

| Pozycja                                  | USD / mies. |
| ---------------------------------------- | ----------- |
| EKS, klaster                             | 73,00       |
| EC2, 2 × t4g.large (po jednym w strefie) | 112,13      |
| EKS Auto Mode, opłata za 2 × t4g.large   | 13,46       |
| EBS gp3, 2 × 20 GB (węzły)               | 3,81        |
| NAT Gateway, 1 sztuka                    | 37,96       |
| NAT, 20 GB przetworzonych                | 1,04        |
| Publiczne IPv4: 2 dla ALB i 1 dla NAT    | 10,95       |
| ALB, godziny                             | 19,71       |
| ALB, średnio 1 LCU                       | 5,84        |
| RDS db.t4g.medium, Multi-AZ              | 108,77      |
| RDS gp3 Multi-AZ, 20 GB                  | 5,48        |
| RDS kopie: górna granica                 | 2,06        |
| WAF: web ACL, 5 reguł, 5 mln żądań       | 13,00       |
| CloudFront, plan Free (moduły)           | 0,00        |
| S3, Secrets Manager, KMS, Route 53, ECR  | 3,42        |
| CloudWatch Logs, 5 GB                    | 3,31        |
| Cognito Essentials (poniżej 10 tys. MAU) | 0,00        |
| **Razem**                                | **ok. 414** |

Założenia, które najbardziej zmieniają wynik:

- **Jeden NAT zamiast dwóch:** awaria jego strefy odcina wyjście do internetu (Cognito, Sentry), ale nie ruch do strony. Drugi NAT to +38 USD.
- **Ruch** do kilku milionów żądań miesięcznie. Przy większym ruchu rosną LCU, WAF, logi i transfer.
- **Bez Savings Plans i instancji zarezerwowanych.** Roczne zobowiązanie zwykle obniża EC2 i RDS, ale tych stawek nie wyceniałem.
- **Dyski węzłów Auto Mode** przyjąłem po 20 GB; nie sprawdzałem, ile Auto Mode przydziela domyślnie.

## Odpowiedzi na otwarte pytania

### 1. Ile miesięcznie kosztują etapy 1 i 2 we Frankfurcie według AWS Pricing Calculator?

**Etap 1 ok. 70 USD, etap 2 ok. 414 USD miesięcznie** (rozbicie wyżej). Policzone z AWS Price List API, z którego korzysta też kalkulator, ale nie w samym kalkulatorze. Kalkulator to aplikacja w przeglądarce: zapisany kosztorys dostaje publiczny link, a nie wolno mi niczego publikować. Żeby mieć oficjalny kosztorys, wpisz pozycje z tabel na [calculator.aws](https://calculator.aws/), region EU (Frankfurt). Różnice powinny wyjść tylko z zaokrągleń i z pozycji, których kalkulator nie liczy domyślnie (publiczne IPv4, kopie RDS).

### 2. Czy tani plan CloudFront pozwala ograniczyć liczbę żądań z jednego adresu IP?

**Tak, według [opisu planów](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/flat-rate-pricing-plan.html) (16.12.2026).** Plany Free i Pro mają „IP-based rate limiting”, które blokuje adres po przekroczeniu ustawionej liczby żądań w oknie 5 minut. Dokumentacja nie mówi, czy to pełna reguła rate-based AWS WAF z jej opcjami: okna 1, 2, 5 lub 10 minut, minimum 10 żądań i liczenie po nagłówku. To trzeba sprawdzić w konsoli po założeniu planu.

Dla bookMe ma to małe znaczenie. CloudFront serwuje tylko statyczne moduły z S3. API, logowanie i rezerwacje idą przez ALB z regionalnym WAF, gdzie [reguła rate-based](https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-statement-type-rate-based-high-level-settings.html) ma pełne opcje. Stąd druga połowa odpowiedzi: plan Free nie obsługuje serwerów w prywatnej sieci VPC, więc strony i API nie dałoby się ukryć za nim. Do tego potrzebny jest plan Business za 200 USD.

Proponowane reguły WAF na ALB:

1. Limit 300 żądań na 5 minut na adres dla `/api/`.
2. Limit 20 na 5 minut na adres dla `POST /api/v1/businesses/*/bookings` i `/api/auth/`.
3. `AWSManagedRulesCommonRuleSet`.
4. `AWSManagedRulesKnownBadInputsRuleSet`.
5. `AWSManagedRulesAmazonIpReputationList`.

Limit w API (`@nestjs/throttler` z licznikiem w Postgresie) zostaje jako druga linia, także na konto.

### 3. Ile danych wolno stracić po awarii bazy i jak długo może trwać przywracanie?

To decyzja biznesowa. Proponuję takie cele i podaję, na czym się opierają:

|                                | Etap 1 (Single-AZ)                                                                 | Etap 2 (Multi-AZ)                                |
| ------------------------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------ |
| Awaria serwera bazy lub strefy | RPO do 5 min, RTO do 1 h                                                           | RPO 0 dla zatwierdzonych transakcji, RTO 1–2 min |
| Błąd człowieka, zła migracja   | RPO do 5 min (PITR), RTO do 1 h                                                    | to samo                                          |
| Utrata regionu                 | poza zakresem (kopia ręczna `pnpm db:backup`, raz na dobę, do S3 w innym regionie) | to samo                                          |

Na czym to stoi:

- **Multi-AZ:** RDS [utrzymuje synchroniczną kopię w innej strefie](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html), a [przełączenie trwa zwykle 60–120 sekund](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.Failover.html), dłużej przy dużych transakcjach. RPO 0 wnioskuję z replikacji synchronicznej; strona nie podaje tego wprost. API przetrwa przełączenie: ma timeouty na połączeniach, a pula łączy się od nowa.
- **PITR:** RDS [wysyła log transakcji do S3 co 5 minut](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html). Odtworzenie tworzy nową instancję, a potem trzeba przepiąć `DATABASE_URL` przez Secrets Manager i zrestartować API. AWS nie podaje czasu odtworzenia, więc 1 h to cel do sprawdzenia próbą, nie fakt.
- **Retencja:** [od 0 do 35 dni](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_WorkingWithAutomatedBackups.BackupRetention.html). Proponuję 14 dni.
- **Próba odtworzenia:** raz na kwartał odtworzyć PITR do nowej instancji i uruchomić na niej `pnpm db:backup verify`, który porównuje liczbę wierszy w tabelach.

### 4. Czy Cognito wystarczy, gdy salonów będzie wiele, każdy z kilkoma pracownikami?

**Tak, jedna pula użytkowników wystarczy, bo podział na salony trzyma aplikacja, a nie Cognito.** API wiąże konto (`sub`) z salonem we własnej bazie, a każde zapytanie panelu filtruje po salonie zalogowanego właściciela. Cognito tylko potwierdza tożsamość. Z [opcji wielodostępności Cognito](https://docs.aws.amazon.com/cognito/latest/developerguide/multi-tenant-application-best-practices.html) (pula, klient aplikacji, grupa albo atrybut na salon) żadnej nie potrzebujemy. Pula na salon trafiłaby w [limit 1000 pul na region](https://docs.aws.amazon.com/cognito/latest/developerguide/quotas.html), a grup w jednej puli może być najwyżej 10 tys.

Czego brakuje i co trzeba zrobić:

- **Pracownicy:** zrobione w aplikacji, bez zmian w Cognito ([decyzja 0021](../decisions/0021-zespol-salonu.md)). Właściciel zaprasza pracownika adresem e-mail w panelu. Zaproszenie przyjmuje pierwsze logowanie z potwierdzonym tym adresem. Pracownik widzi agendę i odwołuje wizyty, ale zespołem zarządza tylko właściciel. W Cognito wystarczy, że pula wymaga potwierdzenia adresu e-mail, a atrybut `email_verified` trafia do tokenu.
- **Koszt:** w planie Essentials [10 tys. MAU bez opłat, potem 0,015 USD za MAU](https://aws.amazon.com/cognito/pricing/). Tysiąc salonów po pięć osób to 5000 MAU, czyli 0 USD.
- **Gdy Cognito przestanie wystarczać:** potrzeba logowania firmowego dla sieci salonów (SAML) albo osobnych domen. Federacja SAML i OIDC kosztuje 0,015 USD za MAU powyżej 50. Zmiana dostawcy to tylko zmienne `OIDC_*`.

## Logowanie: Cognito, MFA i passkeys (wymaganie P0)

Aplikacja nie przechowuje haseł; robi to dostawca OIDC. Na produkcji wymagamy od właścicieli MFA albo passkey:

1. Pula użytkowników w **planie Essentials**: [passkeys są we wszystkich planach poza Lite](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-authentication-flow-methods.html), a MFA e-mailem tylko w Essentials i Plus.
2. **MFA enforcement: Require MFA** (`MfaConfiguration: ON`), metody TOTP i e-mail, bez SMS: SMS jest płatny i podatny na przejęcie numeru. [Instrukcja](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-settings-mfa.html). Uwaga z tej strony: MFA nie da się wymusić w puli, która pozwala logować się samym kodem jednorazowym. Logowanie kodem z e-maila zostaje więc wyłączone.
3. **Passkeys:** włączyć, z weryfikacją użytkownika `required`. Passkey z weryfikacją spełnia wymóg MFA jako pierwszy składnik, gdy `FactorConfiguration` to `MULTI_FACTOR_WITH_USER_VERIFICATION`. Dokumentacja nie opisuje, jak wymusić passkey u wszystkich; zostaje wybór między passkey a hasłem z MFA.
4. **Potwierdzony e-mail:** atrybut `email` wymagany i weryfikowany. API przypina salon tylko przy `email_verified: true`.
5. **Klient aplikacji:** poufny (z sekretem), przepływ authorization code, zakresy `openid email`, callback `https://<domena>/api/auth/callback`. Cognito [obsługuje PKCE tylko z S256 i przekazuje `nonce` do ID tokenu](https://docs.aws.amazon.com/cognito/latest/developerguide/authorization-endpoint.html), czyli to, czego używa API. Dokumentacja nie mówi wprost, czy PKCE działa razem z sekretem klienta; sprawdzić przy pierwszej konfiguracji.
6. **Zmienne:** `OIDC_ISSUER=https://cognito-idp.eu-central-1.amazonaws.com/<pool-id>`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` (z Secrets Managera), `OIDC_ID_TOKEN_ALG=RS256`.

## Bezpieczeństwo na AWS

### TLS (P2)

- **ALB:** polityka [`ELBSecurityPolicy-TLS13-1-2-Res-PQ-2025-09`](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/describe-ssl-policies.html), którą AWS zaleca. Daje TLS 1.3 z hybrydową wymianą kluczy ML-KEM, a starszym klientom TLS 1.3 albo 1.2 z klasyczną wymianą. Hybrydowa wymiana działa tylko w TLS 1.3. Uwaga: domyślna polityka w konsoli to właśnie ta, ale w CLI, CloudFormation i CDK domyślna jest stara `ELBSecurityPolicy-2016-08`. W Terraformie trzeba ją więc podać wprost.
- **Certyfikaty:** ACM z walidacją DNS w Route 53 odnawia je sam. Alarm: zdarzenie EventBridge `ACM Certificate Approaching Expiration`. W etapie 1 działa cert-manager i `CronJob` z `infra/k8s/production/tls.yaml`.
- **CloudFront:** certyfikat z ACM w `us-east-1` i minimalna polityka `TLSv1.2_2021`. Czy CloudFront negocjuje ML-KEM z klientem, nie sprawdzałem.

### Dane w spoczynku i klucze (P2)

| Dane                           | Szyfrowanie                | Klucz                                       | Rotacja                                                 |
| ------------------------------ | -------------------------- | ------------------------------------------- | ------------------------------------------------------- |
| RDS i jego kopie               | włączone przy tworzeniu    | KMS, klucz `bookme-data`                    | automatyczna co 365 dni (domyślnie), włączyć ręcznie    |
| S3 (moduły, kopie `db:backup`) | SSE-KMS albo SSE-S3        | `bookme-data` dla kopii, SSE-S3 dla modułów | jw.                                                     |
| Secrets Manager                | zawsze                     | `bookme-data`                               | sekret bazy: rotacja Secrets Managera co 30 dni         |
| EBS węzłów                     | domyślne szyfrowanie konta | klucz AWS                                   | AWS                                                     |
| Plik `pnpm db:backup`          | AES-256-GCM w aplikacji    | `BACKUP_KEY` w Secrets Managerze            | ręcznie raz w roku; stare kopie wymagają starego klucza |

[Szyfrowania RDS nie da się włączyć później](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Overview.Encryption.html) na istniejącej instancji. Trzeba je ustawić przy tworzeniu. [Rotacja klucza KMS](https://docs.aws.amazon.com/kms/latest/developerguide/rotate-keys.html) jest opcjonalna i domyślnie co 365 dni. Płatne są pierwsze dwie rotacje, każda +1 USD miesięcznie.

### Sieć i dostęp

- **NetworkPolicy:** EKS Auto Mode [egzekwuje NetworkPolicy](https://docs.aws.amazon.com/eks/latest/userguide/auto-net-pol.html) po włączeniu kontrolera. Służy do tego ConfigMap `amazon-vpc-cni` w `kube-system` z `enable-network-policy-controller: "true"`. Bez tego polityki z repo nic nie robią. Przy `DefaultDeny` w NodeClass trzeba wprost zezwolić na DNS, co robi już `infra/k8s/base/network-policies.yaml`.
- **RDS:** tylko w podsieciach prywatnych. Security group przyjmuje 5432 wyłącznie z security group podów API (Security Groups for Pods) albo z podsieci węzłów.
- **GitHub Actions:** rola IAM z zaufaniem do `token.actions.githubusercontent.com`, ograniczona do repozytorium i gałęzi `main` (`sub: repo:<org>/bookme:ref:refs/heads/main`). Uprawnienia: push do ECR, zapis do bucketu modułów, dostęp do klastra przez EKS access entry z rolą ograniczoną do namespace `bookme`.
- **Moduły w S3:** pliki `/<moduł>/v1/<wersja>/` są niezmienne (`Cache-Control: immutable`), a `manifest.json` ma krótki cache. Bucket jest prywatny, z dostępem tylko przez CloudFront OAC. Starych wersji się nie kasuje.

### Monitoring (P4, gdy pojawi się ruch)

- Logi podów trafiają do CloudWatch Logs przez Fluent Bit, z retencją 30 dni.
- Alarmy:
  - 5xx na ALB,
  - `TargetResponseTime`,
  - CPU i wolne miejsce RDS,
  - zablokowane żądania WAF,
  - nieudane zadania `CronJob`.
- Tracing (X-Ray, OpenTelemetry) i metryki aplikacji dopiero wtedy, gdy logi z `x-request-id` przestaną wystarczać.

## Co trzeba zrobić ręcznie

- Założyć konto AWS i AWS Organizations, z MFA na koncie root i budżetem z alertem (AWS Budgets).
- Kupić domenę albo przenieść jej DNS do Route 53.
- Napisać i przejrzeć Terraform w `infra/aws`, potem `terraform plan`.
- Skonfigurować Cognito według sekcji „Logowanie” i dodać konto właściciela.
- Wygenerować i zapisać w Secrets Managerze `OIDC_CLIENT_SECRET` i `BACKUP_KEY`.
- Ustawić w GitHubie zmienne z ARN roli i nazwą klastra. Kluczy AWS nie zapisywać.

## Czego nie sprawdziłem

- Żadna z tych konfiguracji nie była uruchomiona na AWS. Nie było konta, a plan zabrania zakładania kont i wdrożeń.
- Ceny pochodzą z plików Price List z 16.12.2026, nie z kalkulatora (pytanie 1).
- Czy reguła IP w planie Free CloudFront to pełna reguła rate-based WAF.
- Domyślny rozmiar dysku węzła w Auto Mode.
- Wielkość darmowego przydziału na kopie RDS: cennik go nie podaje w treści, którą udało się przeczytać, więc w wycenie jest górna granica.
- Czy Cognito przyjmuje PKCE razem z sekretem klienta.
- Obrazy arm64 na prawdziwym Gravitonie (sprawdzone tylko pod QEMU).
- Czy CloudFront negocjuje ML-KEM z przeglądarką.
