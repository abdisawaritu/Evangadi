import { act, renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { authService } from "../services/auth/auth.service.js";
import { AuthProvider } from "./AuthContext.jsx";
import { useAuth } from "./useAuth.js";

const USER = { id: 7, firstName: "Test", lastName: "Learner" };

const wrapper = ({ children }) => (
  <MemoryRouter>
    <AuthProvider>{children}</AuthProvider>
  </MemoryRouter>
);

describe("AuthProvider", () => {
  it("signs in and out", async () => {
    vi.spyOn(authService, "login").mockResolvedValue({ user: USER, token: "t" });
    const { result } = renderHook(() => useAuth(), { wrapper });
    expect(result.current.isAuthenticated).toBe(false);

    await act(() => result.current.login({ email: "a@example.com", password: "password" }));
    expect(result.current.user).toEqual(USER);
    expect(result.current.loading).toBe(false);

    act(() => result.current.logout());
    expect(result.current.isAuthenticated).toBe(false);
  });

  it.each(["login", "register"])(
    "passes a %s failure to the caller and stops loading",
    async (method) => {
      const failure = new Error("Invalid email or password");
      vi.spyOn(authService, method).mockRejectedValue(failure);
      const { result } = renderHook(() => useAuth(), { wrapper });

      await act(() => expect(result.current[method]({})).rejects.toBe(failure));

      expect(result.current.loading).toBe(false);
      expect(result.current.isAuthenticated).toBe(false);
    },
  );

  it("requires the provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => renderHook(() => useAuth())).toThrow(/within an AuthProvider/);
  });
});
