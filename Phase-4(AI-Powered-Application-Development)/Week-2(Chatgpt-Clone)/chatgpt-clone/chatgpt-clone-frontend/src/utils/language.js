// Which code-fence languages get syntax colouring. The grammars themselves are registered in
// components/CodeBlock (which is loaded lazily); this file only decides names.
export const HIGHLIGHT_LANGUAGES = [
  "bash", "c", "cpp", "csharp", "css", "diff", "go", "ini", "java", "javascript", "json", "jsx", "markdown",
  "markup", "php", "python", "ruby", "rust", "scss", "sql", "toml", "tsx", "typescript", "yaml",
];

const ALIASES = {
  js: "javascript", mjs: "javascript", cjs: "javascript", ts: "typescript", py: "python", sh: "bash", shell: "bash",
  zsh: "bash", html: "markup", xml: "markup", svg: "markup", yml: "yaml", "c#": "csharp", cs: "csharp", "c++": "cpp",
  rb: "ruby", rs: "rust", golang: "go", md: "markdown", jsonc: "json",
};

/** Name the highlighter knows, or "text" (no colouring) for anything unrecognised. */
export function resolveLanguage(language) {
  const key = String(language ?? "").trim().toLowerCase();
  const name = ALIASES[key] ?? key;
  return HIGHLIGHT_LANGUAGES.includes(name) ? name : "text";
}
