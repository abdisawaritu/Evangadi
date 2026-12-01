import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "./api.client.js";

const originalAdapter = apiClient.defaults.adapter;

/** Replace the network: answer every request with the given status. */
const respondWith = (status) => {
  apiClient.defaults.adapter = async (config) => {
    const response = { status, data: {}, headers: {}, config, statusText: "" };
    if (status < 400) return response;
    throw new AxiosError("Request failed", "ERR_BAD_REQUEST", config, null, response);
  };
};

describe("apiClient", () => {
  beforeEach(() => {
    vi.stubGlobal("location", { href: "http://localhost:5173/dashboard" });
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
  });

  it("sends the saved token as a Bearer header", async () => {
    localStorage.setItem("token", "saved-token");
    respondWith(200);

    const response = await apiClient.get("/api/questions");

    expect(response.config.headers.Authorization).toBe("Bearer saved-token");
  });

  it("sends no Authorization header without a token", async () => {
    respondWith(200);

    const response = await apiClient.get("/api/questions");

    expect(response.config.headers.Authorization).toBeUndefined();
  });

  it("clears the session and opens sign-in after a 401", async () => {
    localStorage.setItem("token", "expired");
    localStorage.setItem("user", "{}");
    respondWith(401);

    await expect(apiClient.get("/api/questions")).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
    expect(window.location.href).toBe("/auth");
  });

  it.each(["/api/auth/login", "/api/auth/register"])(
    "leaves a 401 from %s to the form",
    async (url) => {
      localStorage.setItem("token", "kept");
      respondWith(401);

      await expect(apiClient.post(url, {})).rejects.toBeInstanceOf(AxiosError);

      expect(localStorage.getItem("token")).toBe("kept");
      expect(window.location.href).toBe("http://localhost:5173/dashboard");
    },
  );

  it("gives a rate-limit response a message when it has none", async () => {
    respondWith(429);

    await expect(apiClient.post("/api/questions", {})).rejects.toMatchObject({
      response: { data: { msg: expect.stringMatching(/try again later/i) } },
    });
  });

  it("keeps the server's own rate-limit message", async () => {
    apiClient.defaults.adapter = async (config) => {
      const response = { status: 429, data: { msg: "AI limit reached." }, headers: {}, config };
      throw new AxiosError("Request failed", "ERR_BAD_REQUEST", config, null, response);
    };

    await expect(apiClient.get("/api/questions/search")).rejects.toMatchObject({
      response: { data: { msg: "AI limit reached." } },
    });
  });

  it("keeps the session on other errors", async () => {
    localStorage.setItem("token", "kept");
    respondWith(503);

    await expect(apiClient.get("/api/questions")).rejects.toMatchObject({
      response: { status: 503 },
    });

    expect(localStorage.getItem("token")).toBe("kept");
  });
});
