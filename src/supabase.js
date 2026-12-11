import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const ready = Boolean(url && anonKey && !url.includes('YOUR_') && !anonKey.includes('YOUR_'));
export const db = ready
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // Supabase returns access_token + refresh_token in the URL hash for
        // the implicit OAuth callback used by this project.
        flowType: 'implicit',
      },
    })
  : null;

// Be strict when Supabase explicitly identifies another provider, but do not
// reject a valid session merely because identity metadata is temporarily absent.
export function isGoogleAccount(user) {
  if (!user) return false;
  const appMetadata = user.app_metadata || {};
  const providers = Array.isArray(appMetadata.providers) ? appMetadata.providers : [];
  const identityProviders = Array.isArray(user.identities)
    ? user.identities.map((identity) => identity?.provider).filter(Boolean)
    : [];
  const knownProviders = [appMetadata.provider, ...providers, ...identityProviders]
    .filter((provider) => typeof provider === 'string' && provider.length > 0);
  return knownProviders.length === 0 || knownProviders.includes('google');
}

function clearOAuthTokensFromAddressBar() {
  if (typeof window === 'undefined') return;
  if (!window.location.hash) return;
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const hasOAuthPayload = hash.has('access_token') || hash.has('error') || hash.has('error_description');
  if (hasOAuthPayload) {
    // Remove credentials from the visible URL without reloading the app.
    window.history.replaceState({}, document.title, `${window.location.pathname}${window.location.search}`);
  }
}

/**
 * Resolve the current Supabase session after OAuth returns to the app.
 * Supabase normally consumes the hash automatically. The explicit setSession
 * fallback handles deployments where the app mounts before that URL detection
 * has completed or where the hash remains unprocessed.
 */
export async function recoverAuthSession() {
  if (!db) return { session: null, error: new Error('Supabase belum dikonfigurasi.') };

  const hash = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.hash.slice(1))
    : new URLSearchParams();

  const oauthError = hash.get('error_description') || hash.get('error');
  if (oauthError) {
    clearOAuthTokensFromAddressBar();
    return { session: null, error: new Error(oauthError.replace(/\+/g, ' ')) };
  }

  const { data, error } = await db.auth.getSession();
  if (error) return { session: null, error };

  let session = data?.session || null;
  const accessToken = hash.get('access_token');
  const refreshToken = hash.get('refresh_token');

  if (!session && accessToken && refreshToken) {
    const { data: recovered, error: recoverError } = await db.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (recoverError) return { session: null, error: recoverError };
    session = recovered?.session || null;
  }

  if (session) clearOAuthTokensFromAddressBar();
  return { session, error: null };
}

export async function googleLogin() {
  if (!db) throw new Error('Supabase belum dikonfigurasi. Periksa environment variables.');
  const { error } = await db.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/`,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
}
