#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const EXPECTED_WORKSPACES = ["packages/*"];
const PACKAGE_NAME_PATTERN = /^@cnife\/pi-[a-z0-9][a-z0-9-]*$/;
const REQUIRED_PACKAGE_FILES = ["README.md", "package.json"];
const RUNTIME_DEPENDENCY_EXCEPTIONS = new Map([
  ["packages/nmem", new Set(["@toon-format/toon"])],
  ["packages/prune-context", new Set(["@toon-format/toon"])],
]);

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function listDirs(path) {
  if (!existsSync(path)) return [];
  return readdirSync(path).filter((name) =>
    statSync(join(path, name)).isDirectory(),
  );
}

function listTsFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      return name === "node_modules" ? [] : listTsFiles(full);
    }
    return name.endsWith(".ts") ? [full] : [];
  });
}

function collectPackageNames(dir) {
  return listDirs(dir).flatMap((name) => {
    const pkgPath = join(dir, name, "package.json");
    if (!existsSync(pkgPath)) return [];
    const pkg = readJson(pkgPath);
    return typeof pkg.name === "string" ? [pkg.name] : [];
  });
}

function workspaceMatch(pattern, path) {
  const escaped = pattern
    .replaceAll(".", "\\.")
    .replaceAll("*", "[^/]*")
    .replaceAll("?", "[^/]");
  return new RegExp(`^${escaped}$`).test(path);
}

