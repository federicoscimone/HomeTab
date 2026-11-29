import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OIDC_ERRORS, oidcAccessError, oidcConfig, oidcEmail, passwordLoginEnabled, resolveOidcUser,
} from '../lib/auth/oidc.js';

// Solo valori fittizi: example.com è riservato alla documentazione (RFC 2606).
const OIDC_ENV = {
  OIDC_ISSUER: 'https://sso.example.com/application/o/hometab/',
  OIDC_CLIENT_ID: 'client-id-di-prova',
  OIDC_CLIENT_SECRET: 'segreto-di-prova',
  OIDC_PROVIDER_NAME: 'Authentik',
};

const users = [
  { _id: 'u1', email: 'anna@example.com', role: 'admin', active: true },
  { _id: 'u2', email: 'bruno@example.com', role: 'viewer', active: false },
];
const findUser = async (email) => users.find((u) => u.email === email) ?? null;

test('senza variabili OIDC l\'accesso con provider è spento e la password resta accesa', () => {
  assert.equal(oidcConfig({}), null);
  assert.equal(passwordLoginEnabled({}), true);
});

test('servono issuer, client id e client secret: una variabile mancante spegne l\'OIDC', () => {
  for (const key of ['OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET']) {
    assert.equal(oidcConfig({ ...OIDC_ENV, [key]: '' }), null, key);
  }
});

test('la discovery si ricava dall\'issuer, con o senza la barra finale', () => {
  const expected = 'https://sso.example.com/application/o/hometab/.well-known/openid-configuration';
  assert.equal(oidcConfig(OIDC_ENV).wellKnown, expected);
  assert.equal(oidcConfig({ ...OIDC_ENV, OIDC_ISSUER: 'https://sso.example.com/application/o/hometab' }).wellKnown, expected);
});

test('il nome sul pulsante è configurabile, con un valore di riserva', () => {
  assert.equal(oidcConfig(OIDC_ENV).name, 'Authentik');
  assert.equal(oidcConfig({ ...OIDC_ENV, OIDC_PROVIDER_NAME: '' }).name, 'SSO');
});

test('con l\'OIDC configurato la password è spenta, e si riaccende con PASSWORD_LOGIN_ENABLED', () => {
  assert.equal(passwordLoginEnabled(OIDC_ENV), false);
  assert.equal(passwordLoginEnabled({ ...OIDC_ENV, PASSWORD_LOGIN_ENABLED: 'true' }), true);
  assert.equal(passwordLoginEnabled({ ...OIDC_ENV, PASSWORD_LOGIN_ENABLED: 'TRUE' }), true);
  assert.equal(passwordLoginEnabled({ ...OIDC_ENV, PASSWORD_LOGIN_ENABLED: 'false' }), false);
  assert.equal(passwordLoginEnabled({ ...OIDC_ENV, PASSWORD_LOGIN_ENABLED: '1' }), false);
});

test('la demo resta com\'è: niente OIDC e password accesa anche con le variabili impostate', () => {
  const demo = { ...OIDC_ENV, DEMO_MODE: 'true' };
  assert.equal(oidcConfig(demo), null);
  assert.equal(passwordLoginEnabled(demo), true);
  assert.equal(passwordLoginEnabled({ DEMO_MODE: 'true' }), true);
});

test('un\'email verificata si associa all\'utente HomeTab esistente, senza badare alle maiuscole', async () => {
  const result = await resolveOidcUser({ email: 'Anna@Example.com', email_verified: true }, findUser, OIDC_ENV);
  assert.equal(result.user?._id, 'u1');
  // Il ruolo è quello salvato in HomeTab, non un claim del provider.
  assert.equal(result.user.role, 'admin');
});

test('email_verified come stringa "true" vale come verificata', () => {
  assert.deepEqual(oidcEmail({ email: 'anna@example.com', email_verified: 'true' }, OIDC_ENV), { email: 'anna@example.com' });
});

test('un\'email sconosciuta non entra e nessun utente viene creato', async () => {
  const before = users.length;
  const result = await resolveOidcUser({ email: 'sconosciuto@example.com', email_verified: true }, findUser, OIDC_ENV);
  assert.deepEqual(result, { error: OIDC_ERRORS.unknownUser });
  assert.equal(users.length, before);
});

test('un utente disattivato non entra', async () => {
  const result = await resolveOidcUser({ email: 'bruno@example.com', email_verified: true }, findUser, OIDC_ENV);
  assert.deepEqual(result, { error: OIDC_ERRORS.disabledUser });
  assert.equal(oidcAccessError({ active: true }), null);
  assert.equal(oidcAccessError(null), OIDC_ERRORS.unknownUser);
});

test('un\'email non verificata non entra, salvo provider dichiarato fidato', async () => {
  const profile = { email: 'anna@example.com', email_verified: false };
  assert.deepEqual(await resolveOidcUser(profile, findUser, OIDC_ENV), { error: OIDC_ERRORS.unverifiedEmail });
  assert.deepEqual(await resolveOidcUser({ email: 'anna@example.com' }, findUser, OIDC_ENV), { error: OIDC_ERRORS.unverifiedEmail });
  const trusted = { ...OIDC_ENV, OIDC_ALLOW_UNVERIFIED_EMAIL: 'true' };
  assert.equal((await resolveOidcUser(profile, findUser, trusted)).user?._id, 'u1');
});

test('senza claim email non si entra nemmeno con il provider fidato', async () => {
  const trusted = { ...OIDC_ENV, OIDC_ALLOW_UNVERIFIED_EMAIL: 'true' };
  let searched = false;
  const result = await resolveOidcUser({ sub: 'abc' }, async () => { searched = true; return users[0]; }, trusted);
  assert.deepEqual(result, { error: OIDC_ERRORS.unverifiedEmail });
  assert.equal(searched, false);
});
