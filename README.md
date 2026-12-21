# 零点突击 · ZERO ASSAULT

原创单人战术射击网页游戏，横屏操作，Three.js + TypeScript + Vite。资源从代码生成，无需外部模型、贴图、CDN 或联网账号。请在具有 WebGL 2 的浏览器中打开，不要使用聊天软件的附件预览器。

## 开发与测试

Node.js 22.12+ 或 24。在项目根目录执行：

```sh
npm ci
npm run dev
npm test
npm run build
npx playwright install chromium
npm run e2e
node tests/offline.mjs
```

- 在 Android proot/ARM 上，默认 Chromium 的 SwiftShader 若崩溃，安装 Firefox 依赖、Mesa 软件渲染与 Xvfb 后，改用 `GALLIUM_DRIVER=softpipe LIBGL_ALWAYS_SOFTWARE=1 MOZ_DISABLE_CONTENT_SANDBOX=1 xvfb-run -a npm run e2e`（同前缀运行离线版测试）。该环境仅用于本机受信任项目的功能验收，不能代表手机 GPU 帧率。Firefox 使用合成 PointerEvent 测试并发，Chromium 走 CDP Touch。
- 开发服务器和测试服务器互相独立。浏览器测试仅在本机回环地址启动临时 Vite，测试结束关闭。测试截图输出到 `artifacts/`（Git 忽略）。
- `dist` 整体可部署在 HTTPS 静态站点或子目录。iPhone Safari 通过“分享 → 添加到主屏幕”运行，安卓 Chrome 使用“添加到主屏幕 / 安装应用”。系统保留最终显示模式和手势权限。陀螺仪需 HTTPS 安全上下文和用户授权。
- `dist/零点突击.html` 是无需站点的单文件版本，适合支持本地网页的浏览器离线使用。iOS 文件预览、部分安卓文件管理器不执行 JavaScript，请用 HTTPS 站点。单文件不含主屏幕清单。图标可用 `python3 tools/icons.py` 再生成。

## 对局

先赢 5 回合。每轮开局有 15 秒冻结购买期，提前返回可检查装备，左侧购物键可再打开。时间到自动开战，击败全部敌人获胜，阵亡或超时判负。初始 $800，上限 $12000；击杀 +$300，回合胜 +$3000 / 负 +$1900。存活保留装备，阵亡回到手枪与短刀；每轮补足弹药。主武器只能保留一把，购买新枪会替换旧枪。橙红雷达点表示亲眼看到的对手，空心橙圈是近期听到的声音位置。

## 触控

左半侧空白区推杆，轻推静步，推满跑动；右侧拖动转向，左右开火键均能同时拖瞄。底部换武器，蹲键点按切换；长夜重复按开镜在一倍镜、二级镜和腰射之间切换。暂停后可改设置与按键布局，编辑时点选按键，拖动位置，调整大小/透明度。训练场无限备弹，仍有换弹与切枪时间。

桌面辅助调试：WASD、Shift 静步、空格跳、C 蹲、R 换弹、Q 开镜、1–5 换枪、左键开火、Esc 暂停；桌面浏览器若拦截指针锁，按住拖动也可转向。

## 目录

- `src/config/`：地图和各项数值。米、秒、弧度为主要单位，FOV 和后坐力表采用角度。
- `src/core/`：固定步长游戏模拟、运动、射线、枪械与命中逻辑。
- `src/world/`：港口、原创武器、视图和弹痕池。
- `src/input/`、`src/ui/`：多指控制、传感器、HUD 和偏好保存。
- `tests/`：Node 逻辑测试和移动视口浏览器测试。

见 `PROGRESS.md` 了解实测范围与后续事项。
