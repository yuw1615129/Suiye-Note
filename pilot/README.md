# 构建与验证

按[项目首页](../README.md)安装依赖。根目录安装 CodeMirror，pilot 目录安装 Vue 与 Vite，两处锁文件均须保留。

- pilot/ 包含工作台、原生侧栏、Worker 和覆盖的组件。根目录 ext/ 提供共享渲染、样式、图标和清单模板。verify.py 在临时目录组装扩展，更新清单版本和权限，校验脚本顺序，并运行测试。
- 在根目录执行 npm run verify 做全量验证。执行 npm run package 会重新验证并生成扩展和源码包。已存在的同版本不同内容不会被覆盖。
- 专项测试可运行 python -X utf8 pilot/verify.py --area check107。SUIYE_HEADED=1 可在有头 Chrome 中检查该组。
- 在 Windows 交互式桌面安装 pywin32 后，可在 pilot 目录执行 python native_smoke.py ../dist/1.1.0/ext。脚本会操作隔离的真实浏览器窗口和原生菜单，请勿同时使用鼠标。屏幕缩放和界面语言可能影响结果。
- 运行 python scripts/audit.py --packages 扫描已跟踪文件和发布包。规则只用于辅助审核。
- 版本号在两处 package.json、锁文件和发布说明中同步。升级检查需将前后两个版本的发布包和解压目录放在 dist/版本号，再执行 python pilot/upgrade_check.py 旧版本号 新版本号。详见[存储边界](STORAGE.md)。
