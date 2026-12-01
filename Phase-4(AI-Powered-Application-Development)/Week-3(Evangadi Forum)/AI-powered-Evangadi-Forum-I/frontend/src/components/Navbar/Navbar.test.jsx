import { act, fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Navbar from "./Navbar.jsx";

function Address() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <p data-testid="address">{`${location.pathname}${location.search}`}</p>
      <Link to="/dashboard">Home</Link>
      <Link to="/my-questions">Mine</Link>
      <button type="button" onClick={() => navigate(-1)}>
        Back
      </button>
    </>
  );
}

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Navbar title="Home" user={{ firstName: "Test", lastName: "User" }} onLogout={() => {}} />
      <Routes>
        <Route path="*" element={<Address />} />
      </Routes>
    </MemoryRouter>,
  );

const input = () => screen.getByRole("textbox", { name: /search questions/i });
const address = () => screen.getByTestId("address").textContent;
const type = (value) => fireEvent.change(input(), { target: { value } });
const wait = () => act(() => vi.advanceTimersByTime(600));

describe("Navbar search", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("keeps focus and the typed text across automatic searches", () => {
    renderAt("/dashboard");
    const field = input();
    field.focus();

    type("rea");
    wait();
    expect(address()).toBe("/dashboard?q=rea");
    expect(input()).toBe(field);
    expect(document.activeElement).toBe(field);

    type("react ");
    wait();
    expect(address()).toBe("/dashboard?q=react");
    expect(document.activeElement).toBe(field);
    // The trailing space stays, so the next word can be typed.
    expect(field.value).toBe("react ");
  });

  it("keeps focus when a search starts on another page", () => {
    renderAt("/my-questions");
    input().focus();

    type("mysql");
    wait();

    expect(address()).toBe("/dashboard?q=mysql");
    expect(document.activeElement).toBe(input());
    expect(input().value).toBe("mysql");
  });

  it("follows the address after a link or the back button", () => {
    renderAt("/dashboard?q=express");
    expect(input().value).toBe("express");

    fireEvent.click(screen.getByRole("link", { name: "Home" }));
    wait();
    expect(input().value).toBe("");
    expect(address()).toBe("/dashboard");

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    wait();
    expect(input().value).toBe("express");
    expect(address()).toBe("/dashboard?q=express");

    fireEvent.click(screen.getByRole("link", { name: "Mine" }));
    wait();
    expect(input().value).toBe("");
    expect(address()).toBe("/my-questions");
  });

  it("starts an AI search without changing the text", () => {
    renderAt("/dashboard");
    type("connection pool");
    fireEvent.click(screen.getByTitle("Use AI Semantic Search"));
    wait();

    expect(address()).toBe("/dashboard?semantic=connection%20pool");
    expect(input().value).toBe("connection pool");
  });

  it("limits the search length", () => {
    renderAt("/dashboard");
    expect(input().maxLength).toBe(255);
  });
});
