"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button, Input } from "@/components/ui";

// Keep in sync with Supabase → Authentication → Sign In / Providers → Email → "Email OTP Length".
const CODE_LENGTH = 6;

function explain(e: { message?: string; status?: number } | null) {
  const m = (e?.message ?? "").toLowerCase();
  if (m.includes("saving new user") || m.includes("not_invited") || m.includes("invite"))
    return "This email is not on the invite list. Ask an admin to add it on the Team page.";
  if (e?.status === 429 || m.includes("rate limit") || m.includes("security purposes"))
    return "Please wait a minute before asking for another code.";
  if (m.includes("expired") || m.includes("invalid") || m.includes("token"))
    return "That code is wrong or has expired. Check the latest email, or send a new code.";
  return e?.message || "Something went wrong. Please try again.";
}

export function EmailCodeLogin() {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function sendCode() {
    const addr = email.trim().toLowerCase();
    if (!addr) return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithOtp({ email: addr, options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) return setError(explain(error));
    setEmail(addr);
    setCode("");
    setStep("code");
    setCooldown(60);
    setTimeout(() => codeRef.current?.focus(), 50);
  }

  async function verify(token: string) {
    if (token.length !== CODE_LENGTH || busy) return;
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.verifyOtp({ email, token, type: "email" });
    if (error) {
      setBusy(false);
      setCode("");
      setError(explain(error));
      codeRef.current?.focus();
      return;
    }
    // The session is now in cookies; load the dashboard from the server.
    router.replace("/");
    router.refresh();
  }

  if (step === "email") {
    return (
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          sendCode();
        }}
      >
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted">Your email (the one you were invited with)</span>
          <Input
            type="email"
            name="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@iitr.ac.in"
            className="h-10"
          />
        </label>
        {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-danger">{error}</p>}
        <Button type="submit" className="h-10 w-full" disabled={busy}>
          {busy ? "Sending…" : "Email me a sign-in code"}
        </Button>
      </form>
    );
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        verify(code);
      }}
    >
      <p className="text-sm text-muted">
        We sent a {CODE_LENGTH}-digit code to <span className="font-medium text-fg">{email}</span>. It can take a minute; check spam too.
      </p>
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-muted">Code</span>
        <Input
          ref={codeRef}
          name="code"
          // Lets iOS/macOS (and some Android keyboards) offer the code from Mail/Messages.
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={CODE_LENGTH}
          required
          value={code}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH);
            setCode(digits);
            if (digits.length === CODE_LENGTH) verify(digits);
          }}
          placeholder={"•".repeat(CODE_LENGTH)}
          className="h-12 text-center font-mono text-2xl tracking-[0.5em]"
        />
      </label>
      {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-danger">{error}</p>}
      <Button type="submit" className="h-10 w-full" disabled={busy || code.length !== CODE_LENGTH}>
        {busy ? "Signing in…" : "Sign in"}
      </Button>
      <div className="flex justify-between text-sm">
        <button
          type="button"
          className="text-muted underline-offset-2 hover:underline"
          onClick={() => {
            setStep("email");
            setError(null);
          }}
        >
          Use a different email
        </button>
        <button type="button" className="text-muted underline-offset-2 hover:underline disabled:no-underline disabled:opacity-60" disabled={cooldown > 0 || busy} onClick={sendCode}>
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
        </button>
      </div>
    </form>
  );
}
