# Single sign-on with OpenID Connect

[Versione italiana](#accesso-unico-con-openid-connect) più sotto.

HomeTab can delegate sign-in to an OpenID Connect provider (Authentik, Keycloak, Zitadel, …).
The provider proves who the person is, including its own two-factor authentication; HomeTab still
decides who may enter and with which role.

## How it works

- The provider's `email` claim is matched to an **existing** HomeTab user (case-insensitive).
  Users are never created automatically: an administrator creates them in Settings → Users, as
  today. An unknown email or a deactivated user is refused with a clear message on the login page.
- Roles (admin, editor, viewer), deactivation and session revocation stay in HomeTab, exactly as
  with password sign-in. Groups or roles sent by the provider are ignored.
- HomeTab's own two-step verification (code via Telegram or email) applies only to password
  sign-in: with OIDC the second factor is the provider's job.
- When OIDC is configured, **password sign-in is turned off** (form, password recovery and the
  sign-in API). It can be turned back on in an emergency, for example when the provider is down,
  with `PASSWORD_LOGIN_ENABLED=true`. A temporary password set by an administrator does not have
  to be changed while password sign-in is off.
- With `DEMO_MODE=true` OIDC is always off, even if the variables are set: the public demo keeps
  working with its public demo accounts.

## Verified email

Matching by email is safe only if users cannot set someone else's address on the provider. By
default HomeTab therefore requires `email_verified: true` in the claims.

Some providers do not send it as `true` (Authentik, since version 2025.10, sends `false` by
default). Two options:

1. **Recommended**: make the provider send a verified email — in Authentik, an email
   verification flow, or a custom `email` scope mapping — and make sure users cannot change their
   own email.
2. Declare the provider trusted with `OIDC_ALLOW_UNVERIFIED_EMAIL=true`, only if **only
   administrators** can set users' emails on the provider (in Authentik: System → Settings,
   "Allow users to change email" off).

## Provider setup (Authentik example)

1. Applications → Providers → Create → **OAuth2/OpenID Provider**:
   - client type **Confidential**;
   - redirect URI (strict): `https://hometab.example.com/api/auth/callback/authentik`;
   - signing key: any certificate (RS256);
   - scopes: `openid`, `profile`, `email`.
2. Applications → Create, with the provider above; bind the groups or users allowed in.
3. Copy the **issuer** (shown on the provider page, for example
   `https://sso.example.com/application/o/hometab/`), the client ID and the client secret.

The callback path is always `/api/auth/callback/authentik`, whatever the provider: `authentik`
is only HomeTab's internal name for the OIDC provider.

## HomeTab variables

| Variable | Required | Meaning |
| --- | --- | --- |
| `OIDC_ISSUER` | yes | Issuer URL; the configuration is discovered from `<issuer>/.well-known/openid-configuration` |
| `OIDC_CLIENT_ID` | yes | Client ID |
| `OIDC_CLIENT_SECRET` | yes | Client secret (keep it out of Git: `.env` or the stack's variables) |
| `OIDC_PROVIDER_NAME` | no | Name on the button, "Sign in with …" (default `SSO`) |
| `PASSWORD_LOGIN_ENABLED` | no | `true` turns password sign-in back on while OIDC is configured |
| `OIDC_ALLOW_UNVERIFIED_EMAIL` | no | `true` accepts an email without `email_verified` (see above) |

`NEXTAUTH_URL` must be the public URL of the app (`https://hometab.example.com`): it builds the
redirect URI sent to the provider, which must match the registered one exactly.

OIDC is on only when issuer, client ID and client secret are all set. The variables are read on
the server at startup: restart the container after changing them.

## Troubleshooting

- *"Your account is not linked to any HomeTab user"*: the email on the provider differs from the
  one of the HomeTab user. Change one of the two so they match.
- *"did not supply a verified email"*: see [Verified email](#verified-email).
- *"Signing in with the provider failed"*: usually a redirect URI mismatch, a wrong client secret,
  or the app cannot reach the issuer. The container log has the details.
- Locked out (provider unreachable): set `PASSWORD_LOGIN_ENABLED=true`, restart, sign in with the
  password; remove it once the provider is back.

---

# Accesso unico con OpenID Connect

HomeTab può affidare l'accesso a un provider OpenID Connect (Authentik, Keycloak, Zitadel, …).
Il provider verifica chi è la persona, compresa la sua verifica in due passaggi; chi può entrare e
con quale ruolo lo decide sempre HomeTab.

## Come funziona

- Il claim `email` del provider si associa a un utente HomeTab **già esistente** (senza badare alle
  maiuscole). Nessun utente viene creato da solo: li crea un amministratore da Impostazioni →
  Utenti, come oggi. Un'email sconosciuta o un utente disattivato vengono rifiutati con un
  messaggio chiaro nella pagina di login.
- Ruoli (admin, editor, viewer), disattivazione e revoca delle sessioni restano in HomeTab, come
  per il login con password. Gruppi o ruoli inviati dal provider vengono ignorati.
- La verifica in due passaggi di HomeTab (codice su Telegram o via email) vale solo per il login
  con password: con l'OIDC il secondo fattore è compito del provider.
- Con l'OIDC configurato **il login con password è spento** (form, recupero della password e API
  di accesso). In emergenza, per esempio con il provider irraggiungibile, si riaccende con
  `PASSWORD_LOGIN_ENABLED=true`. Una password provvisoria assegnata da un amministratore non va
  cambiata finché il login con password è spento.
- Con `DEMO_MODE=true` l'OIDC è sempre spento, anche con le variabili impostate: la demo pubblica
  continua a funzionare con i suoi account dimostrativi.

## Email verificata

Associare per email è sicuro solo se sul provider gli utenti non possono scriversi l'indirizzo di
qualcun altro. Per questo HomeTab chiede di default `email_verified: true` nei claim.

Alcuni provider non lo mandano `true` (Authentik, dalla versione 2025.10, lo manda `false` di
default). Due strade:

1. **Consigliata**: far inviare al provider un'email verificata — in Authentik un flusso di
   verifica dell'email o uno scope mapping `email` personalizzato — e assicurarsi che gli utenti
   non possano cambiare la propria email.
2. Dichiarare fidato il provider con `OIDC_ALLOW_UNVERIFIED_EMAIL=true`, solo se sul provider le
   email degli utenti le imposta **soltanto l'amministratore** (in Authentik: System → Settings,
   "Allow users to change email" spento).

