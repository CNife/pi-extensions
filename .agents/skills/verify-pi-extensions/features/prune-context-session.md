# Deterministic context pruning

`@cnife/pi-prune-context` 提供 `/prune` 命令在不调用 LLM 的情况下对当前分支上下文做确定性裁剪：为历史 `toolCall` 追加回查行号锚点、省略可回查的 `read`/`write` 工具结果，并将 `context_edit` 记录持久化追加到当前会话 JSONL 文件。

## Sub-features

- `prune-seeded-session` 在含 `read` toolCall 与 toolResult 的会话上执行 `/prune`，产出 `Pruned 2 context entries`。
- `prune-jsonl-side-effect` 会话 JSONL 末尾新增 2 条 `context_edit` 记录（含 `#3` 回查锚点与 `replacement: null` 省略记录），且原消息行保持不变。
- `prune-idempotent` 紧接着再次执行 `/prune`，提示 `Warning: Nothing to prune` 且不再重复写入。
- `prune-empty-session` 在空白会话执行 `/prune` 时安全提示 `Warning: Nothing to prune`。

## How to get to it (user POV)

- 用 `pi --session <session.jsonl> -e packages/prune-context/extensions/index.ts` 打开已有会话，在输入框执行 `/prune`。
- 在新建空白会话中直接执行 `/prune`。

## Driving it with verify-pi

Preconditions:

- 已运行带 `--seed-session` 的 `verify-pi init`，存在 `$WORK_DIR/fixtures/seeded-session.jsonl`（5 行：header + user + assistant read toolCall + read toolResult + assistant 最终回复）。
- 复制一份可写夹具避免污染原种子：`cp "$WORK_DIR/fixtures/seeded-session.jsonl" "$WORK_DIR/sessions/prune-run.jsonl"`。
- `STATE="$WORK_DIR/state.json"`，`EVIDENCE="$EVIDENCE_DIR/prune-context-session"`。
- **打开种子会话并体检。** 加载 `prune-context` 并指定种子会话文件。运行 `"$VERIFY_PI" start --state "$STATE" --name prune --ext "$REPO/packages/prune-context/extensions/index.ts" --session "$WORK_DIR/sessions/prune-run.jsonl" --ready-text "Done checking."` 与 `"$VERIFY_PI" doctor --state "$STATE" --name prune --out "$EVIDENCE/doctor.json"`。`doctor` 输出 `"ok": true`。
- **执行首次 `/prune`。** 提交命令并等待裁剪结果通知。运行 `"$VERIFY_PI" send --state "$STATE" --name prune --text "/prune" --enter --record "$EVIDENCE/actions.log"` 与 `"$VERIFY_PI" wait --state "$STATE" --name prune --match "Pruned 2 context entries" --timeout 10`。抓取 `"$VERIFY_PI" capture --state "$STATE" --name prune --out "$EVIDENCE/01-after-prune.txt"`，视口出现 `Pruned 2 context entries`。
- **第二视角校验 JSONL 持久化。** 复制会话文件并核对新增 `context_edit` 记录。运行 `cp "$WORK_DIR/sessions/prune-run.jsonl" "$EVIDENCE/prune-run.jsonl"`，确认文件末尾包含两条 `"type":"context_edit"`：一条针对 `"targetId":"m2"` 且在 `replacement.content` 末尾追加 `{"type":"text","text":"#3"}`，另一条针对 `"targetId":"m3"` 且 `"replacement":null`。
- **验证二次 `/prune` 幂等性。** 立即再次执行 `/prune`。运行 `"$VERIFY_PI" send --state "$STATE" --name prune --text "/prune" --enter --record "$EVIDENCE/actions.log"` 与 `"$VERIFY_PI" wait --state "$STATE" --name prune --match "Nothing to prune" --timeout 10`。抓取 `"$VERIFY_PI" capture --state "$STATE" --name prune --out "$EVIDENCE/02-idempotent.txt"`，视口出现 `Warning: Nothing to prune` 且 JSONL 行数未再增加。
- **空白会话基线。** 停掉旧会话，启动不带 `--session` 的空白会话并执行 `/prune`。运行 `"$VERIFY_PI" stop --state "$STATE" --name prune`、`"$VERIFY_PI" start --state "$STATE" --name prune-empty --ext "$REPO/packages/prune-context/extensions/index.ts"`、`"$VERIFY_PI" send --state "$STATE" --name prune-empty --text "/prune" --enter --record "$EVIDENCE/actions.log"` 与 `"$VERIFY_PI" wait --state "$STATE" --name prune-empty --match "Nothing to prune" --timeout 10`。抓取 `"$VERIFY_PI" capture --state "$STATE" --name prune-empty --out "$EVIDENCE/03-empty.txt"`。

## Gotchas

- `pi` v1.10.0 读取会话文件要求 v3 header（`{"type":"session","version":3,...}`）以及消息条目的 `parentId` 链；旧版 v1 测试夹具不能直接传给 `pi --session`。
- 必须用 `--session <file>` 持久化会话文件而非 `--no-session`，否则无法在磁盘 JSONL 中做第二视角验证。
- `prune-context` 还会注册 `recall` 工具供 LLM 按 `#3` 锚点回查被裁剪的原文；触发 LLM 自动调用 `recall` 需要真实模型会话（可用 `extension-e2e-test` 验证），离线路径仅验证确定性 `/prune` 与 JSONL 落盘。
