#!/usr/bin/env node
/**
 * Isolated Overlay Build Script for t3-orchestration-presets.
 *
 * Exports clean upstream T3 Code files from a git ref into a temporary staging
 * directory, reuses upstream node_modules via Windows-safe Shadow Junctions
 * (re-binding @t3tools/* workspace packages to the clean staged copies), applies
 * the pure-frontend orchestration overlay files and 4 anchor patches, builds
 * apps/web with `vp build`, atomically syncs `dist/`, audits the output for
 * security/privacy leaks, and asserts zero mutation of the upstream working tree.
 */

import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const ARCHIVE_CANDIDATE_PATHS = [
  "assets",
  "apps/web",
  "packages",
  "scripts",
  "third-party-licenses",
  "third-party-licenses.config.json",
  "tsconfig.base.json",
  "tsconfig.effect.json",
  "package.json",
  "pnpm-workspace.yaml",
  "pnpm-lock.yaml",
  "apps/server/package.json",
  "apps/server/src/device/deviceToolVersions.json",
  "apps/desktop/package.json",
  "native/libghostty-vt/LICENSE",
  "apps/mobile/modules/t3-source-text/LICENSE",
  "apps/mobile/modules/t3-composer-editor/LICENSE",
  "apps/mobile/modules/t3-highlights/Vendor/wasm2c/LICENSE",
  "apps/mobile/modules/t3-highlights/Vendor/simde/LICENSE",
];

const SKIP_NODE_MODULES_ENTRIES = new Set([
  ".vite",
  ".vite-temp",
  ".vitest-cache",
  ".cache",
]);

const TEXT_AUDIT_EXTENSIONS = new Set([
  ".html",
  ".htm",
  ".js",
  ".mjs",
  ".cjs",
  ".css",
  ".json",
  ".webmanifest",
  ".svg",
  ".txt",
  ".xml",
]);

const FORBIDDEN_FILENAME_PATTERNS = [
  /^\.env(?:\..+)?$/i,
  /\.(?:pem|key|p12|pfx|jks|keystore)$/i,
  /^(?:id_rsa|id_ed25519|id_ecdsa)(?:\.pub)?$/i,
];

const PRIVATE_KEY_HEADER_REGEX =
  /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/;

function printUsage() {
  console.log(`Usage: node scripts/build-frontend.mjs [options]

Options:
  --upstream-repo <path>  Path to upstream T3 Code repo
                          (default: $T3_UPSTREAM_REPO or ~/Documents/t3code-custom)
  --ref <gitRef>          Git ref to archive from upstream repo (default: HEAD)
  --out <dir>             Output directory for built frontend (default: <repo>/dist)
  --stage <dir>           Staging directory
  --keep-staging          Keep staging directory after build completes
  -h, --help              Show this help message
`);
}

function parseArgs(argv) {
  const options = {
    upstreamRepo: process.env.T3_UPSTREAM_REPO?.trim() || "",
    ref: "HEAD",
    outDir: path.join(REPO_ROOT, "dist"),
    stageDir: "",
    keepStaging: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      options.help = true;
    } else if (arg === "--keep-staging") {
      options.keepStaging = true;
    } else if (arg === "--upstream-repo") {
      options.upstreamRepo = requireArgValue(argv, ++i, arg);
    } else if (arg.startsWith("--upstream-repo=")) {
      options.upstreamRepo = arg.slice("--upstream-repo=".length);
    } else if (arg === "--ref") {
      options.ref = requireArgValue(argv, ++i, arg);
    } else if (arg.startsWith("--ref=")) {
      options.ref = arg.slice("--ref=".length);
    } else if (arg === "--out") {
      options.outDir = path.resolve(requireArgValue(argv, ++i, arg));
    } else if (arg.startsWith("--out=")) {
      options.outDir = path.resolve(arg.slice("--out=".length));
    } else if (arg === "--stage") {
      options.stageDir = path.resolve(requireArgValue(argv, ++i, arg));
    } else if (arg.startsWith("--stage=")) {
      options.stageDir = path.resolve(arg.slice("--stage=".length));
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!options.upstreamRepo) {
    const localUpstream = path.join(REPO_ROOT, "upstream", "t3code");
    options.upstreamRepo = fs.existsSync(localUpstream)
      ? localUpstream
      : path.join(os.homedir(), "Documents", "t3code-custom");
  }
  options.upstreamRepo = path.resolve(options.upstreamRepo);

  if (!options.stageDir) {
    options.stageDir = resolveDefaultStageDir();
  }

  return options;
}

