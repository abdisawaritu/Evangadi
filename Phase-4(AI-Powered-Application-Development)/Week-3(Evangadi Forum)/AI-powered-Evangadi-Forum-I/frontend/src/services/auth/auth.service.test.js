import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "../core/api.client.js";
import { authService } from "./auth.service.js";

const originalAdapter = apiClient.defaults.adapter;

/** Replace the network. `reply(config)` gives the status and data, or null for no answer. */
const useNetwork = (reply) => {
  const requests = [];
  apiClient.defaults.adapter = async (config) => {
    requests.push(config);
    const answer = reply(config);
    if (answer === null) throw new AxiosError("Network Error", "ERR_NETWORK", config);
    const response = { status: answer.status, data: answer.data ?? {}, headers: {}, config, statusText: "" };
    if (answer.status < 400) return response;
    throw new AxiosError("Request failed", "ERR_BAD_REQUEST", config, null, response);
  };
  return requests;
};

describe("authService sessions", () => {
  beforeEach(() => {
    vi.stubGlobal("location", { href: "http://localhost:5173/dashboard" });
  });
  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
  });

  it("asks the server who is signed in", async () => {
    const user = { id: 7, role: "instructor", status: "active" };
    const requests = useNetwork(() => ({ status: 200, data: { user } }));
    localStorage.setItem("token", "saved-token");

    await expect(authService.getCurrentUser()).resolves.toEqual(user);
    expect(requests[0].url).toBe("/api/auth/me");
    expect(requests[0].headers.Authorization).toBe("Bearer saved-token");
  });

  it("ends a session with the token it is given, even after the saved one is gone", async () => {
    const requests = useNetwork(() => ({ status: 200 }));

    await authService.endSession("token-from-before");

    expect(requests).toHaveLength(1);
    expect(requests[0].method).toBe("post");
    expect(requests[0].url).toBe("/api/auth/logout");
    expect(requests[0].headers.Authorization).toBe("Bearer token-from-before");
  });

  it("sends nothing when there was no token", async () => {
    const requests = useNetwork(() => ({ status: 200 }));

    await authService.endSession(null);

    expect(requests).toHaveLength(0);
  });

  it("does not bounce the person to sign-in when ending an already ended session", async () => {
    useNetwork(() => ({ status: 401 }));
    localStorage.setItem("token", "other");

    await expect(authService.endSession("old")).rejects.toBeTruthy();

    expect(window.location.href).toBe("http://localhost:5173/dashboard");
    expect(localStorage.getItem("token")).toBe("other");
  });

  it("logs out everywhere on the server first, then clears this device", async () => {
    const requests = useNetwork(() => ({ status: 200 }));
    localStorage.setItem("token", "saved-token");
    localStorage.setItem("user", "{}");

    await authService.logoutAll();

    expect(requests[0].url).toBe("/api/auth/logout-all");
    expect(requests[0].headers.Authorization).toBe("Bearer saved-token");
    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
  });

  it("keeps the session when the server could not be told, and says why", async () => {
    useNetwork(() => null);
    localStorage.setItem("token", "saved-token");
    localStorage.setItem("user", "{}");

    await expect(authService.logoutAll()).rejects.toThrow(/Unable to connect to server/);

    expect(localStorage.getItem("token")).toBe("saved-token");
    expect(localStorage.getItem("user")).toBe("{}");
  });

  it("turns a 403 into its message", async () => {
    useNetwork(() => ({ status: 403, data: { msg: "This account is not active." } }));
    localStorage.setItem("token", "saved-token");

    await expect(authService.logoutAll()).rejects.toThrow("This account is not active.");
  });

  it("saves the user the server returned", () => {
    authService.saveUser({ id: 7, role: "admin" });

    expect(authService.getStoredUser()).toEqual({ id: 7, role: "admin" });
  });
});
