import { initializeApp } from "firebase/app";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { z } from "zod/v4";
export const credentials = z.object({
  email: z.email().max(254),
  password: z.string().min(8).max(128),
});
export type Credentials = z.infer<typeof credentials>;
export type Session = { name: string; token: () => Promise<string> };
type Listener = (user: Session | null) => void;
const env = import.meta.env;
export const cloud = env.VITE_MODE === "cloud";
const firebase = cloud
  ? getAuth(
      initializeApp({
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
      }),
    )
  : null;
const listeners = new Set<Listener>();
let current: Session | null = null;
function update(user: Session | null) {
  current = user;
  listeners.forEach((fn) => fn(user));
}
export function observe(fn: Listener) {
  if (firebase)
    return onAuthStateChanged(firebase, (user) =>
      fn(
        user
          ? {
              name: user.displayName || user.email?.split("@")[0] || "Member",
              token: () => user.getIdToken(),
            }
          : null,
      ),
    );
  listeners.add(fn);
  fn(current);
  return () => {
    listeners.delete(fn);
  };
}
export async function authenticate(
  register: boolean,
  { email, password }: Credentials,
) {
  if (firebase) {
    const action = register
      ? createUserWithEmailAndPassword
      : signInWithEmailAndPassword;
    await action(firebase, email, password);
  } else {
    const res = await fetch("/api/local/" + (register ? "register" : "login"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw Error("Authentication failed");
    const data = z.object({ token: z.string() }).parse(await res.json());
    update({ name: email.split("@")[0], token: async () => data.token });
  }
}
export async function logout() {
  if (firebase) return signOut(firebase);
  if (current) {
    const response = await fetch("/api/local/logout", {
      method: "POST",
      headers: { Authorization: "Bearer " + (await current.token()) },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok && response.status !== 401) throw Error("Logout failed");
  }
  update(null);
}
