import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AuthProvider } from "../../contexts/AuthContext.jsx";
import ProtectedRoute from "./ProtectedRoute.jsx";

const USER = { id: 7, firstName: "Test", lastName: "Learner" };

function SignInPage() {
  const location = useLocation();
  return <p>Sign in (from {location.state?.from?.pathname ?? "nowhere"})</p>;
}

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
