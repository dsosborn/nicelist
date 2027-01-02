import { createElement, type ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuthContext } from "@/context/AuthContext";
import { normalizeEmail } from "@/lib/email";

const amplifySignUp = vi.fn();
const amplifySignIn = vi.fn();
const resetPassword = vi.fn();
const confirmResetPassword = vi.fn();

vi.mock("@/lib/amplify", () => ({}));
vi.mock("@/lib/api", () => ({ fetchMe: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ trackTrialEvent: vi.fn() }));
vi.mock("aws-amplify/utils", () => ({ Hub: { listen: () => () => {} } }));
vi.mock("aws-amplify/auth", () => ({
  signIn: (...args: unknown[]) => amplifySignIn(...args),
  signInWithRedirect: vi.fn(),
  signOut: vi.fn(),
  signUp: (...args: unknown[]) => amplifySignUp(...args),
  confirmSignUp: vi.fn(),
  resendSignUpCode: vi.fn(),
  resetPassword: (...args: unknown[]) => resetPassword(...args),
  confirmResetPassword: (...args: unknown[]) => confirmResetPassword(...args),
  getCurrentUser: vi.fn().mockRejectedValue(new Error("signed out")),
}));

describe("normalizeEmail", () => {
  it("trims and lowercases an email", () => {
    expect(normalizeEmail("  Ada.Lovelace@Example.COM ")).toBe("ada.lovelace@example.com");
  });
});

describe("auth email handling", () => {
  it("lowercases email at sign-up and leaves sign-in and password reset unchanged", async () => {
    amplifySignUp.mockResolvedValue({});
    amplifySignIn.mockResolvedValue({ isSignedIn: true });
    resetPassword.mockResolvedValue({});
    confirmResetPassword.mockResolvedValue({});

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(AuthProvider, null, children);
    const { result } = renderHook(() => useAuthContext(), { wrapper });

    await expect(result.current.signUp("  Ada@Example.COM ", "Winter2026")).resolves.toBe(
      "ada@example.com",
    );
    expect(amplifySignUp).toHaveBeenCalledWith({
      username: "ada@example.com",
      password: "Winter2026",
      options: { userAttributes: { email: "ada@example.com" } },
    });

    await result.current.signIn("Ada@Example.COM", "Winter2026");
    expect(amplifySignIn).toHaveBeenCalledWith({
      username: "Ada@Example.COM",
      password: "Winter2026",
    });

    await result.current.resetPassword("Ada@Example.COM");
    expect(resetPassword).toHaveBeenCalledWith({ username: "Ada@Example.COM" });

    await result.current.confirmResetPassword("Ada@Example.COM", "123456", "Winter2026");
    expect(confirmResetPassword).toHaveBeenCalledWith({
      username: "Ada@Example.COM",
      confirmationCode: "123456",
      newPassword: "Winter2026",
    });
  });
});
