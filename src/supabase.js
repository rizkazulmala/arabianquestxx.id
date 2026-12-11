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
      },
    })
  : null;

// Supabase menyimpan provider utama dan daftar provider tertaut pada app_metadata.
// Pemeriksaan ini memastikan hanya sesi yang benar-benar memiliki identitas Google yang diterima.
export function isGoogleAccount(user) {
  if (!user) return false;
  const appMetadata = user.app_metadata || {};
  const providers = Array.isArray(appMetadata.providers) ? appMetadata.providers : [];
  const identityProviders = Array.isArray(user.identities)
    ? user.identities.map((identity) => identity?.provider).filter(Boolean)
    : [];
  return [appMetadata.provider, ...providers, ...identityProviders].includes('google');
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