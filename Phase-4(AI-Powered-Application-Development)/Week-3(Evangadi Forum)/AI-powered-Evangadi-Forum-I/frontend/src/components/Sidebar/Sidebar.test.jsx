import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../contexts/AuthContext.jsx";
import { authService } from "../../services/auth/auth.service.js";
import { visibleNavItems } from "./navigation.js";
import Sidebar from "./Sidebar.jsx";

const signIn = (role = "member") => {
  const user = { id: 7, firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", role, status: "active" };
  localStorage.setItem("token", "saved-token");
  localStorage.setItem("user", JSON.stringify(user));
  // The sign-in is checked with the server once; answer with the same user.
  vi.spyOn(authService, "getCurrentUser").mockResolvedValue(user);
  return user;
};

const renderSidebar = () =>
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <AuthProvider>
        <Routes>
          <Route path="/auth" element={<p>Sign-in page</p>} />
          <Route path="*" element={<Sidebar />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );

describe("Sidebar role", () => {
  beforeEach(() => vi.spyOn(authService, "endSession").mockResolvedValue());

  it.each([
    ["member", "Member"],
    ["instructor", "Instructor"],
    ["moderator", "Moderator"],
    ["admin", "Admin"],
    ["owner", "Member"],
  ])("shows the %s role as %s, never the old fixed label", (role, label) => {
    signIn(role);
    renderSidebar();

    expect(screen.getByText(label, { selector: "p" })).toBeTruthy();
    expect(screen.queryByText("Learner")).toBeNull();
  });

  it("keeps the usual navigation for a member", () => {
    signIn("member");
    renderSidebar();

    for (const name of ["Home", "Your Topics", "Knowledge Base"]) {
      expect(screen.getByRole("link", { name })).toBeTruthy();
    }
  });
});

describe("visibleNavItems", () => {
  const items = [
    { label: "Everyone" },
    { label: "Lockers", permission: "discussions.lock" },
    { label: "Admins", permission: "users.manage" },
  ];
  const labels = (role) => visibleNavItems(items, role).map((item) => item.label);

  it("shows a row only to the roles that hold its permission", () => {
    expect(labels("member")).toEqual(["Everyone"]);
    expect(labels("instructor")).toEqual(["Everyone", "Lockers"]);
    expect(labels("moderator")).toEqual(["Everyone", "Lockers"]);
    expect(labels("admin")).toEqual(["Everyone", "Lockers", "Admins"]);
    expect(labels(undefined)).toEqual(["Everyone"]);
  });
});

describe("Sidebar sign-out", () => {
  it("signs out here at once and ends the session on the server with the saved token", async () => {
    signIn();
    const endSession = vi.spyOn(authService, "endSession").mockResolvedValue();
    renderSidebar();

    fireEvent.click(screen.getByRole("button", { name: "Logout" }));

    expect(await screen.findByText("Sign-in page")).toBeTruthy();
    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
    expect(endSession).toHaveBeenCalledWith("saved-token");
  });

  it("signs out even when the server cannot be reached", async () => {
    signIn();
    vi.spyOn(authService, "endSession").mockRejectedValue(new Error("offline"));
    renderSidebar();

    fireEvent.click(screen.getByRole("button", { name: "Logout" }));

    expect(await screen.findByText("Sign-in page")).toBeTruthy();
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("logs out of all devices through the server, then leaves", async () => {
    signIn();
    const logoutAll = vi.spyOn(authService, "logoutAll").mockResolvedValue();
    renderSidebar();

    fireEvent.click(screen.getByRole("button", { name: "Log out of all devices" }));

    expect(await screen.findByText("Sign-in page")).toBeTruthy();
    expect(logoutAll).toHaveBeenCalledTimes(1);
  });

  it("stays signed in and says so when logging out everywhere fails", async () => {
    signIn();
    vi.spyOn(authService, "logoutAll").mockRejectedValue(new Error("Unable to connect to server."));
    renderSidebar();

    fireEvent.click(screen.getByRole("button", { name: "Log out of all devices" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Unable to connect to server.");
    expect(screen.queryByText("Sign-in page")).toBeNull();
    expect(localStorage.getItem("token")).toBe("saved-token");
    await waitFor(() => expect(screen.getByRole("button", { name: "Logout" })).toBeTruthy());
  });
});
