# Domain Docs

工程技能探索代码库前读取本仓库领域文档的约定。

## 探索前读取

- 根 `GLOSSARY.md`；若存在 `GLOSSARY-MAP.md`，按映射读取相关 context 的 `GLOSSARY.md`。
- `docs/adr/` 中涉及当前区域的 ADR；多 context 仓库同时检查 `src/<context>/docs/adr/`。

文件不存在时静默继续，不提示补建；`/domain-modeling` 会在术语或决策确定时按需创建。

## 使用术语表词汇

输出（issue 标题、重构提案、假设、测试名）使用 `GLOSSARY.md` 定义的术语，不漂移到明确避免的同义词。概念缺失时，先判断是否自造了项目不用的语言；确有缺口则记为 `/domain-modeling` 输入。

## 指出 ADR 冲突

输出与既有 ADR 矛盾时显式指出并说明重新评估理由，不静默覆盖。
