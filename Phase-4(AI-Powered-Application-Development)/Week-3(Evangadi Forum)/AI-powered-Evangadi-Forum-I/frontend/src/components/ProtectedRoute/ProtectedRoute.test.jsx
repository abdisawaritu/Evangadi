import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../contexts/AuthContext.jsx";
import { authService } from "../../services/auth/auth.service.js";
import ProtectedRoute from "./ProtectedRoute.jsx";

const USER = { id: 7, firstName: "Test", lastName: "Learner" };

function SignInPage() {
  const location = useLocation();
  return <p>Sign in (from {location.state?.from?.pathname ?? "nowhere"})</p>;
}

const saveSession = (user = USER) => {
  localStorage.setItem("token", "saved-token");
  localStorage.setItem("user", JSON.stringify(user));
};

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path="/auth" element={<SignInPage />} />
          <Route
            path="/my-questions"
            element={
              <ProtectedRoute>
                <p>Private page</p>
              </ProtectedRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );

describe("ProtectedRoute", () => {
  // A saved session is checked with the server once; keep these tests offline.
  beforeEach(() => {
    vi.spyOn(authService, "getCurrentUser").mockImplementation(async () =>
      JSON.parse(localStorage.getItem("user")),
    );
  });

  it("sends a signed-out visitor to sign-in and remembers the requested page", () => {
    renderAt("/my-questions");

    expect(screen.getByText("Sign in (from /my-questions)")).toBeTruthy();
    expect(screen.queryByText("Private page")).toBeNull();
  });

  it("shows the page for a saved session", () => {
    localStorage.setItem("token", "saved-token");
    localStorage.setItem("user", JSON.stringify(USER));

    renderAt("/my-questions");

    expect(screen.getByText("Private page")).toBeTruthy();
  });

  it("treats a token without a saved user as signed out", () => {
    localStorage.setItem("token", "saved-token");

    renderAt("/my-questions");

    expect(screen.queryByText("Private page")).toBeNull();
  });

  it("discards an unreadable saved user", () => {
    localStorage.setItem("token", "saved-token");
    localStorage.setItem("user", "{not json");

    renderAt("/my-questions");

    expect(screen.queryByText("Private page")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
  });
});

describe("ProtectedRoute with a permission", () => {
  beforeEach(() => {
    vi.spyOn(authService, "getCurrentUser").mockImplementation(async () =>
      JSON.parse(localStorage.getItem("user")),
    );
  });

  const renderRestricted = (role) => {
    saveSession({ ...USER, role });
    return render(
      <MemoryRouter initialEntries={["/admin"]}>
        <AuthProvider>
          <Routes>
            <Route path="/auth" element={<p>Sign in</p>} />
            <Route
              path="/admin"
              element={
                <ProtectedRoute permission="users.manage">
                  <p>Admin page</p>
                </ProtectedRoute>
              }
            />
            <Route
              path="/open"
              element={
                <ProtectedRoute>
                  <p>Open page</p>
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
  };

  it.each(["member", "instructor", "moderator", undefined, "owner"])(
    "shows the forbidden page to a %s",
    (role) => {
      renderRestricted(role);

      expect(screen.getByRole("heading", { name: "You do not have access to this page" })).toBeTruthy();
      expect(screen.queryByText("Admin page")).toBeNull();
    },
  );

  it("shows the page to an admin", () => {
    renderRestricted("admin");

    expect(screen.getByText("Admin page")).toBeTruthy();
  });

  it("still sends a signed-out visitor to sign-in, not to the forbidden page", () => {
    render(
      <MemoryRouter initialEntries={["/admin"]}>
        <AuthProvider>
          <Routes>
            <Route path="/auth" element={<p>Sign in</p>} />
            <Route
              path="/admin"
              element={
                <ProtectedRoute permission="users.manage">
                  <p>Admin page</p>
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText("Sign in")).toBeTruthy();
  });
});
