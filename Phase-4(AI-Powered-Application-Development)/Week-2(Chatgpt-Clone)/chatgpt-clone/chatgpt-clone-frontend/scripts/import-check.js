// Finds relative imports that work on Windows (case-insensitive file system, ignores trailing
// spaces) but break on Linux / CI / Docker / most hosting build servers - the class of bug behind
// FE-01 ("./components/Sidebar/Sidebar" vs the folder "SideBar").
// No dependencies. Used by scripts/import-check.test.js and runnable on its own:
//   node scripts/import-check.js            (checks ./src, exit code 1 on problems)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*|@import\s+(?:url\()?\s*)(["'])(\.{1,2}\/[^"']*)\1/g;
const SCAN_EXTENSIONS = [".js", ".jsx", ".mjs", ".css"];
const RESOLVE_EXTENSIONS = ["", ".js", ".jsx", ".mjs", ".json", ".css"];
const IGNORED_DIRS = new Set(["node_modules", "dist", "coverage", "__MACOSX", ".git"]);

function sourceFiles(dir, ignored) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (ignored.has(entry.name)) return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full, ignored);
    return SCAN_EXTENSIONS.some((ext) => entry.name.endsWith(ext)) ? [full] : [];
  });
}

/** Walk the path one segment at a time against exact-case directory listings (like a case-sensitive FS). */
function existsWithExactCase(target) {
  const root = path.parse(target).root;
  let current = root;
  for (const segment of path.relative(root, target).split(path.sep)) {
    if (!fs.readdirSync(current).includes(segment)) return false;
    current = path.join(current, segment);
  }
  return fs.statSync(current).isFile();
}

/**
 * @param {string} root folder to scan
 * @param {{ ignore?: string[] }} [options] extra folder/file names to skip
 * @returns {string[]} human-readable problems (empty when everything is fine)
 */
export function findImportProblems(root, { ignore = [] } = {}) {
  const ignored = new Set([...IGNORED_DIRS, ...ignore]);
  const problems = [];
  for (const file of sourceFiles(root, ignored)) {
    const source = fs.readFileSync(file, "utf8");
    for (const match of source.matchAll(SPECIFIER)) {
      const specifier = match[2];
      const where = `${path.relative(root, file)}: "${specifier}"`;
      if (specifier !== specifier.trim()) problems.push(`${where} has leading/trailing whitespace`);

      const base = path.resolve(path.dirname(file), specifier.trim());
      const candidates = [
        ...RESOLVE_EXTENSIONS.map((ext) => base + ext),
        ...RESOLVE_EXTENSIONS.filter(Boolean).map((ext) => path.join(base, `index${ext}`)),
      ];
      const hit = candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
      if (!hit) problems.push(`${where} does not resolve at all`);
      else if (!existsWithExactCase(hit)) problems.push(`${where} only resolves because the filesystem ignores case`);
    }
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = path.resolve(process.argv[2] ?? "src");
  const problems = findImportProblems(target);
  if (problems.length) {
    console.error(`Import problems (${problems.length}):\n - ${problems.join("\n - ")}`);
    process.exit(1);
  }
  console.log(`Imports OK under ${path.relative(process.cwd(), target) || "."}`);
}
