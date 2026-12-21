import type { GuestpassApi } from './api';
import { createLocalAdapter } from './localAdapter';
import { createSupabaseAdapter } from './supabaseAdapter';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Supabase when configured; otherwise the local demo backend, which keeps everything on this device. */
export const isDemoBackend = !(url && key);
export const api: GuestpassApi = isDemoBackend ? createLocalAdapter() : createSupabaseAdapter(url!, key!);
