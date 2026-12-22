# Pi Extension Development

产品包位于 `packages/<name>/`，每个包必须有 `package.json`、`README.md` 与含至少一个 `.ts` 的 `extensions/`；命名 `@cnife/pi-<name>`、`pi.extensions`、依赖与 lock 版本同步约束由 `scripts/check-repo-structure.mjs` 守卫。pi 扩展 API 以 `@earendil-works/pi-coding-agent` 类型定义为准。

## 约定

- 配置放在 `join(getAgentDir(), "cnife-<name>.json")`；读取按文件 I/O → JSON 解析 → 类型校验三级处理，缺文件自动写入默认值，失败时 `console.warn` 并回退默认值。
- 事件驱动优先于命令驱动。
- 提交信息用简短中文，无 conventional commit 前缀。
- 本地测试见 [docs/troubleshooting.md](../docs/troubleshooting.md)。
- 展示卡（`docs/presentation-cards/`）是独立宣传物料，不随插件实现改动同步更新，更新需单独决策。
