import { randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { z } from "zod/v4";
export type Identity = { uid: string; username: string };
export function localIdentity() {
  const users = new Map<string, { uid: string; hash: Buffer }>();
  const sessions = new Map<string, Identity>();
  return {
    verify: async (token: string) => sessions.get(token),
    logout: (token: string) => sessions.delete(token),
    login: (body: unknown, register: boolean) => {
      const { email, password } = z
        .object({
          email: z.email().max(254),
          password: z.string().min(8).max(128),
        })
        .parse(body);
      const user = users.get(email);
      if (register === Boolean(user)) return;
      const uid = user?.uid ?? randomUUID();
      const hash = scryptSync(password, uid, 32);
      if (user && !timingSafeEqual(user.hash, hash)) return;
      users.set(email, { uid, hash });
      const token = randomUUID();
      sessions.set(token, { uid, username: email.split("@")[0] });
      setTimeout(() => sessions.delete(token), 3600000).unref();
      return { token };
    },
  };
}
