import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../../App.jsx";
import { authService } from "../../services/auth/auth.service.js";

const open = (path) => {
  window.history.pushState({}, "", path);
  return render(<App />);
};

describe("unknown addresses", () => {
  afterEach(() => window.history.pushState({}, "", "/"));

  it("show a 404 page instead of redirecting", () => {
    open("/no/such/page");

    expect(screen.getByRole("heading", { name: "Page not found" })).toBeTruthy();
    expect(screen.getByText("/no/such/page")).toBeTruthy();
    expect(window.location.pathname).toBe("/no/such/page");
    expect(screen.getByRole("link", { name: "Go to the home page" }).getAttribute("href")).toBe("/");
  });

  it("offer the forum to a signed-in user", () => {
    localStorage.setItem("token", "saved");
    localStorage.setItem("user", JSON.stringify({ id: 1, firstName: "Test" }));
    vi.spyOn(authService, "getCurrentUser").mockResolvedValue({ id: 1, firstName: "Test" });

    open("/nowhere");

    expect(screen.getByRole("link", { name: "Go to the forum" }).getAttribute("href")).toBe("/dashboard");
  });
});
