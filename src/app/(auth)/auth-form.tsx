"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { signIn, signUp, type AuthState } from "./actions";
import { anonId, session, track } from "@/lib/analytics";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "login" ? signIn : signUp, {});
  const [timezone, setTimezone] = useState("UTC");
  const [ids, setIds] = useState({ aid: "", sid: "" });
  useEffect(() => {
    if (mode === "signup" && state.error) track("signup_error", { error: state.error.slice(0, 120) });
  }, [mode, state]);
  useEffect(() => {
    // Read the browser's time zone after mount (not during render) so server and client markup match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
    setIds({ aid: anonId(), sid: session().id });
  }, []);

  return (
    <form action={action} className="space-y-4" noValidate onSubmit={() => mode === "signup" && track("signup_submit")}>
      {mode === "signup" && (
        <label className="block">
          <span className="text-sm font-medium text-ink">Your name (optional)</span>
          <input name="name" defaultValue={state.name} autoComplete="given-name" maxLength={60} className="input mt-1" />
        </label>
      )}
      <label className="block">
        <span className="text-sm font-medium text-ink">Email</span>
        <input name="email" type="email" required defaultValue={state.email} autoComplete="email" className="input mt-1" />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-ink">Password</span>
        <input
          name="password"
          type="password"
          required
          minLength={mode === "signup" ? 8 : undefined}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          className="input mt-1"
        />
        {mode === "signup" && <span className="mt-1 block text-xs text-muted">At least 8 characters.</span>}
      </label>
      <input type="hidden" name="timezone" value={timezone} />
      {/* Joins the sign-up event with this browser's earlier visits (landing, sign-up page). */}
      <input type="hidden" name="aid" value={ids.aid} />
      <input type="hidden" name="sid" value={ids.sid} />

      {state.error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
      {state.info && <p role="status" className="rounded-lg bg-good-soft px-3 py-2 text-sm text-good">{state.info}</p>}

      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? "One moment…" : mode === "login" ? "Sign in" : "Create my city"}
      </button>
      {mode === "signup" && (
        <p className="text-center text-xs text-muted">
          By creating an account you agree to the <Link href="/terms" className="link">terms</Link> and{" "}
          <Link href="/privacy" className="link">privacy policy</Link>.
        </p>
      )}
      <p className="text-center text-sm text-muted">
        {mode === "login" ? (
          <>New here? <Link href="/signup" className="link">Create an account</Link></>
        ) : (
          <>Already playing? <Link href="/login" className="link">Sign in</Link></>
        )}
      </p>
    </form>
  );
}
