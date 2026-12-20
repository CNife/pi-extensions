# nmem config & extension auto-init

产品包扩展共享 `<agent-dir>/cnife-<name>.json` 配置约定：空目录冷启动时自动生成默认配置、在默认 footer 展示状态占位符、通过 `/nmem-config` 查看与修改配置（同时实证 `nmem` 后端已隔离至 `http://127.0.0.1:9`），并在遇到非法键、非法布尔值或畸形配置文件时给出明确反馈并安全回退默认值。

## Sub-features

- `auto-init-defaults` 空 `agent-dir` 首次加载 `agent-loop-reflection` 与 `auto-naming-session` 自动写出默认 JSON 配置。
- `inference-speed-empty-footer` 加载 `inference-speed`（不叠加载 `cnife-footer`）在默认 footer 显示占位符 `--.-T/s FT -.-s`。
- `nmem-config-show-set` 通过 `/nmem-config` 查看当前配置与隔离后的 `apiUrl`，并通过 `/nmem-config injectContextBundle true` 持久化写入 `cnife-nmem.json`。
- `nmem-config-invalid-args` 对非法键（`unknownKey`）与非布尔值（`maybe`）均返回错误通知且不破坏已有配置。
- `malformed-json-fallback` `cnife-nmem.json` 为非法 JSON 时不阻断启动，`/nmem-config` 仍回退默认值 `false`。

## How to get to it (user POV)

- 在空 `PI_CODING_AGENT_DIR` 下以 `-e` 加载 `packages/agent-loop-reflection/extensions/index.ts`、`packages/auto-naming-session/extensions/index.ts`、`packages/inference-speed/extensions/inference-speed.ts` 与 `packages/nmem/extensions/nmem.ts`。
- 在 `pi` 输入框执行 `/nmem-config` 查看当前配置与文件路径。
- 在 `pi` 输入框执行 `/nmem-config injectContextBundle <true|false>` 修改配置。

## Driving it with verify-pi

Preconditions:

