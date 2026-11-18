"use client";

import { useActionState } from "react";

import { sendMagicLink, type LinkState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LinkState, FormData>(
    sendMagicLink,
    { status: "idle" },
  );

  if (state.status === "sent")
    return (
      <div aria-live="polite" className="rounded-card bg-moss p-5">
        <h2 className="text-2xl">Cek email Anda</h2>
        <p className="mt-2">
          Tautan masuk sudah dikirim ke{" "}
          <span className="font-medium text-ink">{state.message}</span>. Buka
          email itu di perangkat ini lalu klik tautannya.
        </p>
      </div>
    );

  return (
    <form action={action} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="email" className="block font-medium text-ink">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          aria-invalid={state.status === "error"}
          aria-describedby={
            state.status === "error" ? "email-error" : undefined
          }
          className="min-h-11 w-full rounded-card border border-rule-2 bg-paper px-3 py-2 text-ink"
        />
        {state.status === "error" && (
          <p id="email-error" role="alert" className="text-sm text-unsure">
            {state.message}
          </p>
        )}
      </div>
      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending ? "Mengirim…" : "Kirim tautan masuk"}
      </button>
    </form>
  );
}
