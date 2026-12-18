import { expect, it } from "vitest";
import { databaseUri } from "../apps/api/database";

it("permits standard hosts and excludes SRV and OIDC before connecting", () => {
  for (const uri of [
    "mongodb://127.0.0.1:27027/replay",
    "mongodb://one.example.org,two.example.org/db?tls=true&authMechanism=SCRAM-SHA-256",
  ])
    expect(databaseUri.safeParse(uri).success).toBe(true);
  for (const uri of [
    "mongodb+srv://db.example.org/db",
    "mongodb://db.example.org/db?authMechanism=MONGODB-OIDC",
    "mongodb://db.example.org/db?tls=true&AUTH%4dechanism=MONGODB-OIDC",
    "mongodb://db.example.org/db?authMechanismProperties=ENVIRONMENT:test",
  ])
    expect(databaseUri.safeParse(uri).success).toBe(false);
});
