# AGENTS.md

CNife 的 [pi](https://pi.dev) agent 扩展集合（npm workspaces monorepo）。

## 分层

| 层 | 目录 | 用途 |
| --- | --- | --- |
| 产品 | `packages/` | 可发布 `@cnife/pi-*` 产品包，规范见 [packages/AGENTS.md](packages/AGENTS.md) |
| 个人 | `personal/` | 随根 pi 包 git 分发，说明见 [personal/README.md](personal/README.md) |
| 退役 | `archive/` | 停用插件归档，见 [archive/README.md](archive/README.md) 与 [ADR 0003](docs/adr/0003-personal-layer-miscs-retirement.md) |

新产品进 `packages/`，个人参考/自用进 `personal/`，停用插件进 `archive/`。分层与包结构约束由 `scripts/check-repo-structure.mjs` 守卫。

## 工作流

main 受保护，改动走 feature 分支 + PR；分支流程与误提交补救见 [docs/agents/git-workflow.md](docs/agents/git-workflow.md)，禁止对 main force-push。

## Agent skills

- Issue tracker：GitHub Issues（`CNife/pi-extensions`），用 `gh` CLI，约定见 [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md)。
- Domain docs：multi-context，术语入口 [GLOSSARY-MAP.md](GLOSSARY-MAP.md)，消费约定见 [docs/agents/domain.md](docs/agents/domain.md)。
- 仓库技能（`.agents/skills/`）：`extension-e2e-test`（herdr 真实 LLM E2E）、`verify-pi-extensions`（tmux 离线验证与质量门）、`plugin-presentation-card`（展示卡）。

## 参考

- [GLOSSARY.md](GLOSSARY.md) - 通用领域术语
- [GLOSSARY-MAP.md](GLOSSARY-MAP.md) - context 索引
- [packages/AGENTS.md](packages/AGENTS.md) - 扩展开发规范
- [docs/troubleshooting.md](docs/troubleshooting.md) - 排查与本地测试
- [docs/deployment.md](docs/deployment.md) - 部署原理
- [docs/adr/](docs/adr/) - 系统级决策记录
- 质量门：`npm run check`（biome/tsc/vitest + 结构守卫 + 打包守卫），检查脚本为 `scripts/check-repo-structure.mjs` 与 `scripts/check-package-files.mjs`

维护本文件：只保留对几乎每个后续会话有用的知识，不复述代码；优先改写或删减，保持简洁。
