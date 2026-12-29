import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, getMe } from "./api.js";
import { checkSession } from "./session.js";
import { initialState, reducer, restoreState } from "./state.js";

vi.mock("./api.js", async (original) => ({ ...(await original()), getMe: vi.fn() }));
afterEach(() => vi.mocked(getMe).mockReset());

const session = { name: "Sam", code: "fake-code-aaaa" };
const signedIn = { ...initialState(), session, onboarded: true, fridge: { milk: {} } };

/** Runs the check against a state and returns the state afterwards. */
async function after(state, checked = state.session) {
  let next = state;
  await checkSession(checked, (action) => (next = reducer(next, action)));
  return next;
}

describe("saved state", () => {
  it("signs out an old session without a code and keeps the rest", () => {
    const old = { ...signedIn, session: { name: "Sam", token: "mock-session" } };
    expect(restoreState(old, "en")).toEqual({ ...signedIn, session: null });
    expect(restoreState(signedIn, "en")).toEqual(signedIn);
    expect(restoreState(null, "fr")).toEqual(initialState("fr"));
  });
});

describe("background check", () => {
  it("signs out a refused code, keeping everything else until the next sign-in", async () => {
    vi.mocked(getMe).mockRejectedValue(new ApiError("bad_code"));
    const out = await after(signedIn);
    expect(out).toEqual({ ...signedIn, session: null, revoked: true });
    expect(reducer(out, { type: "signIn", session }).revoked).toBe(false);
  });

  it("changes nothing on any other error", async () => {
    for (const code of ["offline", "server", "too_many_tries", "setup", "origin_not_allowed"]) {
      vi.mocked(getMe).mockRejectedValue(new ApiError(code));
      expect(await after(signedIn)).toBe(signedIn);
    }
  });

  it("takes over a name changed on another device", async () => {
    vi.mocked(getMe).mockResolvedValue({ name: "Alex" });
    expect((await after(signedIn)).session).toEqual({ ...session, name: "Alex" });
    vi.mocked(getMe).mockResolvedValue({ name: null });
    expect(await after(signedIn)).toBe(signedIn);
  });

  it("ignores a late answer for an older session or name", async () => {
    const newer = { ...signedIn, session: { name: "Kim", code: "fake-code-bbbb" } };
    vi.mocked(getMe).mockRejectedValue(new ApiError("bad_code"));
    expect(await after(newer, session)).toBe(newer);
    const renamed = { ...signedIn, session: { ...session, name: "Jo" } };
    vi.mocked(getMe).mockResolvedValue({ name: "Sam again" });
    expect(await after(renamed, session)).toBe(renamed);
  });
});
