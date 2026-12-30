# 随页摘录 · Suiye Note

[English](README.en.md) · [下载扩展](https://github.com/yuw1615129/Suiye-Note/releases/latest) · [使用指南](docs/user/guide.md) · [隐私说明](docs/privacy/privacy.md)

在 Chrome 里选中文字，把原文和出处一起收进本地笔记。读下一篇文章时继续往同一篇笔记里摘录，最后在工作台里整理、核对引用，导出 Markdown、TXT 或 HTML。

## 快速开始

1. 从 Releases 下载扩展包 **Suiye-Note-1.1.3.zip**，解压到长期保留的目录。核对同一版本 SHA256.txt。GitHub 自动生成的源码 ZIP 需要先构建。
2. 打开 chrome://extensions，启用开发者模式，选择「加载已解压的扩展程序」，选中直接包含 manifest.json 的目录。
3. 在普通网页点击扩展图标，选中一段文字，点击「＋ 摘录」。在侧栏添加想法，或点「全屏整理」打开工作台。

摘录和编辑无需账号。AI 可选，使用自备 API Key。开启网页选区联动后，请核对输入框上方的引用。主动发送时所选服务商会收到问题、附加材料及所选历史。使用 AI 自动命名前请阅读[隐私说明](docs/privacy/privacy.md)。

## 升级与备份

先导出全量备份并另存需要的聊天。备份为明文。保持原加载路径，完整替换扩展文件并重新加载。更换扩展 ID 会隔离数据。浏览器内部页面、跨域框架及部分动态网站有功能限制。请勿在敏感页面启用划词联动。

## 从源码构建

使用 Node.js 22.12+ 或 24、Python 3.11+ 和桌面 Chrome。以下命令在仓库根目录执行，安装依赖和模拟测试不需要真实 AI 密钥。

```sh
npm ci --ignore-scripts
python -m pip install playwright==1.62.0
npm run package
```

产物在 dist/1.1.3/ext。构建会执行完整回归。单独构建请运行 npm run build，加载 build/ext。详见[开发与测试](docs/development/build.md)。

## 仓库导航

- [使用与备份](docs/user/guide.md) · [隐私说明](docs/privacy/privacy.md)
- [源码结构](docs/architecture/overview.md) · [构建与发布](docs/development/build.md) · [测试指南](docs/testing/overview.md)

## 参与项目

[提交普通问题](https://github.com/yuw1615129/Suiye-Note/issues/new) · [报告安全问题](SECURITY.md) · [贡献指南](CONTRIBUTING.md) · [更新记录](CHANGELOG.md)

维护范围为新版侧栏和工作台。近期关注跨站采集、引用准确性及本地数据恢复。旧版 1.8.9 RC2 已停止维护。

项目自有代码使用 [MPL-2.0](LICENSE)。详见[第三方声明](THIRD_PARTY_NOTICES.md)和[品牌说明](TRADEMARK.md)。
