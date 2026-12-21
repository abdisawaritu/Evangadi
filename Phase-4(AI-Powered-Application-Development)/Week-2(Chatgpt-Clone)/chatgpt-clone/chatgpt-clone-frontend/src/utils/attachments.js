// Text / code file attachments.
//
// The AI backend only accepts text, so an attached file is embedded in the message itself:
//
//   <what the user typed>
//
//   [Attached file: app.js]
//   ```js
//   ...file content...
//   ```
//
// The same marker is parsed again when the message is displayed (so it shows as a compact
// "file" chip instead of a wall of code) and when a chat is reloaded from the database.
// Images, PDFs and other binary files are NOT supported and are rejected with a clear message.

export const MAX_FILE_BYTES = 200_000;
export const MAX_FILES = 5;

const LANGUAGE_BY_EXTENSION = {
  js: "javascript", jsx: "jsx", mjs: "javascript", cjs: "javascript", ts: "typescript", tsx: "tsx",
  py: "python", java: "java", c: "c", h: "c", cpp: "cpp", hpp: "cpp", cs: "csharp", go: "go", rs: "rust",
  php: "php", rb: "ruby", sh: "bash", bash: "bash", sql: "sql", html: "html", htm: "html", css: "css",
  scss: "scss", xml: "xml", json: "json", yaml: "yaml", yml: "yaml", toml: "toml", ini: "ini",
  md: "markdown", txt: "", csv: "", log: "", tsv: "", svg: "xml",
};
const EXTENSIONLESS_TEXT_FILES = new Set(["dockerfile", "makefile", "readme", "license", "procfile"]);
const KNOWN_BINARY = /\.(png|jpe?g|gif|webp|bmp|ico|pdf|zip|gz|tar|7z|rar|exe|dll|bin|mp3|wav|mp4|mov|avi|docx?|xlsx?|pptx?)$/i;

export class AttachmentError extends Error {
  constructor(message) {
    super(message);
    this.name = "AttachmentError";
  }
}

const extensionOf = (name) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
};

/** Language hint for the code fence, or "" when there is none. */
export const languageFor = (name) => LANGUAGE_BY_EXTENSION[extensionOf(name)] ?? "";

function readAsText(file) {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsText(file);
  });
}

/**
 * Validate and read one file picked by the user.
 * @returns {Promise<{id: string, name: string, size: number, content: string, language: string}>}
 * @throws {AttachmentError} with a message that is safe to show
 */
export async function readAttachment(file) {
  const name = String(file?.name ?? "file").replace(/[\r\n[\]]/g, "_").slice(0, 120) || "file";
  const ext = extensionOf(name);

  if (KNOWN_BINARY.test(name) || /^(image|audio|video)\//.test(file.type) || file.type === "application/pdf") {
    throw new AttachmentError(`"${name}" cannot be attached: images, PDFs and other binary files are not supported. Attach a text or code file.`);
  }
  const looksText =
    file.type?.startsWith("text/") ||
    ["application/json", "application/xml", "application/javascript", "application/x-yaml"].includes(file.type) ||
    ext in LANGUAGE_BY_EXTENSION ||
    EXTENSIONLESS_TEXT_FILES.has(name.toLowerCase());
  if (!looksText) {
    throw new AttachmentError(`"${name}" cannot be attached: ".${ext || "?"}" files are not recognised as text or code.`);
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new AttachmentError(`"${name}" is too large (${Math.round(file.size / 1000)} KB). The limit is ${MAX_FILE_BYTES / 1000} KB per file.`);
  }

  let content;
  try {
    content = await readAsText(file);
  } catch {
    throw new AttachmentError(`"${name}" could not be read.`);
  }
  if (content.includes("\u0000") || content.includes("\uFFFD")) {
    throw new AttachmentError(`"${name}" does not look like UTF-8 text, so it cannot be attached.`);
  }
  if (!content.trim()) throw new AttachmentError(`"${name}" is empty.`);

  return {
    id: `${name}-${file.size}-${file.lastModified ?? Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    size: file.size,
    content,
    language: languageFor(name),
  };
}

/** A fence long enough that no backtick run inside the file can close it early. */
function fenceFor(content) {
  const longestRun = (content.match(/`+/g) ?? []).reduce((max, run) => Math.max(max, run.length), 0);
  return "`".repeat(Math.max(3, longestRun + 1));
}

/** Combine the typed text and attachments into the single string that is sent to the backend. */
export function composeMessage(text, attachments = []) {
  const parts = [];
  if (text.trim()) parts.push(text.trim());
  for (const file of attachments) {
    const fence = fenceFor(file.content);
    parts.push(`[Attached file: ${file.name}]\n${fence}${file.language}\n${file.content.replace(/\n$/, "")}\n${fence}`);
  }
  return parts.join("\n\n");
}

const ATTACHMENT_PATTERN = /\[Attached file: ([^\]\n]+)\]\n(`{3,})([^\n`]*)\n([\s\S]*?)\n\2(?=\n|$)/g;

/** Inverse of composeMessage: { text, files: [{name, language, content}] }. */
export function splitAttachments(content) {
  const files = [];
  const text = String(content ?? "")
    .replace(ATTACHMENT_PATTERN, (_match, name, _fence, language, body) => {
      files.push({ name, language, content: body });
      return "";
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text, files };
}
