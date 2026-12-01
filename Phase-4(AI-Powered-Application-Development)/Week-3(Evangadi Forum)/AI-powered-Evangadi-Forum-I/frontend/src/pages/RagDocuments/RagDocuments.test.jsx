import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ragService } from "../../services/rag/rag.service.js";
import RagDocuments from "./RagDocuments.jsx";

const DOCUMENT = { document_id: 3, title: "Study notes.pdf", status: "failed" };

describe("document library errors", () => {
  it("reports the failure, never calls the library empty, and retries", async () => {
    const getDocuments = vi
      .spyOn(ragService, "getDocuments")
      .mockRejectedValueOnce({ response: { data: { msg: "Database is down" } } })
      .mockResolvedValueOnce({ data: [DOCUMENT] });
    render(<RagDocuments />);

    expect(await screen.findByText("Your library could not be loaded.")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toMatch(/Database is down/);
    expect(screen.queryByText(/your library is empty/i)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(screen.getByText("Loading your library...")).toBeTruthy();
    expect(await screen.findByText("Study notes.pdf")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(getDocuments).toHaveBeenCalledTimes(2);
  });

  it("still says the library is empty when it is", async () => {
    vi.spyOn(ragService, "getDocuments").mockResolvedValue({ data: [] });
    render(<RagDocuments />);

    expect(await screen.findByText(/your library is empty/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});
