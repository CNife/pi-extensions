# 部署原理

各产品包独立发布到 npm，用户单独安装：

```bash
pi install npm:@cnife/pi-execute-python
# ...
```

`pi install npm:<package>` 下载包到 `~/.pi/agent/npm/node_modules/@cnife/<pkg>/`，按包 `package.json` 的 `pi` 字段加载 `extensions/`、`skills/`、`prompts/`，启动时合并所有已安装包的资源。`pi update` 等价于对所有已安装包执行 `npm update`。

本地测试、软链地雷与排查见 [troubleshooting.md](troubleshooting.md)；personal 层 git 包分发见 [personal/README.md](../personal/README.md)。
