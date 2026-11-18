"use client";

import { useActionState } from "react";

import {
  sendMagicLink,
  signInWithGoogle,
  verifyCode,
  type LinkState,
} from "./actions";

const INPUT =
  "min-h-11 w-full rounded-card border border-rule-2 bg-paper px-3 py-2 text-ink";

export function LoginForm({ google }: { google: boolean }) {
  const [state, action, pending] = useActionState<LinkState, FormData>(
    sendMagicLink,
    { status: "idle" },
  );

  if (state.status === "sent") return <CodeForm email={state.message!} />;

  return (
    <div className="space-y-6">
      {google && (
        <>
          <form action={signInWithGoogle}>
            <button type="submit" className="btn w-full justify-center gap-3">
              <GoogleMark />
              Masuk dengan Google
            </button>
          </form>
          <p className="text-center text-sm">atau lewat email</p>
        </>
      )}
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
            className={INPUT}
          />
          {state.status === "error" && (
            <p id="email-error" role="alert" className="text-sm text-unsure">
              {state.message}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={pending}
          className={google ? "btn" : "btn btn-primary"}
        >
          {pending ? "Mengirim…" : "Kirim kode masuk"}
        </button>
      </form>
    </div>
  );
}

/** Langkah kedua: ketik kode dari email di tab ini. Tautan di email tetap berlaku sebagai cadangan. */
function CodeForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<LinkState, FormData>(
    verifyCode,
    { status: "idle" },
  );
  return (
    <form action={action} className="space-y-4">
      <div aria-live="polite" className="rounded-card bg-moss p-5">
        <h2 className="text-2xl">Cek email Anda</h2>
        <p className="mt-2">
          Kode masuk sudah dikirim ke{" "}
          <span className="font-medium text-ink">{email}</span>. Ketik kodenya
          di bawah, atau klik tautan di email itu dari perangkat ini.
        </p>
      </div>
      <input type="hidden" name="email" value={email} />
      <div className="space-y-2">
        <label htmlFor="code" className="block font-medium text-ink">
          Kode dari email
        </label>
        <input
          id="code"
          name="code"
          required
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9 ]{6,12}"
          maxLength={12}
          aria-invalid={state.status === "error"}
          aria-describedby={state.status === "error" ? "code-error" : undefined}
          className={`${INPUT} font-mono tracking-[0.3em]`}
        />
        {state.status === "error" && (
          <p id="code-error" role="alert" className="text-sm text-unsure">
            {state.message}
          </p>
        )}
      </div>
      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending ? "Memeriksa…" : "Masuk"}
      </button>
    </form>
  );
}

/** Logo "G" resmi Google; panduan merek mewajibkan logo ini pada tombol masuk Google. */
function GoogleMark() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}
