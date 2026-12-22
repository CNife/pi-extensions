---
name: verify-pi-extensions
description: "Verify pi-extensions (packages/ product packages and personal/ root-package extensions) against a real pi TUI/CLI in an isolated empty agent-dir via tmux, alongside repo quality gates (biome, tsc, vitest, npm files whitelist). Use after changing any extension under packages/ or personal/, before releasing or opening a PR, or to verify clean cold-start loading and persistence."
---

# Verify pi-extensions

端到端验证 `pi-extensions` 仓库（`packages/` 产品包与 `personal/` 根包扩展）：先跑静态与打包质量门，再从空 `PI_CODING_AGENT_DIR` 与隔离 `HOME` 启动真实 `pi` TUI（工作目录内专属 `tmux -S $WORK_DIR/tmux.sock` 服务器），按用户路径驱动扩展并留存可审计证据。

**表面**：主表面为真实 `pi` 交互式 TUI / CLI（加载本地扩展源码、执行斜杠命令、快捷键、配置与会话持久化）；辅助表面为工作区质量门（`biome`、`tsc --noEmit`、`vitest`、`scripts/check-package-files.mjs`、`scripts/check-repo-structure.mjs`）。

**与既有技能 `extension-e2e-test` 的分工**：本技能不修改也不替代 [`.agents/skills/extension-e2e-test/SKILL.md`](../extension-e2e-test/SKILL.md)。本技能不依赖 Herdr、不消耗 LLM API 额度且隔离真实 `nmem` 后端，在任意 Linux 终端用独立 `tmux` socket + 空 `--agent-dir` 离线验证冷启动加载、TUI 交互、配置持久化、会话裁剪与质量门；需要真实 LLM 流式响应与多模型 footer 数值（例如 `inference-speed` 实测 TPS/TTFT、`thinking-fold` 流式推理块、`auto-naming-session` 生成标题）且当前已在 Herdr 终端内（`HERDR_ENV=1`）时，改用 `extension-e2e-test`。

**并发与隔离**：每次运行使用碰撞安全的唯一 `RUN_ID`、位于仓库与证据目录之外的 `WORK_DIR` 及独立的 `EVIDENCE_DIR`，在 `$WORK_DIR/tmux.sock` 上以 `tmux -S` 运行带所有权标记（`PI_VERIFY_RUN_ID` / `PI_VERIFY_WORK_DIR`）的专属服务器，配合空 `agent/`、空 `sessions/` 与空 `home/` 目录，并固定注入 `NMEM_API_URL=http://127.0.0.1:9` 且清除 `NMEM_API_KEY`，绝不读写用户 `~/.pi/agent`、`~/.nowledge-mem/config.json` 或本机真实 `nmem` 后端。禁止复用已有会话或共享 `agent/` 目录。

用户功能地图见 [features/README.md](features/README.md)；应用或扩展的用户可见行为变更后，通过 `maintain-verification-skill` 同步更新地图。脚本各子命令的完整参数以 `"$VERIFY_PI" --help` 与 `"$VERIFY_PI" <subcommand> --help` 为准。

## Launch

`pi` 扩展以 TypeScript 源码直接由 `pi` 运行时加载，无常驻后端服务器。启动分三步：确认依赖与质量门、初始化空数据目录、拉起隔离 `pi` 会话。

1. **前置依赖与质量门（每次 checkout 变动后运行一次）**：

   ```bash
   REPO="/abs/path/to/pi-extensions"
   RUN_ID="run-$(python3 -c 'import uuid; print(uuid.uuid4().hex[:12])')"
   WORK_DIR="/tmp/pi-extensions-verify-$RUN_ID"
   EVIDENCE_DIR="/tmp/pi-extensions-evidence-$RUN_ID"
   VERIFY_PI="$REPO/.agents/skills/verify-pi-extensions/scripts/verify-pi"

   "$VERIFY_PI" gate --repo-root "$REPO" --evidence-dir "$EVIDENCE_DIR"
   ```

   仓库根缺少 `node_modules` 时先执行 `npm ci`。`gate` 运行 `npm run check` 与 `node scripts/check-package-files.mjs`，任一步非零退出时先修底再驱动运行时。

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

   `init` 创建空 `agent/`、`sessions/`、`home/` 与 `state.json`，拒绝非空或位于仓库内的 `WORK_DIR`、互相包含的 `WORK_DIR`/`EVIDENCE_DIR`，并校验 `$WORK_DIR/tmux.sock` 路径长度；`--seed-skills` 生成 `alpha-skill`/`beta-skill` 夹具，`--seed-session` 生成含 `read` toolCall 与 toolResult 的 v3 会话夹具，`cleanup` 时移除。仅允许在已停止的既有工作目录上显式传 `--force`。

