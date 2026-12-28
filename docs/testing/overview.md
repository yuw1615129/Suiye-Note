# 测试指南

完成[环境准备](../development/build.md)，在仓库根目录执行 npm test。完整运行包括 Node 提示词合约与 Chrome 回归。每个用例使用独立进程，超时或非零退出会令整轮失败。截图输出到 build/screenshots。

| 场景 | 入口 |
| --- | --- |
| 只验证采集 | python -X utf8 scripts/verify.py --area capture |
| 复用已构建的扩展 | python -X utf8 tests/harness/runner.py build/ext --area storage |
| 查看全部分组 | python tests/harness/runner.py --help |
| 性能对比 | python tests/performance/benchmark.py build/ext |
| Windows 原生侧栏 | python -X utf8 tests/manual/native_smoke.py build/ext |

原生侧栏检查需交互式 Windows 桌面和 pywin32，会操作隔离的 Chrome 窗口与菜单，运行时请勿使用鼠标。缩放及界面语言可能影响结果。将环境变量 SUIYE_HEADED 设为 1 可以显示使用共享启动器的浏览器窗口。

新增 test_*.py 放入 tests/e2e、integration、security 或 performance 下的对应目录，在 tests/suites.json 登记用例和分组。文件名必须全局唯一。共享工具放 tests/harness，固定输入与基线放 tests/fixtures。手动检查单列，不计入自动通过数。分组验证不签发完整发布凭据。
