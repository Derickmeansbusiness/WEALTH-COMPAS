import { useEffect, useState } from 'react';
import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import { createClient } from '@supabase/supabase-js';
import { db } from '@/db/schema';

const URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
const KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';

export function isCloudConfigured(): boolean {
  return Boolean(URL && KEY && /^https:\/\//.test(URL));
}

let client: SupabaseClient | null = null;
export function getSupabase(): SupabaseClient {
  if (!isCloudConfigured()) throw new Error('Cloud sync is not configured for this deployment.');
  if (!client) {
    client = createClient(URL, KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: typeof localStorage !== 'undefined' ? localStorage : undefined },
    });
  }
  return client;
}

function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'Email or password is incorrect.';
  if (m.includes('already registered')) return 'An account with this email already exists. Try signing in.';
  if (m.includes('email not confirmed')) return 'Please confirm your email first; check your inbox for the link.';
  if (m.includes('rate limit')) return 'Too many attempts. Please wait a minute and try again.';
  if (m.includes('fetch')) return 'Could not reach the server. Check your connection and try again.';
  return message;
}

export async function signUpWithEmail(email: string, password: string): Promise<{ needsConfirmation: boolean }> {
  const { data, error } = await getSupabase().auth.signUp({ email, password });
  if (error) throw new Error(friendly(error.message));
  return { needsConfirmation: !data.session };
}
export async function signInWithEmail(email: string, password: string): Promise<void> {
  const { error } = await getSupabase().auth.signInWithPassword({ email, password });
  if (error) throw new Error(friendly(error.message));
}
export async function signInWithOtp(email: string): Promise<void> {
  const { error } = await getSupabase().auth.signInWithOtp({ email, options: { emailRedirectTo: typeof window !== 'undefined' ? `${window.location.origin}/settings` : undefined } });
  if (error) throw new Error(friendly(error.message));
}
/** Signs out and disables auto-sync. The local database and any pending queue are kept on the device. */
export async function signOut(): Promise<void> {
  await db.syncMeta.put({ key: 'cloudEnabled', value: '0' });
  const { error } = await getSupabase().auth.signOut();
  if (error) throw new Error(friendly(error.message));
}
export async function getSession(): Promise<Session | null> {
  if (!isCloudConfigured()) return null;
  const { data } = await getSupabase().auth.getSession();
  return data.session;
}

export function useAuth(): { session: Session | null; user: User | null; loading: boolean } {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isCloudConfigured());
  useEffect(() => {
    if (!isCloudConfigured()) return;
    let active = true;
    getSupabase().auth.getSession().then(({ data }) => { if (active) { setSession(data.session); setLoading(false); } });
    const { data: sub } = getSupabase().auth.onAuthStateChange((_evt, s) => { if (active) { setSession(s); setLoading(false); } });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, []);
  return { session, user: session?.user ?? null, loading };
}
