# Git 工作流

main 受保护，禁止直接 push。改动走 feature 分支 + PR：

```text
git checkout -b feat/xxx → 开发提交 → git push -u origin feat/xxx → gh pr create
```

误提交到 main 的补救：

```text
git checkout -b feat/xxx → git checkout main && git reset --hard origin/main → 在 feat/xxx 上继续
```

禁止对 main 做 force-push。
