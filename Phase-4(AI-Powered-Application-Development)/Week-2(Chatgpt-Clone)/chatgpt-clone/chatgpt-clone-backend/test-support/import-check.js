// Finds relative imports that are fragile across platforms. Used by tests; no dependencies.
//   * wrong letter case ("./Sidebar" for a file called SideBar.js): resolves on Windows/macOS (case-insensitive)
//     but FAILS on Linux / CI / Docker  (verified on Node 22 + Linux).
//   * stray whitespace in the specifier: Node's ESM loader happens to strip a TRAILING space (so it still
//     loads on Linux - verified), but CommonJS require() and other tools do not; it is always a typo.
import fs from "node:fs";
import path from "node:path";

const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*|@import\s+(?:url\()?\s*)(["'])(\.{1,2}\/[^"']*)\1/g;
const IGNORED_DIRS = new Set(["node_modules", "backups", "docs", "dist", "__MACOSX", ".git"]);

function sourceFiles(dir, extensions, ignored) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (ignored.has(entry.name)) return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full, extensions, ignored);
    return extensions.some((ext) => entry.name.endsWith(ext)) ? [full] : [];
  });
}

/** Resolve a path segment by segment using exact-case directory listings (like a case-sensitive FS). */
function existsWithExactCase(target) {
  const root = path.parse(target).root;
  let current = root;
  for (const segment of path.relative(root, target).split(path.sep)) {
    if (!fs.readdirSync(current).includes(segment)) return false;
    current = path.join(current, segment);
  }
  return fs.statSync(current).isFile();
}

export function findImportProblems(root, { extensions = [".js"], ignore = [] } = {}) {
  const ignored = new Set([...IGNORED_DIRS, ...ignore]);
  const problems = [];
  for (const file of sourceFiles(root, extensions, ignored)) {
    const source = fs.readFileSync(file, "utf8");
    for (const match of source.matchAll(SPECIFIER)) {
      const specifier = match[2];
      const where = `${path.relative(root, file)}: "${specifier}"`;
      if (specifier !== specifier.trim()) problems.push(`${where} has leading/trailing whitespace`);

      const base = path.resolve(path.dirname(file), specifier.trim());
      const candidates = [base, ...extensions.map((ext) => base + ext), ...extensions.map((ext) => path.join(base, `index${ext}`))];
      const hit = candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
      if (!hit) problems.push(`${where} does not resolve at all`);
      else if (!existsWithExactCase(hit)) problems.push(`${where} only resolves because the filesystem ignores case`);
    }
  }
  return problems;
}
