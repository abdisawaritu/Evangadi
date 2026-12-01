import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import RagUploadBox from "./RagUploadBox.jsx";

const TEN_MB = 10 * 1024 * 1024;

const pdf = ({ name = "notes.pdf", type = "application/pdf", size } = {}) => {
  const file = new File(["%PDF-1.4"], name, { type });
  if (size !== undefined) Object.defineProperty(file, "size", { value: size });
  return file;
};

const setup = (onUpload = vi.fn().mockResolvedValue("")) => {
  const { container } = render(<RagUploadBox isUploading={false} onUpload={onUpload} />);
  const input = container.querySelector('input[type="file"]');
  const choose = (file) => fireEvent.change(input, { target: { files: [file] } });
  const uploadButton = () => screen.getByRole("button", { name: /upload/i });
  return { choose, uploadButton, onUpload };
};

describe("RagUploadBox validation", () => {
  it.each([
    ["a file without the .pdf extension", { name: "notes.txt" }, /only pdf files/i],
    ["a .pdf name with another type", { type: "text/plain" }, /only pdf files/i],
    ["an empty file", { size: 0 }, /file is empty/i],
    ["a file over 10 MB", { size: TEN_MB + 1 }, /maximum size is 10 MB/i],
  ])("rejects %s", (_case, options, message) => {
    const { choose, uploadButton, onUpload } = setup();

    choose(pdf(options));

    expect(screen.getByRole("alert").textContent).toMatch(message);
    expect(uploadButton().disabled).toBe(true);
    expect(onUpload).not.toHaveBeenCalled();
  });

  it("accepts a PDF of exactly 10 MB", () => {
    const { choose, uploadButton } = setup();

    choose(pdf({ size: TEN_MB }));

    expect(screen.queryByRole("alert")).toBeNull();
    expect(uploadButton().disabled).toBe(false);
  });

  it("uploads the chosen file once and then clears it", async () => {
    const { choose, uploadButton, onUpload } = setup();
    const file = pdf();

    choose(file);
    expect(screen.getByText("notes.pdf")).toBeTruthy();
    fireEvent.click(uploadButton());

    await waitFor(() => expect(screen.getByText("No file selected.")).toBeTruthy());
    expect(onUpload).toHaveBeenCalledTimes(1);
    expect(onUpload).toHaveBeenCalledWith(file);
  });

  it("keeps the file and shows the reason when the upload fails", async () => {
    const { choose, uploadButton } = setup(vi.fn().mockResolvedValue("Upload failed."));

    choose(pdf());
    fireEvent.click(uploadButton());

    expect((await screen.findByRole("alert")).textContent).toBe("Upload failed.");
    expect(screen.getByText("notes.pdf")).toBeTruthy();
    expect(uploadButton().disabled).toBe(false);
  });
});
