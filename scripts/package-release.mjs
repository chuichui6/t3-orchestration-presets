#!/usr/bin/env node
/**
 * Release Packager and t3extensions Manifest Validator for t3-orchestration-presets.
 */

import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const ALLOWED_TOP_LEVEL_KEYS = new Set([
  "$schema",
  "name",
  "title",
  "tagline",
  "description",
  "author",
  "repo",
  "homepage",
  "t3Versions",
  "tags",
  "install",
  "highlights",
  "screenshots",
  "updatedAt",
]);

const REQUIRED_TOP_LEVEL_KEYS = [
  "name",
  "title",
  "tagline",
  "description",
  "author",
  "repo",
  "t3Versions",
  "tags",
  "install",
  "updatedAt",
];

const ALLOWED_AUTHOR_KEYS = new Set(["name", "handle", "twitter", "url"]);
const ALLOWED_INSTALL_KEYS = new Set(["type", "url", "sha256", "builds"]);
const ALLOWED_INSTALL_TYPES = new Set(["github-release", "url", "llms"]);
const NAME_PATTERN = /^[a-z0-9][a-z0-9.-]{0,63}$/;
const TAG_PATTERN = /^[a-z0-9][a-z0-9-]{0,23}$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function validateFrontendManifest(manifest) {
  const errors = [];
  if (!isPlainObject(manifest)) return ["Manifest root must be a JSON object."];
  for (const key of Object.keys(manifest)) {
    if (!ALLOWED_TOP_LEVEL_KEYS.has(key)) errors.push(`Unknown top-level key: ${key}`);
  }
  for (const key of REQUIRED_TOP_LEVEL_KEYS) {
    if (!(key in manifest)) errors.push(`Missing required key: ${key}`);
  }
  if (typeof manifest.name !== "string" || !NAME_PATTERN.test(manifest.name)) {
    errors.push('Invalid "name".');
  }
  if (typeof manifest.title !== "string" || manifest.title.length < 1 || manifest.title.length > 64) {
    errors.push('Invalid "title".');
  }
  if (typeof manifest.tagline !== "string" || manifest.tagline.length < 4 || manifest.tagline.length > 140) {
    errors.push('Invalid "tagline".');
  }
  if (typeof manifest.description !== "string" || manifest.description.length < 10 || manifest.description.length > 2000) {
    errors.push('Invalid "description".');
  }
  if (!isPlainObject(manifest.author)) {
    errors.push('"author" must be an object.');
  } else {
    for (const k of Object.keys(manifest.author)) {
      if (!ALLOWED_AUTHOR_KEYS.has(k)) errors.push(`Unknown author key: ${k}`);
    }
  }
  if (typeof manifest.repo !== "string" || !manifest.repo.startsWith("https://")) {
    errors.push('"repo" must start with https://.');
  }
  if (!Array.isArray(manifest.t3Versions) || manifest.t3Versions.length < 1) {
    errors.push('"t3Versions" must be a non-empty array.');
  }
  if (
    !Array.isArray(manifest.tags) ||
    manifest.tags.length < 1 ||
    manifest.tags.length > 8 ||
    manifest.tags.some((t) => typeof t !== "string" || !TAG_PATTERN.test(t))
  ) {
    errors.push('Invalid "tags".');
  }
  if (!isPlainObject(manifest.install)) {
    errors.push('"install" must be an object.');
  } else {
    for (const k of Object.keys(manifest.install)) {
      if (!ALLOWED_INSTALL_KEYS.has(k)) errors.push(`Unknown install key: ${k}`);
    }
    if (!ALLOWED_INSTALL_TYPES.has(manifest.install.type)) {
      errors.push('Invalid "install.type".');
    }
    if (typeof manifest.install.url !== "string" || !manifest.install.url.startsWith("https://")) {
      errors.push('Invalid "install.url".');
    }
    if (typeof manifest.install.sha256 !== "string" || !SHA256_PATTERN.test(manifest.install.sha256)) {
      errors.push('Invalid "install.sha256".');
    }
  }
  if (typeof manifest.updatedAt !== "string" || !DATE_PATTERN.test(manifest.updatedAt)) {
    errors.push('Invalid "updatedAt".');
  }
  return errors;
}

function computeFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

function todayUtcIsoDate() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-${String(now.getUTCDate()).padStart(2, "0")}`;
}

function verifyArchiveRootHasIndexHtml(archivePath) {
  const list = spawnSync("tar", ["-tzf", archivePath], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (list.status !== 0) {
    throw new Error(`tar -tzf failed: ${(list.stderr || "").trim()}`);
  }
  const entries = (list.stdout || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!entries.some((e) => e === "index.html" || e === "./index.html")) {
    throw new Error("Archive does not contain index.html at root.");
  }
  return entries.length;
}

async function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const argv = process.argv.slice(2);
  let version = String(pkg.version || "0.1.0").replace(/^v/, "");
  let t3Version = "";
  let updateManifest = false;
  let validateOnly = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--update-manifest") updateManifest = true;
    else if (arg === "--validate-only") validateOnly = true;
    else if (arg === "--version") version = String(argv[++i] || version).replace(/^v/, "");
    else if (arg === "--t3-version") t3Version = String(argv[++i] || "").trim();
  }

  const distDir = path.join(REPO_ROOT, "dist");
  const outDir = path.join(REPO_ROOT, "release");
  const manifestPath = path.join(REPO_ROOT, "t3", "orchestration-presets.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

  if (validateOnly) {
    const errs = validateFrontendManifest(manifest);
    if (errs.length > 0) throw new Error(errs.join("\n"));
    console.log(`[package-release] Manifest schema OK: ${manifestPath}`);
    return;
  }

  if (!fs.existsSync(path.join(distDir, "index.html"))) {
    throw new Error(`Missing ${path.join(distDir, "index.html")}. Run npm run build:frontend first.`);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const archiveName = `orchestration-presets-v${version}.tar.gz`;
  const archivePath = path.join(outDir, archiveName);
  if (fs.existsSync(archivePath)) fs.rmSync(archivePath, { force: true });

  const tarResult = spawnSync("tar", ["-czf", archivePath, "-C", distDir, "."], {
    stdio: "inherit",
  });
  if (tarResult.status !== 0) throw new Error(`tar -czf failed with code ${tarResult.status}`);

  const entryCount = verifyArchiveRootHasIndexHtml(archivePath);
  const sha256 = await computeFileSha256(archivePath);
  const mb = (fs.statSync(archivePath).size / (1024 * 1024)).toFixed(2);
  console.log(`[package-release] Archive OK: ${archivePath} (${entryCount} entries, ${mb} MB)`);
  console.log(`[package-release] SHA-256: ${sha256}`);

  if (updateManifest) {
    const next = structuredClone(manifest);
    if (t3Version) {
      next.t3Versions = [t3Version, ...(next.t3Versions || []).filter((v) => v !== t3Version)];
    }
    next.install = {
      type: "github-release",
      url: `${next.repo}/releases/download/v${version}/${archiveName}`,
      sha256,
    };
    next.updatedAt = todayUtcIsoDate();
    const errs = validateFrontendManifest(next);
    if (errs.length > 0) throw new Error(errs.join("\n"));
    fs.writeFileSync(manifestPath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
    console.log(`[package-release] Updated manifest: ${manifestPath}`);
  }
}

main().catch((error) => {
  console.error(`[package-release] FAILED: ${error.message}`);
  process.exit(1);
});
