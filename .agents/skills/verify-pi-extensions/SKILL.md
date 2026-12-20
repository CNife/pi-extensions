---
name: verify-pi-extensions
description: "Verify pi-extensions (packages/ product packages and personal/ root-package extensions) against a real pi TUI/CLI in an isolated empty agent-dir via tmux, alongside repo quality gates (biome, tsc, vitest, npm files whitelist). Use after changing any extension under packages/ or personal/, before releasing or opening a PR, or to verify clean cold-start loading and persistence."
---

# Verify pi-extensions

端到端验证 `pi-extensions` 仓库（`packages/` 产品包与 `personal/` 根包扩展）：先跑静态与打包质量门，再从空 `PI_CODING_AGENT_DIR` 与隔离 `HOME` 启动真实 `pi` TUI（工作目录内专属 `tmux -S $WORK_DIR/tmux.sock` 服务器），按用户路径驱动扩展并留存可审计证据。

**表面**：主表面为真实 `pi` 交互式 TUI / CLI（加载本地扩展源码、执行斜杠命令、快捷键、配置与会话持久化）；辅助表面为工作区质量门（`biome`、`tsc --noEmit`、`vitest`、`scripts/check-package-files.mjs`）。

**与既有技能 `extension-e2e-test` 的分工**：本技能不修改也不替代 [`.agents/skills/extension-e2e-test/SKILL.md`](../extension-e2e-test/SKILL.md)。本技能不依赖 Herdr、不消耗 LLM API 额度且隔离真实 `nmem` 后端，在任意 Linux 终端用独立 `tmux` socket + 空 `--agent-dir` 离线验证冷启动加载、TUI 交互、配置持久化、会话裁剪与质量门；需要真实 LLM 流式响应与多模型 footer 数值（例如 `inference-speed` 实测 TPS/TTFT、`thinking-fold` 流式推理块、`auto-naming-session` 生成标题）且当前已在 Herdr 终端内（`HERDR_ENV=1`）时，改用 `extension-e2e-test`。

**并发与隔离**：每次运行使用碰撞安全的唯一 `RUN_ID`、位于仓库与证据目录之外的 `WORK_DIR` 及独立的 `EVIDENCE_DIR`，在 `$WORK_DIR/tmux.sock` 上以 `tmux -S` 运行带所有权标记（`PI_VERIFY_RUN_ID` / `PI_VERIFY_WORK_DIR`）的专属服务器（不同 `WORK_DIR` 即使 `RUN_ID` 相同也不会共用 socket），配合空 `agent/`、空 `sessions/` 与空 `home/` 目录，并固定注入 `NMEM_API_URL=http://127.0.0.1:9` 且清除 `NMEM_API_KEY`，绝不读写用户 `~/.pi/agent`、`~/.nowledge-mem/config.json` 或本机真实 `nmem` 后端。禁止复用已有会话或共享 `agent/` 目录。

用户功能地图见 [features/README.md](features/README.md)；应用或扩展的用户可见行为变更后，通过 `maintain-verification-skill` 同步更新地图。

## Launch

`pi` 扩展以 TypeScript 源码直接由 `pi` 运行时加载，无常驻后端服务器。启动分三步：确认依赖与质量门、初始化空数据目录、拉起隔离 `pi` 会话。

1. **前置依赖与质量门（每次 checkout 变动后运行一次）**：
   若仓库根目录缺少 `node_modules`，先在仓库根执行 `npm ci`。然后运行质量门并将日志写入证据目录：

   ```bash
   REPO="/abs/path/to/pi-extensions"
   RUN_ID="run-$(python3 -c 'import uuid; print(uuid.uuid4().hex[:12])')"
   WORK_DIR="/tmp/pi-extensions-verify-$RUN_ID"
   EVIDENCE_DIR="/tmp/pi-extensions-evidence-$RUN_ID"
   VERIFY_PI="$REPO/.agents/skills/verify-pi-extensions/scripts/verify-pi"

   "$VERIFY_PI" gate --repo-root "$REPO" --evidence-dir "$EVIDENCE_DIR"
   ```

   质量门按顺序执行 `npm run check`（`biome check . && tsc --noEmit && vitest run`）和 `node scripts/check-package-files.mjs`（校验每个带 `files` 白名单的产品包是否覆盖入口可达的全部本地 `.ts` 导入）。任一步非零退出时停止，先修底再驱动运行时。

