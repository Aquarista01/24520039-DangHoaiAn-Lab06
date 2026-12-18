// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { StrictMode } from "react";
import { fireEvent, render } from "@testing-library/react";
const spies = vi.hoisted(() => ({ subscribe: vi.fn(), release: vi.fn() }));
vi.mock("firebase/app", () => ({ initializeApp: () => ({}) }));
vi.mock("firebase/auth", () => ({
  getAuth: () => ({}),
  onAuthStateChanged: spies.subscribe,
}));
it("keeps a single live Firebase listener while typing and unsubscribes on unmount", async () => {
  vi.stubEnv("VITE_MODE", "cloud");
  spies.subscribe.mockReturnValue(spies.release);
  const { Auth, useSession } = await import("../apps/web/src/Account");
  function AccountContainer() {
    return <Auth session={useSession()} />;
  }
  const ui = render(
    <StrictMode>
      <AccountContainer />
    </StrictMode>,
  );
  const initial = spies.subscribe.mock.calls.length;
  expect(initial - spies.release.mock.calls.length).toBe(1);
  for (const value of ["a", "ab", "abc"])
    fireEvent.input(ui.getByLabelText("Email"), { target: { value } });
  expect(spies.subscribe).toHaveBeenCalledTimes(initial);
  ui.unmount();
  expect(spies.release).toHaveBeenCalledTimes(initial);
  vi.unstubAllEnvs();
});
