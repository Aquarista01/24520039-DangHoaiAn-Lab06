import { useId, useEffect, useRef, useState, type FormEvent } from "react";
import { X, LogIn } from "lucide-react";
import {
  observe,
  authenticate,
  logout,
  credentials,
  type Session,
} from "./auth";
export function useSession() {
  const [session, set] = useState<Session | null>(null);
  useEffect(() => observe(set), []);
  return session;
}
export function Auth({ session }: { session: Session | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const result = credentials.safeParse(
      Object.fromEntries(new FormData(form)),
    );
    if (!result.success)
      return setError("Enter a valid email and an 8–128 character password.");
    setBusy(true);
    setError("");
    try {
      await authenticate(register, result.data);
      form.reset();
      dialog.current?.close();
    } catch {
      setError("Check your credentials or connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="primary"
        onClick={() => {
          setError("");
          dialog.current?.showModal();
        }}
      >
        <LogIn />
        {session ? session.name : "Sign in"}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={id}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <button
          className="close"
          aria-label="Close account"
          disabled={busy}
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <h2 id={id}>
          {session ? "Your account" : register ? "Create account" : "Sign in"}
        </h2>
        {session ? (
          <>
            <p>Signed in as {session.name}</p>
            <button
              onClick={async () => {
                try {
                  await logout();
                  dialog.current?.close();
                } catch {
                  setError("Could not sign out.");
                }
              }}
            >
              Sign out
            </button>
          </>
        ) : (
          <form onSubmit={submit}>
            <label htmlFor={id + "email"}>Email</label>
            <input
              id={id + "email"}
              name="email"
              type="email"
              autoComplete="email"
              required
            />
            <label htmlFor={id + "pw"}>Password</label>
            <input
              id={id + "pw"}
              name="password"
              autoComplete={register ? "new-password" : "current-password"}
              type="password"
              minLength={8}
              required
              placeholder="At least 8 characters"
            />
            <button className="primary" disabled={busy}>
              {busy ? "Please wait…" : register ? "Register" : "Sign in"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setRegister(!register);
                setError("");
              }}
            >
              {register ? "Already registered? Sign in" : "Create account"}
            </button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </>
  );
}