function requireArgValue(argv, index, flag) {
  const value = argv[index];
  if (!value || value.startsWith("-")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function resolveDefaultStageDir() {
  if (process.platform === "win32") {
    const winTmpRoot = "C:\\t3build-tmp";
    try {
      fs.mkdirSync(winTmpRoot, { recursive: true });
      return path.join(winTmpRoot, "t3-orchestration-presets-stage");
    } catch {
      // Fall back to os.tmpdir().
    }
  }
  return path.join(os.tmpdir(), "t3-orchestration-presets-stage");
}

function resolvePortableToolchainDirs() {
  const home = os.homedir();
  const candidates = [
    path.join(home, ".ai-rules", "toolchains", "node-26.15.1"),
    path.join(home, ".ai-rules", "toolchains", "pnpm12", "node_modules", ".bin"),
  ];
  return candidates.filter((dir) => fs.existsSync(dir));
}

function parseNodeMajorMinor(versionStr) {
  const match = /^v?(\d+)\.(\d+)/.exec(versionStr.trim());
  if (!match) return { major: 0, minor: 0 };
  return { major: Number(match[1]), minor: Number(match[2]) };
}

function isModernNode(versionStr) {
  const { major, minor } = parseNodeMajorMinor(versionStr);
  return major > 22 || (major === 22 && minor >= 18);
}

function resolveNodeExecutable() {
  const portableNodeDir = path.join(os.homedir(), ".ai-rules", "toolchains", "node-26.15.1");
  const portableNodeExe = path.join(
    portableNodeDir,
    process.platform === "win32" ? "node.exe" : "node",
  );
  if (isModernNode(process.version)) {
    return process.execPath;
  }
  if (fs.existsSync(portableNodeExe)) {
    return portableNodeExe;
  }
  return process.execPath;
}

function gitStatusPorcelain(repoDir) {
  return execFileSync("git", ["-C", repoDir, "status", "--porcelain=v1"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function assertGitRepoAndRef(upstreamRepo, ref) {
  if (!fs.existsSync(upstreamRepo)) {
    throw new Error(
      `Upstream repository not found: ${upstreamRepo}\n` +
        `Pass --upstream-repo <path> or set T3_UPSTREAM_REPO.`,
    );
  }
  try {
    const inside = execFileSync(
      "git",
      ["-C", upstreamRepo, "rev-parse", "--is-inside-work-tree"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ).trim();
    if (inside !== "true") {
      throw new Error("not inside a git work tree");
    }
  } catch (error) {
    throw new Error(`Invalid upstream git repository (${upstreamRepo}): ${error.message}`);
  }

  try {
    return execFileSync(
      "git",
      ["-C", upstreamRepo, "rev-parse", "--verify", `${ref}^{commit}`],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ).trim();
  } catch (error) {
    throw new Error(`Could not resolve ref "${ref}" in ${upstreamRepo}: ${error.message}`);
  }
}

function filterExistingArchivePaths(upstreamRepo, ref, candidates) {
  const output = execFileSync(
    "git",
    ["-C", upstreamRepo, "ls-tree", "--name-only", ref, "--", ...candidates],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  const existing = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (existing.length === 0) {
    throw new Error(`No matching paths found in ${upstreamRepo}@${ref} for archive.`);
  }
  return existing;
}

function archiveToStaging(upstreamRepo, ref, paths, stageDir) {
  return new Promise((resolve, reject) => {
    const git = spawn(
      "git",
      ["-C", upstreamRepo, "archive", "--format=tar", ref, "--", ...paths],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    const tar = spawn("tar", ["-xf", "-", "-C", stageDir], {
      stdio: ["pipe", "inherit", "pipe"],
    });

    let gitStderr = "";
    let tarStderr = "";
    let gitCode = null;
    let tarCode = null;
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      try { git.kill(); } catch { /* ignore */ }
      try { tar.kill(); } catch { /* ignore */ }
      reject(err);
    };

    const maybeDone = () => {
      if (settled || gitCode === null || tarCode === null) return;
      settled = true;
      if (gitCode !== 0) {
        reject(new Error(`git archive failed (exit ${gitCode}): ${gitStderr.trim()}`));
        return;
      }
      if (tarCode !== 0) {
        reject(new Error(`tar extract failed (exit ${tarCode}): ${tarStderr.trim()}`));
        return;
      }
      resolve();
    };

    git.stderr.on("data", (chunk) => { gitStderr += chunk.toString(); });
    tar.stderr.on("data", (chunk) => { tarStderr += chunk.toString(); });
    git.on("error", (err) => fail(new Error(`Failed to start git archive: ${err.message}`)));
    tar.on("error", (err) => fail(new Error(`Failed to start tar: ${err.message}`)));
    tar.stdin.on("error", (err) => {
      if (err.code !== "EPIPE") fail(new Error(`tar stdin error: ${err.message}`));
    });

    git.stdout.pipe(tar.stdin);
    git.on("close", (code) => { gitCode = code ?? 1; maybeDone(); });
    tar.on("close", (code) => { tarCode = code ?? 1; maybeDone(); });
  });
}

function unlinkReparsePoint(linkPath) {
  try {
    fs.unlinkSync(linkPath);
  } catch {
    try { fs.rmdirSync(linkPath); } catch { /* ignore */ }
  }
}

function unlinkNodeModulesJunctions(nodeModulesDir) {
  if (!fs.existsSync(nodeModulesDir)) return;
  let entries;
  try { entries = fs.readdirSync(nodeModulesDir); } catch { return; }
  for (const name of entries) {
    const entryPath = path.join(nodeModulesDir, name);
    let lst;
    try { lst = fs.lstatSync(entryPath); } catch { continue; }
    if (lst.isSymbolicLink()) {
      unlinkReparsePoint(entryPath);
    } else if (name === "@t3tools" && lst.isDirectory()) {
      let scopeEntries = [];
      try { scopeEntries = fs.readdirSync(entryPath); } catch { /* ignore */ }
      for (const scopedName of scopeEntries) {
        const scopedPath = path.join(entryPath, scopedName);
        try {
          if (fs.lstatSync(scopedPath).isSymbolicLink()) {
            unlinkReparsePoint(scopedPath);
          }
        } catch { /* ignore */ }
      }
    }
  }
}

function safeRemoveStaging(stageDir) {
  if (!fs.existsSync(stageDir)) return;
  unlinkNodeModulesJunctions(path.join(stageDir, "node_modules"));
  unlinkNodeModulesJunctions(path.join(stageDir, "apps", "web", "node_modules"));
  const packagesDir = path.join(stageDir, "packages");
  if (fs.existsSync(packagesDir)) {
    for (const entry of fs.readdirSync(packagesDir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        unlinkNodeModulesJunctions(path.join(packagesDir, entry.name, "node_modules"));
      }
    }
  }
  fs.rmSync(stageDir, { recursive: true, force: true });
}

function createDirLink(targetDir, linkPath) {
  const linkType = process.platform === "win32" ? "junction" : "dir";
  fs.symlinkSync(path.resolve(targetDir), linkPath, linkType);
}

function linkNodeModulesShadow(upstreamNodeModulesDir, stageNodeModulesDir, stagePackagesDir) {
  if (!fs.existsSync(upstreamNodeModulesDir)) return 0;
  fs.mkdirSync(stageNodeModulesDir, { recursive: true });
  const entries = fs.readdirSync(upstreamNodeModulesDir, { withFileTypes: true });
  let linkedCount = 0;

  for (const entry of entries) {
    if (SKIP_NODE_MODULES_ENTRIES.has(entry.name)) continue;
    const srcPath = path.join(upstreamNodeModulesDir, entry.name);
    const dstPath = path.join(stageNodeModulesDir, entry.name);

    if (entry.name === "@t3tools") {
      fs.mkdirSync(dstPath, { recursive: true });
      const scopeEntries = fs.readdirSync(srcPath, { withFileTypes: true });
      for (const scoped of scopeEntries) {
        const scopedSrc = path.join(srcPath, scoped.name);
        const scopedDst = path.join(dstPath, scoped.name);
        const stagedPkgDir = path.join(stagePackagesDir, scoped.name);
        if (fs.existsSync(stagedPkgDir) && fs.statSync(stagedPkgDir).isDirectory()) {
          createDirLink(stagedPkgDir, scopedDst);
          linkedCount += 1;
        } else {
          let stat;
          try { stat = fs.statSync(scopedSrc); } catch { continue; }
          if (stat.isDirectory()) {
            createDirLink(fs.realpathSync(scopedSrc), scopedDst);
            linkedCount += 1;
          } else if (stat.isFile()) {
            fs.copyFileSync(scopedSrc, scopedDst);
          }
        }
      }
      continue;
    }

    let stat;
    try { stat = fs.statSync(srcPath); } catch { continue; }
    if (stat.isDirectory()) {
      createDirLink(fs.realpathSync(srcPath), dstPath);
      linkedCount += 1;
    } else if (stat.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
  return linkedCount;
}

function setupAllShadowJunctions(upstreamRepo, stageDir) {
  const stagePackagesDir = path.join(stageDir, "packages");
  let totalLinks = 0;
  const rootNm = path.join(upstreamRepo, "node_modules");
  if (!fs.existsSync(rootNm)) {
    throw new Error(
      `Upstream node_modules not found at ${rootNm}. Run pnpm install in the upstream repo first.`,
    );
  }
  totalLinks += linkNodeModulesShadow(rootNm, path.join(stageDir, "node_modules"), stagePackagesDir);
  totalLinks += linkNodeModulesShadow(
    path.join(upstreamRepo, "apps", "web", "node_modules"),
    path.join(stageDir, "apps", "web", "node_modules"),
    stagePackagesDir,
  );
  if (fs.existsSync(stagePackagesDir)) {
    for (const pkgEntry of fs.readdirSync(stagePackagesDir, { withFileTypes: true })) {
      if (!pkgEntry.isDirectory()) continue;
      const upstreamPkgNm = path.join(upstreamRepo, "packages", pkgEntry.name, "node_modules");
      if (fs.existsSync(upstreamPkgNm)) {
        totalLinks += linkNodeModulesShadow(
          upstreamPkgNm,
          path.join(stagePackagesDir, pkgEntry.name, "node_modules"),
          stagePackagesDir,
        );
      }
    }
  }
  return totalLinks;
}

function countFilesRecursive(dir) {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    count += entry.isDirectory() ? countFilesRecursive(full) : 1;
  }
  return count;
}

function atomicSyncDirectory(srcDir, destDir) {
  const parentDir = path.dirname(destDir);
  fs.mkdirSync(parentDir, { recursive: true });
  const suffix = `${process.pid}-${Date.now()}`;
  const tempDest = `${destDir}.tmp-${suffix}`;
  const backupDest = `${destDir}.bak-${suffix}`;

  fs.rmSync(tempDest, { recursive: true, force: true });
  fs.cpSync(srcDir, tempDest, { recursive: true, dereference: true });

  const hadExisting = fs.existsSync(destDir);
  try {
    if (hadExisting) fs.renameSync(destDir, backupDest);
    fs.renameSync(tempDest, destDir);
  } catch (error) {
    if (hadExisting && !fs.existsSync(destDir) && fs.existsSync(backupDest)) {
      try { fs.renameSync(backupDest, destDir); } catch { /* ignore */ }
    }
    fs.rmSync(tempDest, { recursive: true, force: true });
    throw error;
  }

  if (hadExisting && fs.existsSync(backupDest)) {
    fs.rmSync(backupDest, { recursive: true, force: true });
  }
}

function buildPersonalPathPatterns() {
  const patterns = [];
  const home = os.homedir();
  if (home && home.length >= 6 && home !== "/" && home !== "\\") {
    const variants = new Set([
      home,
      home.replaceAll("\\", "/"),
      home.replaceAll("/", "\\"),
      home.replaceAll("\\", "\\\\"),
    ]);
    for (const v of variants) {
      const escaped = v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      patterns.push({
        label: "home directory path",
        regex: new RegExp(escaped, process.platform === "win32" ? "i" : ""),
      });
    }
  }
  try {
    const username = os.userInfo().username;
    if (username && username.length >= 2) {
      const escapedUser = username.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      patterns.push({
        label: "Windows user profile path",
        regex: new RegExp(
          `[A-Za-z]:(?:\\\\|\\\\\\\\|/)Users(?:\\\\|\\\\\\\\|/)${escapedUser}(?:\\\\|\\\\\\\\|/)`,
          "i",
        ),
      });
      patterns.push({
        label: "POSIX home path",
        regex: new RegExp(`/(?:Users|home)/${escapedUser}/`),
      });
    }
  } catch { /* ignore */ }
  return patterns;
}

function auditDistDirectory(distDir) {
  const indexHtml = path.join(distDir, "index.html");
  if (!fs.existsSync(indexHtml)) {
    throw new Error(`Security audit failed: missing ${indexHtml}`);
  }
  const indexStat = fs.lstatSync(indexHtml);
  if (!indexStat.isFile() || indexStat.size === 0) {
    throw new Error(`Security audit failed: ${indexHtml} is not a non-empty regular file`);
  }

  const personalPatterns = buildPersonalPathPatterns();
  const findings = [];
  let fileCount = 0;
  let totalBytes = 0;

  function walk(currentDir) {
    for (const entry of fs.readdirSync(currentDir)) {
      const fullPath = path.join(currentDir, entry);
      const relPath = path.relative(distDir, fullPath).replaceAll("\\", "/");
      const stat = fs.lstatSync(fullPath);
      if (stat.isSymbolicLink()) {
        findings.push(`Symlink/junction found in dist: ${relPath}`);
        continue;
      }
      if (stat.isDirectory()) {
        walk(fullPath);
        continue;
      }
      fileCount += 1;
      totalBytes += stat.size;
      for (const pattern of FORBIDDEN_FILENAME_PATTERNS) {
        if (pattern.test(entry)) {
          findings.push(`Forbidden sensitive file in dist: ${relPath}`);
        }
      }
      const ext = path.extname(entry).toLowerCase();
      if (TEXT_AUDIT_EXTENSIONS.has(ext) && stat.size <= 30 * 1024 * 1024) {
        const content = fs.readFileSync(fullPath, "utf8");
        if (PRIVATE_KEY_HEADER_REGEX.test(content)) {
          findings.push(`Private key material detected in ${relPath}`);
        }
        for (const { label, regex } of personalPatterns) {
          if (regex.test(content)) {
            findings.push(`Leaked ${label} detected in ${relPath}`);
            break;
          }
        }
      }
    }
  }

  walk(distDir);
  if (findings.length > 0) {
    throw new Error(
      `Dist security audit failed with ${findings.length} finding(s):\n` +
        findings.map((f) => `  - ${f}`).join("\n"),
    );
  }
  return { fileCount, totalBytes };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printUsage();
    return;
  }

  const overlayWebDir = path.join(REPO_ROOT, "overlay", "files", "apps", "web");
  const applyPatchesScript = path.join(REPO_ROOT, "overlay", "apply-patches.mjs");
  const commitSha = assertGitRepoAndRef(options.upstreamRepo, options.ref);
  console.log(`[build-frontend] Upstream: ${options.upstreamRepo} @ ${options.ref} (${commitSha.slice(0, 12)})`);
  console.log(`[build-frontend] Staging : ${options.stageDir}`);
  console.log(`[build-frontend] Output  : ${options.outDir}`);

  const statusBefore = gitStatusPorcelain(options.upstreamRepo);

  try {
    safeRemoveStaging(options.stageDir);
    fs.mkdirSync(options.stageDir, { recursive: true });

    const existingPaths = filterExistingArchivePaths(
      options.upstreamRepo,
      options.ref,
      ARCHIVE_CANDIDATE_PATHS,
    );
    console.log(`[build-frontend] Archiving ${existingPaths.length} upstream paths from ${options.ref}...`);
    await archiveToStaging(options.upstreamRepo, options.ref, existingPaths, options.stageDir);

    const linkCount = setupAllShadowJunctions(options.upstreamRepo, options.stageDir);
    console.log(`[build-frontend] Linked ${linkCount} shadow node_modules entries.`);

    const stageWebDir = path.join(options.stageDir, "apps", "web");
    const overlayFileCount = countFilesRecursive(overlayWebDir);
    console.log(`[build-frontend] Copying ${overlayFileCount} overlay file(s) into staging/apps/web...`);
    fs.cpSync(overlayWebDir, stageWebDir, { recursive: true, force: true });

    const nodeExe = resolveNodeExecutable();
    console.log("[build-frontend] Applying overlay anchor patches...");
    const patchResult = spawnSync(
      nodeExe,
      [fs.realpathSync(applyPatchesScript), "--root", options.stageDir],
      { cwd: REPO_ROOT, stdio: "inherit" },
    );
    if (patchResult.error) throw new Error(`Failed to execute apply-patches.mjs: ${patchResult.error.message}`);
    if (patchResult.status !== 0) throw new Error(`overlay/apply-patches.mjs failed with exit code ${patchResult.status}`);

    const webPkg = JSON.parse(fs.readFileSync(path.join(stageWebDir, "package.json"), "utf8"));
    const appVersion = typeof webPkg.version === "string" && webPkg.version.trim()
      ? webPkg.version.trim()
      : "0.1.0";

    const pathEntries = [
      path.join(stageWebDir, "node_modules", ".bin"),
      path.join(options.stageDir, "node_modules", ".bin"),
      path.join(options.upstreamRepo, "node_modules", ".bin"),
      ...resolvePortableToolchainDirs(),
    ].filter((dir) => fs.existsSync(dir));

    const buildTmpDir = path.join(options.stageDir, ".build-tmp");
    fs.mkdirSync(buildTmpDir, { recursive: true });

    const buildEnv = {
      ...process.env,
      PATH: [...pathEntries, process.env.PATH || ""].filter(Boolean).join(path.delimiter),
      VITE_HTTP_URL: "",
      VITE_WS_URL: "",
      T3CODE_WEB_SOURCEMAP: "0",
      APP_VERSION: appVersion,
      TMP: buildTmpDir,
      TEMP: buildTmpDir,
      TMPDIR: buildTmpDir,
    };
    delete buildEnv.T3CODE_BUILT_DEV;
    delete buildEnv.T3CODE_DESKTOP_UPDATE_REPOSITORY;
    delete buildEnv.GITHUB_REPOSITORY;

    console.log(`[build-frontend] Running vp build (APP_VERSION=${appVersion})...`);
    const vpResult = spawnSync("vp", ["build"], {
      cwd: stageWebDir,
      env: buildEnv,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    if (vpResult.error) throw new Error(`Failed to start vp build: ${vpResult.error.message}`);
    if (vpResult.status !== 0) throw new Error(`vp build failed with exit code ${vpResult.status}`);

    const stageDistDir = path.join(stageWebDir, "dist");
    if (!fs.existsSync(path.join(stageDistDir, "index.html"))) {
      throw new Error(`Build succeeded but ${path.join(stageDistDir, "index.html")} is missing.`);
    }
    fs.rmSync(path.join(stageDistDir, ".vite"), { recursive: true, force: true });

    console.log(`[build-frontend] Syncing dist to ${options.outDir}...`);
    atomicSyncDirectory(stageDistDir, options.outDir);

    const audit = auditDistDirectory(options.outDir);
    const mb = (audit.totalBytes / (1024 * 1024)).toFixed(2);
    console.log(`[build-frontend] Security audit passed: ${audit.fileCount} files (${mb} MB), 0 symlinks, 0 leaks.`);
  } finally {
    const statusAfter = gitStatusPorcelain(options.upstreamRepo);
    if (statusAfter !== statusBefore) {
      console.error("[build-frontend] ERROR: Upstream repository git status changed during build!");
      process.exitCode = 1;
    }
    if (!options.keepStaging) {
      safeRemoveStaging(options.stageDir);
    }
  }

  if (process.exitCode && process.exitCode !== 0) {
    throw new Error("Upstream repository cleanliness assertion failed.");
  }
  console.log(`[build-frontend] Done. Built frontend ready at ${options.outDir}`);
}

main().catch((error) => {
  console.error(`[build-frontend] FAILED: ${error.message}`);
  process.exit(1);
});