3. **启动隔离 `pi` 实例**：按功能地图选择 `--ext`（文件型、包入口或根包 `.`）。`start` 注入 `HOME=$WORK_DIR/home`、`PI_CODING_AGENT_DIR=$WORK_DIR/agent`、`NMEM_API_URL=http://127.0.0.1:9`，清除 `NMEM_API_KEY`，并向 `pi` 传 `--no-approve --no-extensions --no-skills --no-mcp --no-themes --no-prompt-templates --no-context-files --offline`，跳过首次信任弹窗与外部资源污染；首次建会话时写入 tmux 所有权标记，socket 已被占用则拒绝启动：

   ```bash
   STATE="$WORK_DIR/state.json"

   "$VERIFY_PI" start \
     --state "$STATE" \
     --name personal \
     --ext "$REPO"
   ```

   **就绪判据**：进程存活且 tmux 视口出现启动横幅 `ctrl+o more`，或 `--ready-text=<str>` 指定的功能专属标记（标记以 `-` 开头时必须用等号形式，如 `--ready-text="--.-T/s FT -.-s"`）。`start` 仅在就绪标记出现后返回 0；超时或提前退出会打印当前视口并失败。

## Doctor

驱动任何功能之前，或视口表现异常时，先跑只读检查（可传 `--out` 把 JSON 体检结果写入证据目录）：

```bash
"$VERIFY_PI" doctor --state "$STATE" --name personal --out "$EVIDENCE_DIR/personal-root-coload/doctor.json"
```

不传 `--name` 时检查 `state.json` 中记录的全部活跃会话。`doctor` 逐项核实并以 JSON 输出结果，全部通过才返回 0：工具链可用（`pi`/`node`/`npm`/`tmux`）、仓库与 `git HEAD` 有效、隔离路径均位于仓库外且不等于真实用户目录、`EVIDENCE_DIR` 与 `WORK_DIR` 互不包含、专属 tmux 服务器所有权与 `state.json` 一致、会话存在且 `/proc/<pid>/environ` 环境变量归属正确（读取失败直接判错）、可见视口无扩展加载报错。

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

- **动作与结果同存**：每个功能目录同时保存 `doctor.json`、`actions.log`（`send --record` 追加的时间戳动作记录）与关键阶段视口快照（`capture --out <file>`）。
- **走真实用户路径**：通过 `pi` TUI 命令行与快捷键驱动，不直接修改扩展内部状态或跳过 `pi` 宿主。
- **第二视角校验副作用**：涉及落盘配置或会话 JSONL 写入时，除截屏外必须把落盘文件复制到 `$EVIDENCE_DIR/<feature>/` 核对内容，或在重启后的新 `pi` 会话中观察持久态生效。
- **质量门与清理回执**：`$EVIDENCE_DIR/quality-gate.log` 保存质量门完整输出与退出码；`$EVIDENCE_DIR/cleanup.json` 保存 `verify-pi cleanup --out` 输出的清理与证据留存清单。
- **离线与后端隔离核验**：以 `--offline`、空 `home/`、`NMEM_API_URL=http://127.0.0.1:9` 且清除 `NMEM_API_KEY` 启动；通过 `doctor.json` 与 `/nmem-config` 视口输出实证未读取用户配置也未连接本机 `127.0.0.1:14242`。离线无模型导致的预期降级须如实记录，不得把未覆盖的实模型流式路径报成已验证。

抓取视口命令：

```bash
"$VERIFY_PI" capture --state "$STATE" --name <session> --out "$EVIDENCE_DIR/<feature>/after-action.txt"
```

## Cleanup

每次验证运行结束（无论成功或失败迭代）都必须执行清理：

```bash
"$VERIFY_PI" cleanup --state "$STATE" --out "$EVIDENCE_DIR/cleanup.json"
```

`cleanup` 先校验 `state.json` 标记、路径安全、`$EVIDENCE_DIR` 存在与 `$WORK_DIR` 无额外条目，任一失败即中止并保留 `state.json`；随后核验独占 tmux 服务器归属并关闭，仅确认归属的 pane 进程后终止，只删除本工具创建的目录与文件，复核 `$EVIDENCE_DIR` 证据留存。

## Helpers

本技能附带单个零第三方依赖的可执行 Python 3 脚本：

- 路径：`.agents/skills/verify-pi-extensions/scripts/verify-pi`（已设可执行权限，依赖系统 `python3`、`tmux`、`pi`、`node`、`npm`）
- 帮助：`$VERIFY_PI --help` 与 `$VERIFY_PI <subcommand> --help`
