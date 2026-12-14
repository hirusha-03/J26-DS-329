export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

// Served under /analytics (next.config basePath). Plain fetch()/<img> paths need it; <Link> adds it itself.
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";
