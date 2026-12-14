"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

// Optional sign-in check (NEXT_PUBLIC_REQUIRE_AUTH=1, set in production).
// Both apps share one address, so the field app's Supabase session is visible here.
// Same rule as the field app: a session plus an active row in supervisor_accounts.
// Anyone else is sent to the field app's sign-in page ("/", outside /analytics).
const REQUIRED = process.env.NEXT_PUBLIC_REQUIRE_AUTH === "1";

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const [allowed, setAllowed] = useState(!REQUIRED);

  useEffect(() => {
    if (!REQUIRED) return;
    let cancelled = false;
    const toSignIn = () => window.location.replace("/");

    (async () => {
      if (!supabase) return toSignIn();
      const { data: { session } } = await supabase.auth.getSession();
      const email = session?.user?.email;
      if (!email) return toSignIn();
      const { data, error } = await supabase
        .from("supervisor_accounts")
        .select("email")
        .eq("email", email)
        .eq("is_active", true)
        .maybeSingle();
      if (cancelled) return;
      if (error || !data) return toSignIn();
      setAllowed(true);
    })().catch(toSignIn);

    return () => {
      cancelled = true;
    };
  }, []);

  if (!allowed) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center" role="status" aria-live="polite">
        <span className="text-[15px] text-text-secondary">Checking sign-in…</span>
      </div>
    );
  }
  return <>{children}</>;
}
