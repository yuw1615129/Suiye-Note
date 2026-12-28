# 代码导航

| 路径 | 负责内容 |
| --- | --- |
| src/workspace、src/sidepanel | 工作台与浏览器侧栏 |
| src/capture、src/background、src/highlight | 摘录、后台事件与高亮恢复 |
| src/editor、src/ai | 编辑器、对话和材料处理 |
| src/storage、src/diagnostics | [存储与迁移](storage.md)、本地诊断 |
| src/shared、src/styles | 共用组件与样式 |
| public | 扩展清单、图标与许可材料 |
| scripts | 构建、校验、发布与升级 |
| tests | [自动化与手动验证](../testing/overview.md) |

Vite 生成工作台、侧栏、编辑器与高亮入口。scripts/files.json 指定其他资源映射和页面脚本加载顺序。发布时仍组装为扁平扩展目录，源码的目录划分不改变运行时资源路径。
