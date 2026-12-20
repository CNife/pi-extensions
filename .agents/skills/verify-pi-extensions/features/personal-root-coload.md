# Personal root package co-load

根 `package.json` 的 `pi` manifest 把整个 `personal/` 目录暴露为一个可安装的 pi 包，让用户在一次启动中同时使用全部 7 个个人扩展与 6 个个人技能，并通过 `alt+s` 暂存、双击覆盖与恢复输入、`/compact-threshold` 查看压缩阈值和输入 `exit` 快捷退出会话。

## Sub-features

- `personal-coload` 通过 `-e <repo>` 一次性无报错加载全部 `personal/` 扩展（7 项）与技能（6 项）。
- `personal-stash-cycle` 使用 `alt+s` 暂存非空输入框、单按收到双击覆盖告警、快速双击覆盖暂存、空框时恢复被覆盖后的最新暂存文本。
- `personal-compact-status` 执行 `/compact-threshold` 在离线无模型时返回明确告警而非崩溃。
- `personal-exit` 在输入框提交 `exit` 立即干净关闭 `pi` 会话。

## How to get to it (user POV)

- 本地全量加载根包：`pi --no-extensions -e <repo>`（对应多机分发的 `pi install git:github.com/CNife/pi-extensions`）。
- 在 `pi` 输入框键入文本后按 `Alt+S` 暂存；已有暂存时单按 `Alt+S` 查看提醒，500ms 内连按两次 `Alt+S` 覆盖；空输入框按 `Alt+S` 恢复。
- 在 `pi` 输入框提交 `/compact-threshold`。
- 在 `pi` 输入框提交 `exit`。

## Driving it with verify-pi

Preconditions:

- 已运行 `verify-pi init`，`STATE="$WORK_DIR/state.json"` 指向空 `agent/`、`sessions/` 与 `home/`。
- `EVIDENCE="$EVIDENCE_DIR/personal-root-coload"` 目录可写。
- **启动根包并体检。** 以仓库根作为扩展包启动隔离 `pi`，并运行只读体检。运行 `"$VERIFY_PI" start --state "$STATE" --name personal --ext "$REPO"` 和 `"$VERIFY_PI" doctor --state "$STATE" --name personal --out "$EVIDENCE/doctor.json"`。`doctor` 输出 `"ok": true`；抓取启动视口 `"$VERIFY_PI" capture --state "$STATE" --name personal --out "$EVIDENCE/01-boot.txt"`，确认 `[Skills]` 列出 6 个技能（`add-provider-models-to-pi`、`herdr-subagent`、`nmem-guide`、`pi-session-query`、`pi-trending`、`search-pi-extensions`），`[Extensions]` 列出 7 个扩展（`compact-threshold/extensions`、`debug-request-body.ts`、`exit.ts`、`nmem-lite.ts`、`plannotator-cli/extensions`、`stash-input.ts`、`thinking-fold/extensions`）。
- **查询压缩阈值。** 发送 `/compact-threshold` 命令。运行 `"$VERIFY_PI" send --state "$STATE" --name personal --text "/compact-threshold" --enter --record "$EVIDENCE/actions.log"` 和 `"$VERIFY_PI" wait --state "$STATE" --name personal --match "拿不到上下文用量或窗口大小" --timeout 10`。视口出现 `Warning: 拿不到上下文用量或窗口大小`。
- **暂存输入框文本。** 键入草稿并按 `Alt+S`。运行 `"$VERIFY_PI" send --state "$STATE" --name personal --text "draft-stash-probe" --record "$EVIDENCE/actions.log"`、`"$VERIFY_PI" send --state "$STATE" --name personal --key M-s --record "$EVIDENCE/actions.log"` 与 `"$VERIFY_PI" wait --state "$STATE" --name personal --match "已暂存 17 字符" --timeout 10`。视口通知 `已暂存 17 字符`，输入框被清空。
- **单按防误覆盖提示。** 再次键入另一段文本后单按 `Alt+S`。运行 `"$VERIFY_PI" send --state "$STATE" --name personal --text "second-draft" --record "$EVIDENCE/actions.log"`、`"$VERIFY_PI" send --state "$STATE" --name personal --key M-s --record "$EVIDENCE/actions.log"` 与 `"$VERIFY_PI" wait --state "$STATE" --name personal --match "双击 Alt+S 覆盖" --timeout 10`。抓取视口 `"$VERIFY_PI" capture --state "$STATE" --name personal --out "$EVIDENCE/02-stash-warning.txt"`，确认出现 `已有暂存文本（17 字符），双击 Alt+S 覆盖` 且输入框仍保留 `second-draft`。
- **双击 `Alt+S` 覆盖暂存。** 等待超过 500ms 重置首次计时后，在 500ms 内连续发送两次 `M-s`。运行 `sleep 0.6`、`"$VERIFY_PI" send --state "$STATE" --name personal --key M-s --record "$EVIDENCE/actions.log"`、`"$VERIFY_PI" send --state "$STATE" --name personal --key M-s --record "$EVIDENCE/actions.log"` 与 `"$VERIFY_PI" wait --state "$STATE" --name personal --match "已覆盖暂存文本" --timeout 10`。抓取视口 `"$VERIFY_PI" capture --state "$STATE" --name personal --out "$EVIDENCE/03-overwritten.txt"`，确认出现 `已覆盖暂存文本` 且输入框被清空。
- **空框恢复验证覆盖生效。** 直接按 `Alt+S` 恢复。运行 `"$VERIFY_PI" send --state "$STATE" --name personal --key M-s --record "$EVIDENCE/actions.log"` 与 `"$VERIFY_PI" wait --state "$STATE" --name personal --match "已恢复暂存文本" --timeout 10`。抓取视口 `"$VERIFY_PI" capture --state "$STATE" --name personal --out "$EVIDENCE/04-restored.txt"`，确认通知 `已恢复暂存文本` 且输入框恢复为覆盖后的 `second-draft`（而非早前的 `draft-stash-probe`）。
- **快捷退出会话。** 先清空输入框再提交 `exit`。运行 `"$VERIFY_PI" send --state "$STATE" --name personal --key C-c --record "$EVIDENCE/actions.log"`、`"$VERIFY_PI" send --state "$STATE" --name personal --text "exit" --enter --record "$EVIDENCE/actions.log"` 与 `"$VERIFY_PI" wait --state "$STATE" --name personal --exit --timeout 10`。命令以退出码 0 返回，`personal` 会话正常结束。

## Gotchas

- `personal/` 根 manifest 显式列举每个包型扩展的入口文件；若未来有人把目录 glob 写回根 `package.json`，非入口 helper 文件会让 `pi` 启动时直接报错退出，本用例第一步即可拦住。
- `stash-input.ts` 的双击覆盖窗口为 500ms；从单按告警步骤进入双击步骤前等待 `0.6s` 再紧连发送两次 `M-s`，避免与前一次单按混入同一窗口。
- 暂存文本只存在于内存，重启或 `/reload` 会清空，不属于磁盘持久化状态。
- 离线空 `agent/` 下没有配置模型，`/compact-threshold` 必然提示 `拿不到上下文用量或窗口大小`；真实 token 阈值触发自动压缩需要带模型会话验证。
- 根包包含 `nmem-lite`，`verify-pi start` 已通过空 `HOME`、`NMEM_API_URL=http://127.0.0.1:9` 且清除 `NMEM_API_KEY` 隔离后端同步，避免会话退出时写入真实 `nmem` 后端。
