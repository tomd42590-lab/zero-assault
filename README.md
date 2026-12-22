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

多种投掷物时，点右侧双向箭头切换；按住投掷键拖动预瞄，松开扔出。单种最多携带一个，训练场无限。视野被烟雾挡住时不会辅助瞄准或自动开火。闪光弹对背身目标效果减弱。低血或最后一名敌人在场时会出现心跳和边缘聚焦。连杀采用大字加升阶提示音，无真人配音。

画质的像素比上限为低 1、中 1.45、高 2，持续低帧时只压缩 WebGL 缓冲分辨率，不改变触点和界面；稳定后逐级回升。设置中的调试模式会显示帧率和 AI 视野，关闭后不显示未感知的敌人。耳机更适合判断左右方向。

## 微信小游戏调试版 WX 01

- 浏览器版和小游戏有独立入口，共用地图、Three.js 模型、模拟、AI、音效和对局规则。安装依赖后运行 `npm run build:wx`，导入 `artifacts/wechat-game/`，不要导入工程根目录。静态配置与新手步骤在 `wechat/`。依赖在构建时内联；微信端无远程脚本、无需开发者工具构建 npm。调试占位 AppID 不能上传或验证商业能力。
- `src/wechat/` 中的 `bridge.ts` 由 esbuild 单独注入小游戏；离屏 Canvas 合成 UI，`wx.onTouch*` 代替浏览器指针事件。此版本只支持 WebGL 2，尚不提供完整网页 UI、按键编辑、陀螺仪或实时悬浮灵敏度面板。
- 运行 `npm run test:wx` 测试打包后的游戏，脚本在浏览器中模拟 wx 接口并使用真实 WebGL 2。ARM proot 上使用下述 Firefox 环境前缀。该测试不是微信官方工具或真机测试。

## 选择地图

主菜单直接点「废弃港口」或「赤峡电站」即可切换预览，再进入训练场或开始对战。对局设置中也可切换，选择会保存在当前浏览器。赤峡电站直达：https://zero-assault.deed.page/?map=canyon ，港口直达：https://zero-assault.deed.page/?map=port 。

赤峡电站：断崖小径可绕后；涡轮中庭西侧有检修桥，南坡上桥，桥下也可穿行；变电机房有南北门及横向通道。两张地图共用武器手感和经济规则，巡逻路线、掩体、雷达与靶位分别配置。

## 动作调试

主菜单或暂停 → 设置 → 动作调试。可选稳定、均衡、灵敏三档，或分别调腰射、开镜、上下、陀螺仪、摇杆、起停、转向平滑与步伐晃动。训练场左上“动作调试”可以边跑边调：左右箭头换参数，拖动滑块即时生效，下方显示推杆、速度、转向角速度和 FPS。“完成”收起面板并保留设置。平滑为 0 时视角直接响应，摇杆和起停不提升最大跑速。

## 补充验证

`node --import tsx tests/simulation.ts` 跑 600 游戏秒、54000 步压力仿真。`node --import tsx tests/squad-perf.ts` 单测三档五人 CPU 逻辑，不包含渲染。`node tests/duel.mjs`、`node tests/series.mjs`、`node tests/effects.mjs`、`node tests/audio.mjs` 分别验证五人对局、战报再开、投掷与反馈、离线声场。`node tests/endurance.mjs` 默认实际运行 600 秒，自动操作并复位战斗，统计 WebGL 资源、错误和帧率，不等同于真人连玩。上述浏览器测试在 ARM proot 下使用前述 Firefox 前缀，需先 `npx playwright install firefox`。

## 目录

- `src/config/`：地图和各项数值。米、秒、弧度为主要单位，FOV 和后坐力表采用角度。
- `src/core/`：固定步长游戏模拟、运动、射线、枪械与命中逻辑。
- `src/world/`：港口、原创武器、视图和弹痕池。
- `src/ai/`：视听感知、路径网、小队状态与决策。
- `src/match/`：购买、整场计分、结算和评级。
- `src/audio/`：合成音色和左右声道。
- `src/input/`、`src/ui/`：多指控制、传感器、HUD 和偏好保存。
- `tests/`：Node 逻辑测试和移动视口浏览器测试。

见 `PROGRESS.md` 了解实测范围与后续事项。
