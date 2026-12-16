# 0005. Logowanie prowadzi API przez OpenID Connect

**Status:** przyjęta, 2026-12

**Kontekst:** właściciel loguje się do panelu, a aplikacja nie ma przechowywać haseł.

**Decyzja:** API prowadzi przepływ authorization code z PKCE, `state` i `nonce` (`openid-client`). Przeglądarka dostaje tylko ciasteczko `HttpOnly`, `SameSite=Lax`, z prefiksem `__Host-` na HTTPS. W bazie leży skrót sesji, a tokenów OAuth nikt nie zapisuje. Salon przypina się do konta przy pierwszym logowaniu potwierdzonym e-mailem, potem liczy się `sub`. Lokalnie dostawcą jest `apps/dev-idp`, na AWS Cognito.

**Skutki:** zmiana dostawcy to tylko zmienne `OIDC_*`. MFA i passkeys konfiguruje się u dostawcy (`docs/aws.md`).
