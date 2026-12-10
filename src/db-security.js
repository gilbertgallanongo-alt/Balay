// RSA key retrieval is an explicit local-development exception only.
// Remote/production connections should use verified TLS or a trusted pinned key.
export function localDatabaseSecurity(env = process.env) {
  if (env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== 'true') return {};
  if (env.NODE_ENV === 'production' || !['127.0.0.1', '::1'].includes(env.DB_HOST)) {
    throw Error('Public-key retrieval is allowed only for local development on a loopback address.');
  }
  return { allowPublicKeyRetrieval: true };
}
