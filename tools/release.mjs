// npm run release <patch|minor|major|x.y.z> [--dry-run]: bumps package.json, adds the commit subjects
// since the last tag to CHANGELOG.md, waits for you to edit it, then commits and tags vX.Y.Z. Pushing
// the tag (printed at the end) runs .github/workflows/release.yml: GitHub release and Docker image.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const [kind = "", flag] = process.argv.slice(2);
const dryRun = flag === "--dry-run";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const [major, minor, patch] = pkg.version.split(".").map(Number);
const version =
  { major: `${major + 1}.0.0`, minor: `${major}.${minor + 1}.0`, patch: `${major}.${minor}.${patch + 1}` }[kind] ||
  (/^\d+\.\d+\.\d+$/.test(kind) ? kind : null);
if (!version) {
  console.error("usage: npm run release <patch|minor|major|x.y.z> [--dry-run]");
  process.exit(1);
}
if (!dryRun && git("status", "--porcelain")) {
  console.error("Commit or stash your changes first.");
  process.exit(1);
}

const last = git("tag", "--list", "v*", "--sort=-v:refname").split("\n")[0]; // "" before the first: every commit
const subjects = git("log", "--format=%s", "--no-merges", ...(last ? [`${last}..HEAD`] : []))
  .split("\n")
  .filter(Boolean);
const section = `## v${version} (${new Date().toISOString().slice(0, 10)})\n\n${subjects.map((s) => `- ${s}`).join("\n")}\n`;

if (dryRun) {
  console.log(`${pkg.version} -> ${version}, ${subjects.length} commits since ${last || "the start"}\n\n${section}`);
  process.exit(0);
}

const HEAD = "# Changelog\n\n";
const old = existsSync("CHANGELOG.md") ? readFileSync("CHANGELOG.md", "utf8").replace(HEAD, "") : "";
writeFileSync("CHANGELOG.md", HEAD + section + (old ? `\n${old}` : ""));
// Only the version line, so the file keeps its formatting
writeFileSync(
  "package.json",
  readFileSync("package.json", "utf8").replace(/"version": "[^"]+"/, `"version": "${version}"`),
);

const rl = createInterface({ input: process.stdin, output: process.stdout });
await rl.question(`CHANGELOG.md has v${version}. Edit it if you like, then press Enter to commit and tag. `);
rl.close();
git("add", "package.json", "CHANGELOG.md");
git("commit", "-m", `Release v${version}`);
git("tag", "-a", `v${version}`, "-m", `v${version}`);
console.log(`Tagged v${version}. Publish it with:\n  git push origin HEAD v${version}`);
