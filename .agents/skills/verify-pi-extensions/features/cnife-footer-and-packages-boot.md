# Custom two-line footer & all-packages boot

`@cnife/pi-footer` 将 `pi` 底部替换为两行纯 ASCII+Unicode 的工作区与模型状态栏，同时仓库内全部 10 个 `packages/` 产品包（11 个扩展入口）应当能在同一空 `agent-dir` 下无报错共载。

## Sub-features

- `cnife-footer-render` 单独加载 `@cnife/pi-footer` 时，底部渲染两行状态栏：第一行含目录名与当前 git 分支，第二行含模型与思考级别占位。
- `all-packages-coboot` 同时加载 `packages/` 下全部 11 个扩展入口，启动无报错且所有扩展名出现在 `[Extensions]` 列表。
- `footer-precedence` 共载 `cnife-footer` 与 `inference-speed` 时，自定义 footer 接管底部且不渲染 `inference-speed` 的 `setStatus` 行。

## How to get to it (user POV)

- 单独安装并运行 `@cnife/pi-footer`：`pi --no-extensions -e packages/cnife-footer/extensions/cnife-footer.ts`。
- 在同一 `pi` 会话中同时加载多个 `@cnife/pi-*` 产品包，观察启动 `[Extensions]` 清单与底部状态栏。

## Driving it with verify-pi

Preconditions:

- 已运行 `verify-pi init`，`STATE="$WORK_DIR/state.json"`，`EVIDENCE="$EVIDENCE_DIR/cnife-footer-and-packages-boot"`。
- 仓库工作区位于有效 git 分支（用 `git -C "$REPO" rev-parse --abbrev-ref HEAD` 获取当前分支名 `<branch>`）。
- **验证独立两行 footer。** 单独加载 `cnife-footer` 并体检。运行 `"$VERIFY_PI" start --state "$STATE" --name footer --ext "$REPO/packages/cnife-footer/extensions/cnife-footer.ts" --ready-text "unknown/unknown · off · ?"` 与 `"$VERIFY_PI" doctor --state "$STATE" --name footer --out "$EVIDENCE/doctor-footer.json"`。抓取 `"$VERIFY_PI" capture --state "$STATE" --name footer --out "$EVIDENCE/01-cnife-footer.txt"`，确认底部倒数两行分别为 `pi-extensions · <branch>`（脏工作区时附 `*N`）与 `unknown/unknown · off · ?`。
- **全量共载 10 个产品包。** 停掉单扩展会话，一次性以 `-e` 加载 `packages/` 全部 11 个扩展入口并体检。运行 `"$VERIFY_PI" stop --state "$STATE" --name footer`、`"$VERIFY_PI" start --state "$STATE" --name allpkgs --ext "$REPO/packages/agent-loop-reflection/extensions/index.ts" --ext "$REPO/packages/auto-naming-session/extensions/index.ts" --ext "$REPO/packages/cnife-footer/extensions/cnife-footer.ts" --ext "$REPO/packages/execute-python/extensions/execute-python.ts" --ext "$REPO/packages/inference-speed/extensions/inference-speed.ts" --ext "$REPO/packages/inline-skill-completion/extensions/inline-skill-completion.ts" --ext "$REPO/packages/miscs/extensions/debug-request-body.ts" --ext "$REPO/packages/miscs/extensions/exit.ts" --ext "$REPO/packages/nmem/extensions/nmem.ts" --ext "$REPO/packages/prune-context/extensions/index.ts" --ext "$REPO/packages/skills-injection/extensions/index.ts"` 与 `"$VERIFY_PI" doctor --state "$STATE" --name allpkgs --out "$EVIDENCE/doctor-allpkgs.json"`。`doctor` 输出 `"ok": true`（`boot_errors: []`）。
- **核对扩展清单与 footer 优先级。** 抓取 `"$VERIFY_PI" capture --state "$STATE" --name allpkgs --out "$EVIDENCE/02-all-packages.txt"`。视口 `[Extensions]` 同时包含 11 个入口名称，底部仍为 `cnife-footer` 两行样式，不出现 `--.-T/s FT -.-s`。

## Gotchas

- `packages/miscs` 暴露 2 个独立扩展文件（`debug-request-body.ts`、`exit.ts`），因此 10 个产品包共对应 11 个 `-e` 入口；漏掉其中任一文件会导致共载覆盖不完整。
- `cnife-footer` 使用 `ctx.ui.setFooter(...)` 整体接管底部渲染，会覆盖 `setStatus` 注册的状态条（如 `inference-speed`）；这是预期优先级，验证 `setStatus` 型扩展时须避免同载 `cnife-footer`。
- `cnife-footer` 的目录名与 git 分支来自启动时的 `cwd`；若通过 `--cwd` 切到非 git 目录，第一行只显示目录名而不显示分支段。
