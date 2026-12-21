import { act, renderHook, waitFor } from "@testing-library/react";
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

describe("AuthProvider session handling", () => {
  const saveSession = (user = { ...USER, role: "member", status: "active" }) => {
    localStorage.setItem("token", "saved-token");
    localStorage.setItem("user", JSON.stringify(user));
    return user;
  };

  it("asks the server about a saved session and keeps the role it answers with", async () => {
    saveSession();
    const fresh = { ...USER, role: "instructor", status: "active" };
    const getCurrentUser = vi.spyOn(authService, "getCurrentUser").mockResolvedValue(fresh);

    const { result } = renderHook(() => useAuth(), { wrapper });
    expect(result.current.user.role).toBe("member"); // the saved one, shown at once

    await waitFor(() => expect(result.current.user.role).toBe("instructor"));
    expect(getCurrentUser).toHaveBeenCalledTimes(1);
    expect(authService.getStoredUser()).toEqual(fresh);
  });

  it("does not ask the server when nobody is signed in or has just signed in", async () => {
    const getCurrentUser = vi.spyOn(authService, "getCurrentUser").mockResolvedValue(USER);
    vi.spyOn(authService, "login").mockResolvedValue({ user: USER, token: "t" });
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(() => result.current.login({ email: "a@example.com", password: "password" }));

    expect(getCurrentUser).not.toHaveBeenCalled();
  });

  it("keeps the saved session when the server cannot be reached", async () => {
    const saved = saveSession();
    const getCurrentUser = vi
      .spyOn(authService, "getCurrentUser")
      .mockRejectedValue(Object.assign(new Error("Network Error"), { code: "ERR_NETWORK" }));

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(getCurrentUser).toHaveBeenCalled());
    await act(async () => {});

    expect(result.current.user).toEqual(saved);
    expect(localStorage.getItem("token")).toBe("saved-token");
  });

  it("signs out a suspended account", async () => {
    saveSession();
    vi.spyOn(authService, "getCurrentUser").mockRejectedValue({ response: { status: 403 } });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.isAuthenticated).toBe(false));
    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
  });

  it("signs out here at once and ends the session on the server with the saved token", async () => {
    saveSession();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(authService.getStoredUser());
    const endSession = vi.spyOn(authService, "endSession").mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useAuth(), { wrapper });

    act(() => result.current.logout());

    expect(result.current.isAuthenticated).toBe(false);
    expect(localStorage.getItem("token")).toBeNull();
    expect(endSession).toHaveBeenCalledWith("saved-token");
    await act(async () => {}); // the failed server call is ignored
  });

  it("logs out everywhere only after the server did it", async () => {
    saveSession();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(authService.getStoredUser());
    let finish;
    const logoutAll = vi
      .spyOn(authService, "logoutAll")
      .mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useAuth(), { wrapper });

    let pending;
    act(() => {
      pending = result.current.logoutAll();
    });
    expect(logoutAll).toHaveBeenCalledTimes(1);
    expect(result.current.isAuthenticated).toBe(true);

    await act(async () => {
      finish();
      await pending;
    });
    expect(result.current.isAuthenticated).toBe(false);
  });

  it("stays signed in when logging out everywhere fails", async () => {
    saveSession();
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue(authService.getStoredUser());
    vi.spyOn(authService, "logoutAll").mockRejectedValue(new Error("Unable to connect to server."));
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(() => expect(result.current.logoutAll()).rejects.toThrow("Unable to connect"));

    expect(result.current.isAuthenticated).toBe(true);
  });
});
