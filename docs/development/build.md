# 构建与发布

按[项目首页](../../README.md)准备 Node、Python 与 Chrome。所有命令从仓库根目录执行。只需一次 npm ci --ignore-scripts。

- npm run build 进行类型检查、编译和扩展组装，供开发时加载 build/ext。构建会清理 build，请勿在其中保存个人文件。
- npm run verify 执行完整验证，详见[测试指南](../testing/overview.md)。
- npm run package 重新验证，在 dist/版本号 下生成扩展、源码与 SHA256.txt，并检查两个包。已存在且内容不同的同版本文件不会被覆盖。
- npm run audit 核对 Git 跟踪清单并辅助检查隐私。增删文件应同步 scripts/sources.json，按路径排序并逐项审查。新增运行时资源或改变脚本顺序还需更新 scripts/files.json。
- 根目录 package.json 是版本来源。发布时对齐锁文件、public/manifest.json、下载说明和第三方声明。保留旧版本发布包。

升级验证需将两版扩展 ZIP、SHA256.txt 与解压的 ext 目录各放在 dist/对应版本，再执行 python scripts/upgrade_check.py 1.1.3 1.1.4。检查使用临时配置。详见[存储边界](../architecture/storage.md)。

维护 src/shared/changelog.json，按版本倒序登记更新。运行 npm run changelog 同步 CHANGELOG.md 并生成 build/RELEASE.md 草稿。构建校验一致性，不自动发布。
