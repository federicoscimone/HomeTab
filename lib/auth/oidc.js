/**
 * @fileoverview Accesso con un provider OpenID Connect (Authentik, Keycloak, …): regole senza
 * database, così si provano con node --test.
 * @module lib/auth/oidc
 *
 * Il provider dice solo chi è la persona (la sua email); chi può entrare e con quale ruolo lo
 * decide HomeTab, come per il login con password: l'email si associa a un utente già creato da un
 * amministratore, e nessun utente nasce da solo al primo accesso. Un account del provider senza
 * utente HomeTab corrispondente resta fuori.
 *
 * Tutto si configura con variabili d'ambiente lette lato server all'avvio: nulla è fisso nel
 * codice, così il provider o il suo dominio possono cambiare senza una nuova versione.
 */

/** Id del provider in NextAuth: il callback da registrare sul provider è /api/auth/callback/<id>. */
export const OIDC_PROVIDER_ID = 'authentik';

/** Codici di errore passati alla pagina di login (?error=…) e tradotti lì. */
export const OIDC_ERRORS = Object.freeze({
  unverifiedEmail: 'OidcUnverifiedEmail',
  unknownUser: 'OidcUnknownUser',
  disabledUser: 'OidcDisabledUser',
});

/** Errore di authorize() quando il login con password è spento (vedi passwordLoginEnabled). */
export const PASSWORD_LOGIN_DISABLED = 'PasswordLoginDisabled';

const isTrue = (value) => String(value ?? '').trim().toLowerCase() === 'true';
const clean = (value) => String(value ?? '').trim();

/**
 * Configurazione del provider, o null se l'accesso OIDC è spento. Serve che ci siano issuer,
 * client id e client secret; il nome sul pulsante è facoltativo. Nella demo pubblica l'OIDC è
 * sempre spento, anche con le variabili impostate per errore: le credenziali sono pubbliche e la
 * vetrina deve funzionare con quelle.
 *
 * @param {Record<string, string|undefined>} [env]
 * @returns {{ issuer: string, wellKnown: string, clientId: string, clientSecret: string, name: string }|null}
 */
export function oidcConfig(env = process.env) {
  if (isTrue(env.DEMO_MODE)) return null;
  const issuer = clean(env.OIDC_ISSUER);
  const clientId = clean(env.OIDC_CLIENT_ID);
  const clientSecret = clean(env.OIDC_CLIENT_SECRET);
  if (!issuer || !clientId || !clientSecret) return null;
  return {
    issuer,
    // L'issuer di Authentik finisce con "/", quello di altri provider no: si toglie prima di
    // aggiungere il percorso standard, per non ottenere "//.well-known".
    wellKnown: `${issuer.replace(/\/+$/, '')}/.well-known/openid-configuration`,
    clientId,
    clientSecret,
    name: clean(env.OIDC_PROVIDER_NAME) || 'SSO',
  };
}

/**
 * Se si può entrare con email e password. Con l'OIDC configurato il login con password è spento:
 * la verifica in due passaggi la fa il provider, e lasciare aperta la password vorrebbe dire
 * lasciare una porta che la aggira. In emergenza (provider irraggiungibile) si riaccende con
 * PASSWORD_LOGIN_ENABLED=true, senza toccare le altre variabili.
 *
 * @param {Record<string, string|undefined>} [env]
 */
export function passwordLoginEnabled(env = process.env) {
  if (!oidcConfig(env)) return true;
  return isTrue(env.PASSWORD_LOGIN_ENABLED);
}

/**
 * Email con cui cercare l'utente HomeTab, presa dai claim del provider.
 *
 * Il claim `email` da solo non basta: su molti provider l'utente può scriversi l'indirizzo che
 * vuole nel proprio profilo, e associando per email chiunque potrebbe entrare come un altro
 * (anche come amministratore). Per questo serve `email_verified: true`. Se sul provider le email
 * le gestisce solo l'amministratore e il provider non manda il claim verificato (Authentik dalla
 * 2025.10 lo manda false di default), si può dichiarare fidato il provider con
 * OIDC_ALLOW_UNVERIFIED_EMAIL=true: è una scelta consapevole, non il comportamento di default.
 *
 * @param {{ email?: unknown, email_verified?: unknown }|null|undefined} profile - Claim dell'id token / userinfo.
 * @param {Record<string, string|undefined>} [env]
 * @returns {{ email: string }|{ error: string }}
 */
export function oidcEmail(profile, env = process.env) {
  const email = typeof profile?.email === 'string' ? profile.email.trim().toLowerCase() : '';
  if (!email) return { error: OIDC_ERRORS.unverifiedEmail };
  // Alcuni provider mandano il claim come stringa "true".
  const verified = profile.email_verified === true || profile.email_verified === 'true';
  if (!verified && !isTrue(env.OIDC_ALLOW_UNVERIFIED_EMAIL)) return { error: OIDC_ERRORS.unverifiedEmail };
  return { email };
}

/**
 * Se l'utente HomeTab trovato per email può entrare.
 *
 * @param {{ active?: boolean }|null|undefined} user
 * @returns {string|null} Codice di errore, o null se l'accesso è consentito.
 */
export function oidcAccessError(user) {
  if (!user) return OIDC_ERRORS.unknownUser;
  if (user.active === false) return OIDC_ERRORS.disabledUser;
  return null;
}

/**
 * Dall'identità del provider all'utente HomeTab: email verificata, utente esistente e attivo.
 * La ricerca è passata dall'esterno (in produzione una query su User), così la regola si prova
 * senza database.
 *
 * @template U
 * @param {object|null|undefined} profile - Claim del provider.
 * @param {(email: string) => Promise<U|null>} findUserByEmail
 * @param {Record<string, string|undefined>} [env]
 * @returns {Promise<{ user: U }|{ error: string }>}
 */
export async function resolveOidcUser(profile, findUserByEmail, env = process.env) {
  const claim = oidcEmail(profile, env);
  if ('error' in claim) return claim;
  const user = await findUserByEmail(claim.email);
  const error = oidcAccessError(user);
  return error ? { error } : { user };
}