2. **初始化空数据目录与可选种子夹具**：

   ```bash
   "$VERIFY_PI" init \
     --run-id "$RUN_ID" \
     --work-dir "$WORK_DIR" \
     --evidence-dir "$EVIDENCE_DIR" \
     --repo-root "$REPO" \
     --seed-skills \
     --seed-session
   ```

   `init` 创建空目录 `$WORK_DIR/agent`、`$WORK_DIR/sessions` 与 `$WORK_DIR/home` 并以独占创建（`O_CREAT | O_EXCL`）写入 `state.json`，拒绝任何已存在的非空 `WORK_DIR`（除非在**已停止运行**的既有 `verify-pi` 工作目录上显式传 `--force`，旧运行仍在活跃时一律拒绝）、拒绝 `WORK_DIR` 位于仓库目录内或包含仓库目录、拒绝 `WORK_DIR` 与 `EVIDENCE_DIR` 互相包含，并校验 `$WORK_DIR/tmux.sock` 路径长度未超限。`--seed-skills` 生成验证脚手架 `$WORK_DIR/fixtures/skills/{alpha-skill,beta-skill}/SKILL.md`；`--seed-session` 生成 v3 会话夹具 `$WORK_DIR/fixtures/seeded-session.jsonl`（含一条 `read` toolCall 与 toolResult）。脚手架均在 `cleanup` 时移除。

3. **启动隔离 `pi` 实例**：
   每次按功能地图选择对应 `--ext`（文件型或包入口，或根包 `.` 加载全部 `personal/`）。`start` 同时注入 `HOME=$WORK_DIR/home`、`PI_CODING_AGENT_DIR=$WORK_DIR/agent`、`NMEM_API_URL=http://127.0.0.1:9`、清除 `NMEM_API_KEY`，并向 `pi` 传 `--agent-dir $WORK_DIR/agent --no-approve --no-extensions --no-skills --no-mcp --no-themes --no-prompt-templates --no-context-files --offline` 以跳过首次信任弹窗、外部资源污染以及真实 `nmem` 后端写入。首次在专属 socket 建会话时写入全局 `PI_VERIFY_RUN_ID` 与 `PI_VERIFY_WORK_DIR` 所有权标记；若 socket 已被其他运行占用则直接拒绝启动：

   ```bash
   STATE="$WORK_DIR/state.json"

   "$VERIFY_PI" start \
     --state "$STATE" \
     --name personal \
     --ext "$REPO"
   ```

   **就绪判据**：进程存活且 tmux 视口出现启动横幅 `ctrl+o more`（或通过 `--ready-text=<str>` 指定功能专属就绪标记；若标记以 `-` 开头，必须用 `--ready-text="--.-T/s FT -.-s"` 等号形式避免被解析为选项）。`start` 仅在就绪标记出现后返回 0；超时或提前退出会直接打印当前视口并失败。

## Doctor

驱动任何功能之前，或视口表现异常时，先跑只读检查（可传 `--out` 把 JSON 体检结果写入证据目录）：

```bash
"$VERIFY_PI" doctor --state "$STATE" --name personal --out "$EVIDENCE_DIR/personal-root-coload/doctor.json"
```

不传 `--name` 时检查 `state.json` 中记录的全部活跃会话。`doctor` 逐项核实并以 JSON 输出结果（全部通过才返回退出码 0）：

- `bin:pi`、`bin:node`、`bin:npm`、`bin:tmux` 均在 `PATH` 且可返回版本。
- `repo` 确认 `package.json`、`node_modules` 与当前 `git rev-parse --short HEAD` 有效。
- `isolation:paths` 确认 `agent_dir`、`sessions_dir`、`home_dir` 均位于仓库外的 `work_dir` 内，且不等于 `~/.pi/agent` 或真实 `$HOME`。
- `isolation:evidence_dir` 确认 `evidence_dir` 与 `work_dir` 互不包含，清理时不会被误删。
- `isolation:tmux_owner` 确认专属 `tmux` 服务器的 `PI_VERIFY_RUN_ID` 与 `PI_VERIFY_WORK_DIR` 与当前 `state.json` 一致。
- `session:<name>` 确认本次运行的 tmux 会话存在、当前 pane PID 与 `state.json` 记录一致、严格读取 `/proc/<pid>/environ`（读取失败直接判错）核实 `PI_CODING_AGENT_DIR`、`HOME`、`NMEM_API_URL=http://127.0.0.1:9` 及 `NMEM_API_KEY` 未设置，且当前可见视口无扩展加载报错（`Failed to load extension`、`Cannot find module`、`SyntaxError:`、`ReferenceError:`、`TypeError:`）。

