import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, test } from "vitest";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const guardPath = join(repoRoot, "scripts/check-repo-structure.mjs");
const fixtures: string[] = [];

function writeJson(path: string, value: unknown) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2));
}

function writeFile(path: string, content = "") {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function createValidRepo() {
  const root = mkdtempSync(join(tmpdir(), "repo-structure-"));
  fixtures.push(root);
  writeJson(join(root, "package.json"), {
    name: "fixture",
    version: "1.0.0",
    private: true,
    workspaces: ["packages/*"],
    pi: {
      extensions: ["personal/*.ts"],
      skills: ["personal/skills/*"],
    },
  });
  writeJson(join(root, "package-lock.json"), {
    packages: {
      "packages/demo": { name: "@cnife/pi-demo", version: "0.1.0" },
    },
  });
  writeFile(join(root, "packages/demo/README.md"), "# demo\n");
  writeJson(join(root, "packages/demo/package.json"), {
    name: "@cnife/pi-demo",
    version: "0.1.0",
    private: false,
    pi: { extensions: ["./extensions"] },
    peerDependencies: { "@earendil-works/pi-coding-agent": "*" },
  });
  writeFile(
    join(root, "packages/demo/extensions/demo.ts"),
    "export default function () {}\n",
  );
  writeJson(join(root, "archive/old/package.json"), {
    name: "@cnife/pi-old",
    version: "0.1.0",
    private: false,
  });
  return root;
}

function runGuard(root: string) {
  return spawnSync(process.execPath, [guardPath, "--root", root], {
    encoding: "utf8",
  });
}

afterEach(() => {
  for (const fixture of fixtures.splice(0)) {
    rmSync(fixture, { recursive: true, force: true });
  }
});

test("合法分层与包结构通过守卫", () => {
  const result = runGuard(createValidRepo());
  expect(result.status).toBe(0);
  expect(result.stdout).toContain(
    "✓ repository layers and package structure are valid",
  );
});

test("workspaces 只允许 packages/*", () => {
  const root = createValidRepo();
  const pkgPath = join(root, "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  pkg.workspaces = ["packages/*", "personal/*"];
  writeJson(pkgPath, pkg);
  const result = runGuard(root);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("root workspaces must be");
});

test("根 pi manifest 不得暴露 personal/ 之外路径", () => {
  const root = createValidRepo();
  writeJson(join(root, "package.json"), {
    name: "fixture",
    version: "1.0.0",
    private: true,
    workspaces: ["packages/*"],
    pi: {
      extensions: ["personal/*.ts", "packages/demo/extensions/demo.ts"],
      skills: ["personal/skills/*"],
    },
  });
  const result = runGuard(root);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("must target personal/");
});

test("包名必须匹配 @cnife/pi-<name>", () => {
  const root = createValidRepo();
  writeJson(join(root, "packages/demo/package.json"), {
    name: "pi-demo",
    version: "0.1.0",
    private: false,
    pi: { extensions: ["./extensions"] },
    peerDependencies: { "@earendil-works/pi-coding-agent": "*" },
  });
  const result = runGuard(root);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("must match @cnife/pi-<name>");
});

test("产品包缺少 README.md 失败", () => {
  const root = createValidRepo();
  rmSync(join(root, "packages/demo/README.md"));
  const result = runGuard(root);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("missing required file README.md");
});

test("产品包缺少 TypeScript 扩展入口失败", () => {
  const root = createValidRepo();
  rmSync(join(root, "packages/demo/extensions/demo.ts"));
  const result = runGuard(root);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("at least one .ts file");
});

test("非例外包禁运行时依赖", () => {
  const root = createValidRepo();
  writeJson(join(root, "packages/demo/package.json"), {
    name: "@cnife/pi-demo",
    version: "0.1.0",
    private: false,
    pi: { extensions: ["./extensions"] },
    peerDependencies: { "@earendil-works/pi-coding-agent": "*" },
    dependencies: { "@toon-format/toon": "^2.3.1" },
  });
  const result = runGuard(root);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("runtime dependency");
});

test("TOON 例外包仅允许声明 @toon-format/toon", () => {
  const root = createValidRepo();
  rmSync(join(root, "packages/demo"), { recursive: true, force: true });
  writeJson(join(root, "packages/nmem/README.md"), "# nmem\n");
  writeJson(join(root, "packages/nmem/package.json"), {
    name: "@cnife/pi-nmem",
    version: "0.1.0",
    private: false,
    pi: { extensions: ["./extensions"] },
    peerDependencies: { "@earendil-works/pi-coding-agent": "*" },
    dependencies: { "@toon-format/toon": "^2.3.1" },
  });
  writeFile(
    join(root, "packages/nmem/extensions/nmem.ts"),
    "export default function () {}\n",
  );
  writeJson(join(root, "package-lock.json"), {
    packages: {
      "packages/nmem": { name: "@cnife/pi-nmem", version: "0.1.0" },
    },
  });
  const ok = runGuard(root);
  expect(ok.status).toBe(0);
  writeJson(join(root, "packages/nmem/package.json"), {
    name: "@cnife/pi-nmem",
    version: "0.1.0",
    private: false,
    pi: { extensions: ["./extensions"] },
    peerDependencies: { "@earendil-works/pi-coding-agent": "*" },
    dependencies: { "@toon-format/toon": "^2.3.1", "left-pad": "1.0.0" },
  });
  const bad = runGuard(root);
  expect(bad.status).toBe(1);
  expect(bad.stderr).toContain("left-pad");
});

test("archive 包不进发布面且不得与活动包重名", () => {
  const root = createValidRepo();
  writeJson(join(root, "archive/old/package.json"), {
    name: "@cnife/pi-demo",
    version: "0.1.0",
    private: false,
  });
  const result = runGuard(root);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("collides with active");
});

test("archive 不得出现在根依赖中", () => {
  const root = createValidRepo();
  writeJson(join(root, "package.json"), {
    name: "fixture",
    version: "1.0.0",
    private: true,
    workspaces: ["packages/*"],
    pi: {
      extensions: ["personal/*.ts"],
      skills: ["personal/skills/*"],
    },
    dependencies: { "@cnife/pi-old": "0.1.0" },
  });
  const result = runGuard(root);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(
    "must not be referenced by root dependencies",
  );
});

test("package.json 与 package-lock.json 版本不一致失败", () => {
  const root = createValidRepo();
  writeJson(join(root, "packages/demo/package.json"), {
    name: "@cnife/pi-demo",
    version: "0.2.0",
    private: false,
    pi: { extensions: ["./extensions"] },
    peerDependencies: { "@earendil-works/pi-coding-agent": "*" },
  });
  const result = runGuard(root);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("lock version 0.1.0 differs");
});

test("当前仓库通过守卫", () => {
  const result = runGuard(repoRoot);
  expect(result.status).toBe(0);
});