## Configurazione del provider (esempio Authentik)

1. Applications → Providers → Create → **OAuth2/OpenID Provider**:
   - client type **Confidential**;
   - redirect URI (strict): `https://hometab.example.com/api/auth/callback/authentik`;
   - signing key: un certificato qualsiasi (RS256);
   - scope: `openid`, `profile`, `email`.
2. Applications → Create, con il provider appena creato; collegare i gruppi o gli utenti ammessi.
3. Copiare l'**issuer** (indicato nella pagina del provider, per esempio
   `https://sso.example.com/application/o/hometab/`), il client ID e il client secret.

Il percorso del callback è sempre `/api/auth/callback/authentik`, qualunque sia il provider:
`authentik` è solo il nome interno con cui HomeTab chiama il provider OIDC.

## Variabili di HomeTab

| Variabile | Obbligatoria | Significato |
| --- | --- | --- |
| `OIDC_ISSUER` | sì | URL dell'issuer; la configurazione si legge da `<issuer>/.well-known/openid-configuration` |
| `OIDC_CLIENT_ID` | sì | Client ID |
| `OIDC_CLIENT_SECRET` | sì | Client secret (fuori da Git: `.env` o variabili dello stack) |
| `OIDC_PROVIDER_NAME` | no | Nome sul pulsante "Entra con …" (default `SSO`) |
| `PASSWORD_LOGIN_ENABLED` | no | `true` riaccende il login con password con l'OIDC configurato |
| `OIDC_ALLOW_UNVERIFIED_EMAIL` | no | `true` accetta un'email senza `email_verified` (vedi sopra) |

`NEXTAUTH_URL` deve essere l'indirizzo pubblico dell'app (`https://hometab.example.com`): da lì
nasce il redirect URI inviato al provider, che deve coincidere esattamente con quello registrato.

L'OIDC è attivo solo se issuer, client ID e client secret sono tutti impostati. Le variabili si
leggono lato server all'avvio: dopo averle cambiate va riavviato il container.

## Problemi comuni

- *"Il tuo account non è collegato a nessun utente di HomeTab"*: l'email sul provider è diversa da
  quella dell'utente HomeTab. Cambiare una delle due perché coincidano.
- *"non ha fornito un'email verificata"*: vedi [Email verificata](#email-verificata).
- *"Accesso con il provider non riuscito"*: di solito redirect URI diverso, client secret
  sbagliato, oppure l'app non raggiunge l'issuer. I dettagli sono nel log del container.
- Chiusi fuori (provider irraggiungibile): impostare `PASSWORD_LOGIN_ENABLED=true`, riavviare,
  entrare con la password; toglierla quando il provider torna disponibile.
