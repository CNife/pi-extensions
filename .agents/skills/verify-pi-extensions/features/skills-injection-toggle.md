# Skills injection toggle & persistence

`@cnife/pi-skills-injection` 在会话启动时汇总当前可注入技能，并提供 `/skills-injection` 交互列表让用户实时禁用或启用指定技能，结果立即写入 `<agent-dir>/cnife-skills-injection.json` 并在下次启动时持续生效。

## Sub-features

- `skills-startup-summary` 会话启动时输出 `injected`、`forbidden`、`non-injectable` 三类技能摘要。
- `skills-toggle-ui` 通过 `/skills-injection` 打开 `Skills Injection` 列表并切换技能为 `disabled`。
- `skills-config-persist` 切换瞬间把被禁用技能写入 `<agent-dir>/cnife-skills-injection.json`。
- `skills-restart-effect` 重启 `pi` 后，被禁用技能从 `injected` 移入 `forbidden`。

## How to get to it (user POV)

- 加载 `@cnife/pi-skills-injection` 启动 `pi` 并查看启动通知中的 `Skills injection` 摘要。
- 在 `pi` 输入框执行 `/skills-injection`，在列表中使用方向键与 `Enter`/`Space` 切换状态，按 `Escape` 关闭面板。

## Driving it with verify-pi

Preconditions:

- 已运行带 `--seed-skills` 的 `verify-pi init`，存在 `$WORK_DIR/fixtures/skills/{alpha-skill,beta-skill}/SKILL.md`。
- `STATE="$WORK_DIR/state.json"`，`EVIDENCE="$EVIDENCE_DIR/skills-injection-toggle"`。
- **启动并确认初始摘要。** 加载 `skills-injection` 与种子技能目录并体检。运行 `"$VERIFY_PI" start --state "$STATE" --name skills --ext "$REPO/packages/skills-injection/extensions/index.ts" --skill "$WORK_DIR/fixtures/skills" --ready-text "Skills injection"` 和 `"$VERIFY_PI" doctor --state "$STATE" --name skills --out "$EVIDENCE/doctor.json"`。抓取 `"$VERIFY_PI" capture --state "$STATE" --name skills --out "$EVIDENCE/01-boot-summary.txt"`，视口包含 `injected (2): alpha-skill, beta-skill` 与 `forbidden (0): 0`。
- **打开开关面板并禁用 `alpha-skill`。** 提交 `/skills-injection`，等待列表出现后按 `Enter` 切换首项（按字母排序为 `alpha-skill`）。运行 `"$VERIFY_PI" send --state "$STATE" --name skills --text "/skills-injection" --enter --record "$EVIDENCE/actions.log"`、`"$VERIFY_PI" wait --state "$STATE" --name skills --match "Skills Injection" --timeout 10`、`"$VERIFY_PI" send --state "$STATE" --name skills --key Enter --record "$EVIDENCE/actions.log"` 与 `"$VERIFY_PI" wait --state "$STATE" --name skills --regex "alpha-skill\s+disabled" --timeout 10`。抓取 `"$VERIFY_PI" capture --state "$STATE" --name skills --out "$EVIDENCE/02-toggled.txt"`，确认 `alpha-skill` 为 `disabled`、`beta-skill` 仍为 `enabled`。
- **关闭面板并核对磁盘配置。** 按 `Escape` 退出 `SettingsList`，把落盘配置复制到证据目录。运行 `"$VERIFY_PI" send --state "$STATE" --name skills --key Escape --record "$EVIDENCE/actions.log"` 与 `cp "$WORK_DIR/agent/cnife-skills-injection.json" "$EVIDENCE/cnife-skills-injection.json"`。`cnife-skills-injection.json` 内容为 `{"excluded": ["alpha-skill"]}`。
- **跨重启第二视角验证。** 停掉旧会话并在同一 `agent/` 目录下重新启动。运行 `"$VERIFY_PI" stop --state "$STATE" --name skills`、`"$VERIFY_PI" start --state "$STATE" --name skills-restarted --ext "$REPO/packages/skills-injection/extensions/index.ts" --skill "$WORK_DIR/fixtures/skills" --ready-text "forbidden (1): alpha-skill"` 与 `"$VERIFY_PI" capture --state "$STATE" --name skills-restarted --out "$EVIDENCE/03-after-restart.txt"`。视口明确显示 `injected (1): beta-skill` 与 `forbidden (1): alpha-skill`。

## Gotchas

- `verify-pi start` 默认开启 `--no-skills`，若忘记传 `--skill "$WORK_DIR/fixtures/skills"`，`/skills-injection` 会提示 `No injectable skills available`，无法打开开关面板。
- 列表项按名称字典序排序；种子夹具固定为 `alpha-skill` 与 `beta-skill`，首项始终为 `alpha-skill`。
- `disable-model-invocation: true` 的技能本就不注入系统提示词，不会出现在 `/skills-injection` 列表中，只会统计在启动摘要的 `non-injectable` 计数里。
- 仅看到面板显示 `disabled` 不足以证明持久化，必须同时核对 `cnife-skills-injection.json` 并重启会话复核 `forbidden (1)`。
