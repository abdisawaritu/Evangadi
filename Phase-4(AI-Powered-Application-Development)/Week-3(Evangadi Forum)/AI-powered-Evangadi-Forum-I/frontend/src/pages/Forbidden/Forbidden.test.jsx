import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import Forbidden from "./Forbidden.jsx";

describe("Forbidden", () => {
  it("explains the refusal and offers the forum", () => {
    render(
      <MemoryRouter>
        <Forbidden />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "You do not have access to this page" })).toBeTruthy();
    expect(screen.getByText("403")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Go to the forum" }).getAttribute("href")).toBe("/dashboard");
  });
});
