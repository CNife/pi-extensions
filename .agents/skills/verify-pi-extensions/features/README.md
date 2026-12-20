# pi-extensions 验证地图

本目录是 `pi-extensions`（`packages/` 产品包与 `personal/` 个人扩展树）用户可见行为的维护真源。驱动前先读本索引，再按对应功能文件当配方执行。

## 基线前置

- 确认仓库根依赖就绪（存在 `node_modules`，缺失时运行 `npm ci`）。
- 设 `VERIFY_PI="<repo>/.agents/skills/verify-pi-extensions/scripts/verify-pi"`，并确保 `pi`、`tmux`、`node`、`npm`、`python3` 在 `PATH` 中。
- 设独立 `RUN_ID`、`WORK_DIR=/tmp/pi-extensions-verify-$RUN_ID` 与位于 `WORK_DIR` 之外的 `EVIDENCE_DIR=/tmp/pi-extensions-evidence-$RUN_ID`，并发运行不共享状态。
- 运行 `"$VERIFY_PI" gate --repo-root "$REPO" --evidence-dir "$EVIDENCE_DIR"`，确认 `biome`、`tsc --noEmit`、`vitest` 与 `scripts/check-package-files.mjs` 全部退出码为 0。
- 运行 `"$VERIFY_PI" init --run-id "$RUN_ID" --work-dir "$WORK_DIR" --evidence-dir "$EVIDENCE_DIR" --repo-root "$REPO" --seed-skills --seed-session`，从空 `agent/` 与 `sessions/` 目录冷启动。
- 启动目标会话后运行 `"$VERIFY_PI" doctor --state "$WORK_DIR/state.json" --name <session> --out "$EVIDENCE_DIR/<feature>/doctor.json"`，要求全部检查项为 `true`。
- 不驱动不是本次 `state.json` 记录启动的 `pi` 进程，绝不读写用户 `~/.pi/agent`。

## 驱动约定

- 每条配方从空隔离环境或功能前置声明的会话开始。
- 优先用斜杠命令名、快捷键、通知文本、SettingsList 项名与 footer 文本等稳定句柄，不用屏幕坐标或 Tab 次数。
- 命令按字面执行，不改写参数与引号；每次 `send` 传入 `--record "$EVIDENCE_DIR/<feature>/actions.log"`。
- 需要跨重启验证持久化时，用 `verify-pi stop` 结束旧会话并在同一 `agent/` 目录下重新 `verify-pi start`。
- 完成后运行 `verify-pi cleanup --state "$WORK_DIR/state.json" --out "$EVIDENCE_DIR/cleanup.json"` 拆掉本次运行的 tmux 服务器与 `WORK_DIR`，清理不移除 `EVIDENCE_DIR`。

## 取证与跳过上报

- 同时抓取 `doctor.json`、用户动作日志（`actions.log`）与关键阶段视口快照（`capture --out`），不只保留最终屏；清理时保存 `$EVIDENCE_DIR/cleanup.json`。
- 涉及配置文件或会话 JSONL 写入的功能，必须把落盘文件复制到 `$EVIDENCE_DIR/<feature>/` 做第二视角只读核对。
- 每份功能证据目录以功能文件名分目录存放（如 `$EVIDENCE_DIR/personal-root-coload/`），并在验证报告中写明功能 ID 与所用入口。
- 依赖真实联网 LLM 响应才能触发的子路径（例如流式 TPS 数值、自动生成会话标题、高上下文自动触发压缩），离线空目录运行须明确标记为未满足前置，并指向 `extension-e2e-test`（Herdr 环境）补充验证；不得把离线占位态报成实模型路径已验证。

## 功能文件契约

每个功能文件以 H1 标题开头，接一段描述用户可见行为的文字，然后严格按顺序使用四个 H2：

1. `Sub-features`：短 ID 加一行行为说明。
2. `How to get to it (user POV)`：列出每个用户入口。
3. `Driving it with verify-pi`：以 `Preconditions:` 开头，用带标签的 bullet 把每个用户动作与确切命令、可观察结果配对。
4. `Gotchas`：会浪费或作废一次验证的陷阱。

地图只描述用户路径、稳定句柄、必需状态、确切命令和可观察证据。

## 功能

- [Personal root package co-load](./personal-root-coload.md) 覆盖根包 `-e <repo>` 全量共载 `personal/` 扩展与技能、`alt+s` 暂存/覆盖/恢复、`/compact-threshold` 与 `exit` 退出。
- [Skills injection toggle & persistence](./skills-injection-toggle.md) 覆盖 `@cnife/pi-skills-injection` 启动摘要、`/skills-injection` 交互开关、`cnife-skills-injection.json` 落盘与重启持久生效。
- [nmem config & extension auto-init](./nmem-config-and-auto-init.md) 覆盖空 `agent-dir` 首次自动创建默认配置、`inference-speed` 占位 footer、`/nmem-config` 读取/写入/错误提示与畸形 JSON 降级。
- [Deterministic context pruning](./prune-context-session.md) 覆盖 `@cnife/pi-prune-context` 在种子 v3 会话上执行 `/prune`、JSONL 追加 `context_edit` 与 `#3` 回查锚点、二次执行幂等及空会话提示。
- [Custom two-line footer & all-packages boot](./cnife-footer-and-packages-boot.md) 覆盖 `@cnife/pi-footer` 两行工作区/模型 footer、全部 10 个产品包同屏共载零报错以及自定义 footer 与 `setStatus` 的覆盖关系。