- 已运行 `verify-pi init`，`WORK_DIR/agent` 启动前为空目录。
- `STATE="$WORK_DIR/state.json"`，`EVIDENCE="$EVIDENCE_DIR/nmem-config-and-auto-init"`。
- **冷启动并体检默认 footer 与自动建档。** 同时加载四个扩展并用等号形式传 `--ready-text` 等待 `inference-speed` 占位 footer 出现。运行 `"$VERIFY_PI" start --state "$STATE" --name cfg --ext "$REPO/packages/agent-loop-reflection/extensions/index.ts" --ext "$REPO/packages/auto-naming-session/extensions/index.ts" --ext "$REPO/packages/inference-speed/extensions/inference-speed.ts" --ext "$REPO/packages/nmem/extensions/nmem.ts" --ready-text="--.-T/s FT -.-s"` 与 `"$VERIFY_PI" doctor --state "$STATE" --name cfg --out "$EVIDENCE/doctor.json"`。抓取 `"$VERIFY_PI" capture --state "$STATE" --name cfg --out "$EVIDENCE/01-boot-footer.txt"`，并复制自动生成的默认配置 `cp "$WORK_DIR/agent/cnife-agent-loop-reflection.json" "$WORK_DIR/agent/cnife-auto-naming-session.json" "$EVIDENCE/"`。两个默认配置文件均存在且为合法 JSON，视口底部出现 `--.-T/s FT -.-s`。
- **查看初始 `/nmem-config` 与后端隔离。** 无参数执行命令。运行 `"$VERIFY_PI" send --state "$STATE" --name cfg --text "/nmem-config" --enter --record "$EVIDENCE/actions.log"` 与 `"$VERIFY_PI" wait --state "$STATE" --name cfg --match "apiUrl = http://127.0.0.1:9" --timeout 10`。抓取 `"$VERIFY_PI" capture --state "$STATE" --name cfg --out "$EVIDENCE/02-nmem-show.txt"`，确认显示默认 `injectContextBundle = false`、指向 `$WORK_DIR/agent/cnife-nmem.json` 的路径以及隔离后端地址 `apiUrl = http://127.0.0.1:9`。
- **写入新配置并第二视角核盘。** 开启 `injectContextBundle`。运行 `"$VERIFY_PI" send --state "$STATE" --name cfg --text "/nmem-config injectContextBundle true" --enter --record "$EVIDENCE/actions.log"` 与 `"$VERIFY_PI" wait --state "$STATE" --name cfg --match "injectContextBundle → true" --timeout 10`。复制 `cp "$WORK_DIR/agent/cnife-nmem.json" "$EVIDENCE/cnife-nmem-after-set.json"`，文件内容为 `{"injectContextBundle": true}`。
- **拒绝非法键名。** 传入未知配置键。运行 `"$VERIFY_PI" send --state "$STATE" --name cfg --text "/nmem-config unknownKey true" --enter --record "$EVIDENCE/actions.log"` 与 `"$VERIFY_PI" wait --state "$STATE" --name cfg --match "unknownKey" --timeout 10`。抓取 `"$VERIFY_PI" capture --state "$STATE" --name cfg --out "$EVIDENCE/03-invalid-key.txt"`，确认返回未知键错误通知且 `$WORK_DIR/agent/cnife-nmem.json` 仍保持 `true`。
- **拒绝非法布尔值。** 传入不支持的值。运行 `"$VERIFY_PI" send --state "$STATE" --name cfg --text "/nmem-config injectContextBundle maybe" --enter --record "$EVIDENCE/actions.log"` 与 `"$VERIFY_PI" wait --state "$STATE" --name cfg --match "必须是 true 或 false" --timeout 10`。抓取 `"$VERIFY_PI" capture --state "$STATE" --name cfg --out "$EVIDENCE/04-invalid-value.txt"`，确认报错 `Error: injectContextBundle 的值必须是 true 或 false，收到 "maybe"` 且 `$WORK_DIR/agent/cnife-nmem.json` 仍保持 `true`。
- **畸形 JSON 容错回退。** 停掉会话，向 `$WORK_DIR/agent/cnife-nmem.json` 写入 `{bad-json` 后重启并查询。运行 `"$VERIFY_PI" stop --state "$STATE" --name cfg`、`printf '{bad-json\n' > "$WORK_DIR/agent/cnife-nmem.json"`、`"$VERIFY_PI" start --state "$STATE" --name cfg-bad --ext "$REPO/packages/nmem/extensions/nmem.ts"`、`"$VERIFY_PI" send --state "$STATE" --name cfg-bad --text "/nmem-config" --enter --record "$EVIDENCE/actions.log"` 与 `"$VERIFY_PI" wait --state "$STATE" --name cfg-bad --match "injectContextBundle = false" --timeout 10`。抓取 `"$VERIFY_PI" capture --state "$STATE" --name cfg-bad --out "$EVIDENCE/05-malformed-fallback.txt"`，确认进程未崩溃且回退为 `false`。

## Gotchas

- `--ready-text="--.-T/s FT -.-s"` 的值以 `--` 开头，必须使用 `=` 连接，不能写成空格分隔的 `--ready-text "--.-T/s FT -.-s"`，否则参数解析器会把值当成 CLI 选项。
- `packages/nmem/config.ts` 直接读取 `process.env.PI_CODING_AGENT_DIR` 而不是 `pi` 的 `--agent-dir` 参数；`packages/nmem/client.ts` 读取 `$HOME/.nowledge-mem/config.json` 与 `NMEM_API_URL`（默认 `http://127.0.0.1:14242`）。`verify-pi start` 会同时隔离 `HOME`、`PI_CODING_AGENT_DIR` 与 `NMEM_API_URL=http://127.0.0.1:9` 并清除 `NMEM_API_KEY`，避免误读写用户真实配置和后端。
- 不要在本用例里同时加载 `packages/cnife-footer/extensions/cnife-footer.ts`，自定义 footer 会接管底部区域并隐藏 `inference-speed` 的 `setStatus` 文本。
- `inference-speed` 在离线无模型时只显示占位符 `--.-T/s FT -.-s`；验证实际推理速率与首 token 延迟需在 Herdr 内使用 `extension-e2e-test` 发送真实模型消息。
