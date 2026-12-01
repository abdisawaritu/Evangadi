import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../contexts/AuthContext.jsx";
import { authService } from "../services/auth/auth.service.js";
import { questionService } from "../services/question/question.service.js";
import Auth from "./Auth/Auth.jsx";
import PostQuestion from "./PostQuestion/PostQuestion.jsx";

const fill = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const openRegistration = async () => {
  render(
    <MemoryRouter>
      <AuthProvider>
        <Auth />
      </AuthProvider>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
  await screen.findByLabelText("First Name");
};

describe("registration limits", () => {
  it("shows counters and refuses over-long names and passwords", async () => {
    const register = vi.spyOn(authService, "register");
    await openRegistration();

    fill("First Name", "a".repeat(51));
    fill("Last Name", "🙂".repeat(50));
    fill("Email Address", "abel@example.com");
    fill("Password", "é".repeat(37));
    expect(screen.getByText("51 / 50 characters").dataset.over).toBe("true");
    expect(screen.getByText("50 / 50 characters").dataset.over).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByText("First name must be at most 50 characters long.")).toBeTruthy();
    expect(screen.getByText(/password is too long \(at most 72 bytes/i)).toBeTruthy();
    expect(screen.queryByText(/last name must be/i)).toBeNull();
    expect(register).not.toHaveBeenCalled();
  });

  it("shows the server's message when sign-up is rate limited", async () => {
    vi.spyOn(authService, "register").mockRejectedValue(
      new Error("Too many registration attempts. Please try again later."),
    );
    await openRegistration();

    fill("First Name", "Abel");
    fill("Last Name", "Tester");
    fill("Email Address", "abel@example.com");
    fill("Password", "a-long-new-password");
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect((await screen.findByRole("alert")).textContent).toMatch(/try again later/i);
  });
});

describe("question limits", () => {
  const renderForm = () =>
    render(
      <MemoryRouter>
        <PostQuestion />
      </MemoryRouter>,
    );
  const title = () => screen.getByLabelText("Title");
  const details = () => screen.getByLabelText("What are the details of your problem?");

  it("counts characters and refuses more than 16,000", () => {
    const create = vi.spyOn(questionService, "createQuestion");
    renderForm();

    fireEvent.change(title(), { target: { value: "A valid title" } });
    fireEvent.change(details(), { target: { value: "a".repeat(16_001) } });
    expect(screen.getByText("13 / 255 characters")).toBeTruthy();
    expect(screen.getByText("16,001 / 16,000 characters").dataset.over).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: /post question/i }));

    expect(screen.getByText("Question content must be at most 16,000 characters.")).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });

  it("accepts exactly 16,000 emoji and warns about duplicates after a timeout", async () => {
    const create = vi
      .spyOn(questionService, "createQuestion")
      .mockRejectedValue({ code: "ECONNABORTED" });
    renderForm();

    fireEvent.change(title(), { target: { value: "A valid title" } });
    fireEvent.change(details(), { target: { value: "🚀".repeat(16_000) } });
    fireEvent.click(screen.getByRole("button", { name: /post question/i }));

    expect((await screen.findByRole("alert")).textContent).toMatch(/check your topics/i);
    expect(create).toHaveBeenCalledTimes(1);
  });
});