## Drive

所有交互走 `verify-pi` 驱动真实 `pi` TUI，不使用固定 `sleep` 等待、不依赖屏幕坐标或 Tab 顺序，只用稳定文本句柄（斜杠命令名、快捷键、通知文案、SettingsList 项名、footer 行内容）：

- **发送斜杠命令或文本**：

  ```bash
  "$VERIFY_PI" send --state "$STATE" --name <session> --text "/compact-threshold" --enter --record "$EVIDENCE_DIR/<feature>/actions.log"
  ```

- **发送快捷键或导航键**（tmux 键名：`M-s`、`Enter`、`Escape`、`C-c`、`Down`、`Up`）：

  ```bash
  "$VERIFY_PI" send --state "$STATE" --name <session> --key M-s --record "$EVIDENCE_DIR/<feature>/actions.log"
  ```

- **等待确定性状态切换**（三选一：`--match` 字面匹配、`--regex` 正则匹配、`--exit` 等待进程退出）：

  ```bash
  "$VERIFY_PI" wait --state "$STATE" --name <session> --match "已暂存" --timeout 10
  "$VERIFY_PI" wait --state "$STATE" --name <session> --exit --timeout 10
  ```

- **单会话停止（用于跨重启持久化验证）**：

  ```bash
  "$VERIFY_PI" stop --state "$STATE" --name <session>
  ```

具体用户旅程与断言按 [features/README.md](features/README.md) 索引进入对应功能文件执行。

## Evidence

证据一律放在 `WORK_DIR` 之外的 `$EVIDENCE_DIR/<feature>/` 目录，清理后仍完整留存。

**取证标准**：

- **动作与结果同存**：每个功能目录同时保存 `doctor.json`、`actions.log`（`verify-pi send --record` 追加的时间戳动作记录）与关键阶段的视口快照（`verify-pi capture --out <file>`），不能只留最终一屏。
- **走真实用户路径**：通过 `pi` TUI 命令行与快捷键驱动，不直接修改扩展内部状态或跳过 `pi` 宿主。
- **第二视角校验副作用**：凡涉及落盘配置（`cnife-nmem.json`、`cnife-skills-injection.json`、`cnife-agent-loop-reflection.json`、`cnife-auto-naming-session.json`）或会话 JSONL 写入（`context_edit` 记录），除截屏外，必须把落盘文件复制到 `$EVIDENCE_DIR/<feature>/` 并核对内容，或在重启后的新 `pi` 会话中观察持久态生效。
- **质量门与清理回执**：`$EVIDENCE_DIR/quality-gate.log` 保存质量门完整输出与退出码；`$EVIDENCE_DIR/cleanup.json` 保存 `verify-pi cleanup --out` 输出的清理与证据留存清单。
- **离线与后端隔离核验**：本技能以 `--offline`、空 `home/`、`NMEM_API_URL=http://127.0.0.1:9` 且清除 `NMEM_API_KEY` 启动；通过 `doctor.json` 与 `/nmem-config` 视口输出（`apiUrl = http://127.0.0.1:9`）实证未读取 `~/.nowledge-mem/config.json` 也未连接本机 `127.0.0.1:14242`。离线无模型导致的预期降级须如实记录，不得把未覆盖的实模型流式路径报成已验证。

抓取视口命令：

```bash
"$VERIFY_PI" capture --state "$STATE" --name <session> --out "$EVIDENCE_DIR/<feature>/after-action.txt"
```

## Cleanup

每次验证运行结束（无论成功或失败迭代）都必须执行清理：

```bash
"$VERIFY_PI" cleanup --state "$STATE" --out "$EVIDENCE_DIR/cleanup.json"
```