export function validateRepo(root) {
  const violations = [];
  const checked = [];
  const rootPkgPath = join(root, "package.json");
  if (!existsSync(rootPkgPath)) {
    return {
      violations: ["root package.json missing"],
      checked,
    };
  }
  const rootPkg = readJson(rootPkgPath);
  const workspaces = rootPkg.workspaces;
  if (
    !Array.isArray(workspaces) ||
    JSON.stringify(workspaces) !== JSON.stringify(EXPECTED_WORKSPACES)
  ) {
    violations.push(
      `root workspaces must be ${JSON.stringify(EXPECTED_WORKSPACES)}, got ${JSON.stringify(workspaces)}`,
    );
  }
  if (rootPkg.private !== true) {
    violations.push("root package.json must be private");
  }
  const piExtensions = rootPkg.pi?.extensions;
  const piSkills = rootPkg.pi?.skills;
  if (!Array.isArray(piExtensions) || !Array.isArray(piSkills)) {
    violations.push(
      "root package.json pi manifest must define extensions and skills arrays",
    );
  } else {
    for (const entry of [...piExtensions, ...piSkills]) {
      if (typeof entry !== "string" || !entry.startsWith("personal/")) {
        violations.push(
          `root pi manifest entry ${JSON.stringify(entry)} must target personal/`,
        );
      }
    }
  }

  const archiveDir = join(root, "archive");
  const archiveDirs = listDirs(archiveDir);
  const archiveNames = new Set(collectPackageNames(archiveDir));
  for (const dir of archiveDirs) {
    const rel = `archive/${dir}`;
    for (const pattern of Array.isArray(workspaces) ? workspaces : []) {
      if (typeof pattern === "string" && workspaceMatch(pattern, rel)) {
        violations.push(
          `archive layer ${rel} is matched by workspace pattern ${JSON.stringify(pattern)}`,
        );
      }
    }
  }
  const rootDepNames = new Set([
    ...Object.keys(rootPkg.dependencies ?? {}),
    ...Object.keys(rootPkg.devDependencies ?? {}),
    ...Object.keys(rootPkg.optionalDependencies ?? {}),
  ]);
  for (const name of archiveNames) {
    if (rootDepNames.has(name)) {
      violations.push(
        `archive package ${name} must not be referenced by root dependencies`,
      );
    }
  }
  const publishPath = join(root, ".github/workflows/publish.yml");
  if (
    existsSync(publishPath) &&
    readFileSync(publishPath, "utf8").includes("archive/")
  ) {
    violations.push("publish workflow must not reference archive/");
  }

  const packagesDir = join(root, "packages");
  const rootLockPath = join(root, "package-lock.json");
  const rootLock = existsSync(rootLockPath) ? readJson(rootLockPath) : null;
  if (!rootLock) {
    violations.push("root package-lock.json missing");
  }
  const activeNames = new Map();
  for (const dir of listDirs(packagesDir)) {
    const rel = `packages/${dir}`;
    const pkgRoot = join(packagesDir, dir);
    for (const file of REQUIRED_PACKAGE_FILES) {
      if (!existsSync(join(pkgRoot, file))) {
        violations.push(`${rel} missing required file ${file}`);
      }
    }
    const pkgPath = join(pkgRoot, "package.json");
    if (!existsSync(pkgPath)) continue;
    const pkg = readJson(pkgPath);
    if (typeof pkg.name !== "string" || !PACKAGE_NAME_PATTERN.test(pkg.name)) {
      violations.push(
        `${rel} package name ${JSON.stringify(pkg.name)} must match @cnife/pi-<name>`,
      );
    } else if (activeNames.has(pkg.name)) {
      violations.push(
        `${rel} package name ${pkg.name} duplicates ${activeNames.get(pkg.name)}`,
      );
    } else {
      activeNames.set(pkg.name, rel);
    }
    if (pkg.private !== false) {
      violations.push(`${rel} product package must set "private": false`);
    }
    const extensions = pkg.pi?.extensions;
    if (
      !Array.isArray(extensions) ||
      extensions.length !== 1 ||
      extensions[0] !== "./extensions"
    ) {
      violations.push(`${rel} pi.extensions must be ["./extensions"]`);
    }
    const extDir = join(pkgRoot, "extensions");
    if (!existsSync(extDir) || !statSync(extDir).isDirectory()) {
      violations.push(`${rel} missing extensions/ directory`);
    } else if (listTsFiles(extDir).length === 0) {
      violations.push(`${rel} extensions/ must contain at least one .ts file`);
    }
    const peer = pkg.peerDependencies;
    if (
      !peer ||
      peer["@earendil-works/pi-coding-agent"] !== "*" ||
      typeof peer !== "object"
    ) {
      violations.push(
        `${rel} must declare peerDependencies["@earendil-works/pi-coding-agent"] = "*"`,
      );
    }
    const allowedDeps = RUNTIME_DEPENDENCY_EXCEPTIONS.get(rel) ?? new Set();
    for (const dep of Object.keys(pkg.dependencies ?? {})) {
      if (!allowedDeps.has(dep)) {
        violations.push(
          `${rel} runtime dependency ${JSON.stringify(dep)} is not allowed; use peerDependencies`,
        );
      }
    }
    if (rootLock) {
      const lockEntry = rootLock.packages?.[rel];
      if (!lockEntry) {
        violations.push(`${rel} missing from root package-lock.json`);
      } else {
        if (lockEntry.name !== pkg.name) {
          violations.push(
            `${rel} lock name ${lockEntry.name} differs from package.json ${pkg.name}`,
          );
        }
        if (lockEntry.version !== pkg.version) {
          violations.push(
            `${rel} lock version ${lockEntry.version} differs from package.json ${pkg.version}`,
          );
        }
      }
    }
    const ownLockPath = join(pkgRoot, "package-lock.json");
    if (existsSync(ownLockPath)) {
      const ownLock = readJson(ownLockPath);
      if (ownLock.name !== pkg.name || ownLock.version !== pkg.version) {
        violations.push(
          `${rel}/package-lock.json name/version differs from package.json`,
        );
      }
    }
    checked.push(rel);
  }
  for (const name of archiveNames) {
    if (activeNames.has(name)) {
      violations.push(
        `archive package ${name} collides with active ${activeNames.get(name)}`,
      );
    }
  }
  return { violations, checked };
}

function main() {
  const args = process.argv.slice(2);
  const rootIndex = args.indexOf("--root");
  const customRoot = rootIndex >= 0 ? args[rootIndex + 1] : undefined;
  const root = customRoot
    ? resolve(customRoot)
    : join(dirname(fileURLToPath(import.meta.url)), "..");
  const { violations, checked } = validateRepo(root);
  console.log("check-repo-structure:");
  for (const item of checked) console.log(`  ok  ${item}`);
  if (violations.length > 0) {
    console.error("\n✗ repository structure violations:");
    for (const violation of violations) console.error(`  - ${violation}`);
    process.exit(1);
  }
  console.log("\n✓ repository layers and package structure are valid");
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
) {
  main();
}
