import { connection } from 'next/server';
import { oidcConfig, passwordLoginEnabled, OIDC_PROVIDER_ID } from '@/lib/auth/oidc';
import LoginForm from './LoginForm';

/**
 * La configurazione dell'accesso (provider OIDC, password accesa o spenta) arriva da variabili
 * d'ambiente lette lato server a ogni richiesta: connection() impedisce che la pagina venga
 * generata una volta sola durante la build, con i valori dell'ambiente di build.
 */
export default async function LoginPage() {
  await connection();
  const oidc = oidcConfig();
  return (
    <LoginForm
      oidc={oidc ? { id: OIDC_PROVIDER_ID, name: oidc.name } : null}
      passwordEnabled={passwordLoginEnabled()}
    />
  );
}