`cleanup` 执行以下动作并输出 JSON 摘要：

1. 在执行任何破坏性动作之前完成全部前置校验：校验 `state.json` 的 `kind` 标记与路径安全约束（拒绝操作 `/`、`$HOME`、`/tmp`、仓库目录及其子目录、`~/.pi` 或与 `EVIDENCE_DIR` 互相包含的目录），校验 `$EVIDENCE_DIR` 存在，且校验 `$WORK_DIR` 内不含任何非本工具创建的额外条目（任一前置失败立即中止并完整保留 `state.json` 以便排查）。
2. 若 `$WORK_DIR/tmux.sock` 对应的专属 `tmux` 服务器仍在运行，先核验其全局 `PI_VERIFY_RUN_ID` 与 `PI_VERIFY_WORK_DIR` 归属本次运行，再执行 `tmux -S "$WORK_DIR/tmux.sock" kill-server` 并校验退出码与服务器退出状态（失败时保留 `state.json` 以便重试，绝不按进程名 `pkill pi` 或触碰他人 tmux 服务器）。对记录的 `pane_pid` 逐一确认退出：若进程仍存活且 `/proc/<pid>/environ` 确认为本次 `agent_dir` 归属则发送 `SIGTERM` 后复核；若进程仍存活但归属未知或未退出，报错中止且保留 `state.json`。
3. 仅删除本工具创建的子目录与文件（`agent/`、`sessions/`、`fixtures/`、`home/`、`tmux.sock`、`state.json`），再以空目录删除（`rmdir`）移除 `$WORK_DIR`。
4. 复核 `$EVIDENCE_DIR` 仍存在并列出留存的证据文件清单与总数；若 `$EVIDENCE_DIR` 缺失则报失败。

## Helpers

本技能附带单个零第三方依赖的可执行 Python 3 脚本：

- 路径：`.agents/skills/verify-pi-extensions/scripts/verify-pi`（已设可执行权限，依赖系统 `python3`、`tmux`、`pi`、`node`、`npm`）
- 帮助：`$VERIFY_PI --help` 与 `$VERIFY_PI <subcommand> --help`

| 子命令 | 精确调用方式 | 作用 |
| --- | --- | --- |
| `gate` | `verify-pi gate [--repo-root <dir>] [--evidence-dir <dir>]` | 运行 `npm run check` 与 `node scripts/check-package-files.mjs`，可选写入 `quality-gate.log` |
| `init` | `verify-pi init --run-id <id> --work-dir <dir> --evidence-dir <dir> [--repo-root <dir>] [--seed-skills] [--seed-session] [--force]` | 创建空隔离目录（`agent/`、`sessions/`、`home/`）与 `state.json`，校验路径与 socket 未冲突，可选生成夹具 |
| `start` | `verify-pi start --state <file> --name <name> --ext <path> [--ext ...] [--skill <dir>] [--session <jsonl>] [--cwd <dir>] [--approve] [--ready-text=<str>] [--timeout <sec>]` | 在专属 tmux socket 启动隔离 `pi`（含 `HOME` 与 `NMEM_API_URL` 隔离），写入所有权标记并等待就绪 |
| `doctor` | `verify-pi doctor --state <file> [--name <name>] [--out <file>]` | 只读检查工具链、仓库、隔离路径、tmux 所有权、`/proc/<pid>/environ` 与启动报错 |
| `send` | `verify-pi send --state <file> --name <name> (--text <str> [--enter] \| --key <key>) [--record <file>]` | 发送字面文本/回车或按键，并可选追加动作日志 |
| `wait` | `verify-pi wait --state <file> --name <name> (--match <str> \| --regex <pat> \| --exit) [--timeout <sec>]` | 轮询等待视口文本、正则或进程退出 |
| `capture` | `verify-pi capture --state <file> --name <name> [--out <file>]` | 抓取当前可见 TUI 视口纯文本到文件或标准输出 |
| `stop` | `verify-pi stop --state <file> --name <name>` | 校验所有权并停止单个命名会话，确认进程与会话退出后再更新 `state.json` |
| `cleanup` | `verify-pi cleanup --state <file> [--out <file>]` | 校验所有权并销毁本次运行的 tmux 服务器，仅删除本工具创建的临时目录，核验并报告留存证据 |
