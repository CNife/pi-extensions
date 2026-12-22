# 排查与测试指南

AI 排查本仓库 bug 及本地测试扩展时的速查手册。

## 命令 → 代码

```bash
rg 'registerCommand\("命令名"' packages/ personal/ -t ts
```

例：`/pna` → `rg 'registerCommand\("pna"' packages/ personal/ -t ts`。`registerCommand` 的 `args` 保留 shell 引号，路径处理需 strip 首尾引号（示例见 `.agents/skills/extension-e2e-test/REFERENCE.md`）。

## 扩展本地测试

### 隔离加载（推荐）

```bash
pi --no-extensions --no-skills -e packages/<pkg>/extensions/<file>.ts --no-session
```

flag 含义见 `pi --help`。`-e` 可重复；排除已装扩展避免双载。

### 全量加载（上线前验证）

仓库根是 pi 包，根 `package.json` 的 `pi` manifest 暴露 `personal/`：

```bash
pi --no-extensions -e . --no-session
```

不要用 `ln -sf … ~/.pi/agent/git/…` 软链技巧：pi 更新 git 包会 `reset --hard`，会毁掉开发克隆未提交的工作。

### npm 包冲突处理

npm 安装版本与本地扩展同名加载会造成 footer/状态冲突。定位 npm 包内文件：

```bash
find ~/.pi/agent/npm/node_modules -path "*<pkg-name>*" -name "*.ts"
```

临时用符号链接指向本地文件测试，完成后务必恢复，否则 `pi update` 会覆盖符号链接。

### E2E 测试

隔离加载、发送消息与 footer 验证见 `extension-e2e-test` 技能；离线隔离验证与质量门见 `verify-pi-extensions` 技能。

### 配置文件测试

配置路径由 `PI_CODING_AGENT_DIR` 决定（默认 `~/.pi/agent`）：

```bash
PI_CODING_AGENT_DIR=/tmp/test-pi pi -ne -e packages/<pkg>/extensions/<file>.ts
```

验证：删除配置自动创建默认值；非法 JSON 在 footer/日志报错；修改配置重启生效。

### 编译检查

`npm run check`。
