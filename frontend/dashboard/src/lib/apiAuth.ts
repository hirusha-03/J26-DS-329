import { supabase } from "./supabase";

/** The signed-in user's token for the hosted API (it refuses requests without one). Empty when signed out. */
export async function authHeaders(): Promise<Record<string, string>> {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
