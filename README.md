# ProjectWar 0.3.9

JavaScript + WebSocket 俯视角对战游戏。1920×1080 基准，固定摄像机，16:9 自动缩放。当前机体：吉姆、扎古ⅡF、陆战型吉姆、大魔、试作型高达、格鲁古古、钢加农。

## 启动与构建

开发版编辑保存：双击根目录 `ProjectWar-Developer.exe`，隐藏启动本机 4174 编辑服务并打开浏览器。保存直接覆盖 `data/armaments` 与运行数据，不弹出文件夹选择器。服务运行时，根目录 `client.html` 会自动接入；服务未运行时独立 HTML 可游玩，但不能直接写入项目。启动器需已安装 Node.js，使用 `node tools/build-developer-launcher.mjs` 重建。


已打包客户端为根目录 `client.html`，或 `build/ProjectWar-Client/client.html`，双击即可用 Edge / Chrome 打开，无需 CMD。首次进入须填写玩家 ID，之后保存在本机浏览器。

服务端为 `build/ProjectWar-Server-13450/ProjectWar-Server.exe`，通过窗口启动、停止和修改端口。复制服务端时保留完整目录。默认端口 **13450**，配置为 `cfg.json`；客户端预设服务器配置在 `public/config.json`，界面只显示预设名称及状态。

源码仓库包含运行所需资源，不需要来源项目才能构建。生成文件和 Node 运行时不提交：

```powershell
npm.cmd ci
npm.cmd test
node tools/package-windows.mjs ProjectWar-Server-13450
```

仅生成独立 HTML：`npm.cmd run package:client`。开发服务：`npm.cmd run client`（客户端 4174），`npm.cmd start`（联机 13450）。

## 对战与操作

开始游戏后选择离线或多人房间。最多 25v25，房主可向两边添加 AI；其他玩家全部准备后房主开始。进入部署面板，选择机体、套件及友方基地或已占据点，再确认出击。格纳库选择客制化目标，切换套件自动保存。

- WASD：四向移动；鼠标：瞄准；左键：主武器开火；右键：锁定，射击朝向预判点。
- 1～5：切换当前套件主武器；Q：固定副武器；E：冲撞；R：换弹。
- Shift：推进；Space：防御，可与推进同时使用；滚轮：视野缩放；Enter：聊天。
- 阵亡后玩家固定等待 10 秒全局复活 CD；被击毁机体从阵亡时独立计算最终 COST / 10 秒整备时间，其他已就绪机体可出击；可部署后 30 秒未确认则自动出击当前选中机体，无可用机体时暂停。自己的爆炸播放完再等 1 秒转为队友视角，左键切换存活队友；重新部署按钮闪烁。

单位头顶显示队伍色 ID、耐久条，血条左侧是保留原色的属性图标，自机不显示。硬直或死亡立即停止移动并封锁输入。硬直、倒地采用战斗行动 2 MOD 的特效和音效。

## 数值与规则

- 耐久沿用 Greed，试作型高达为 50000，盾牌耐久为原值两倍；其余基础属性及 EN 沿用 Greed。
- 格斗伤害为原值两倍；机枪伤害为原值 125%，DP 为原值 150%；其他武器 DP 为原值 125%。实际伤害仍经过攻击加成和防御计算。
- 光束步枪 / 光束喷枪发射间隔 0.75 秒，每发过热 30%。光束冷却速度 7.5%/秒，过热恢复 10%/秒。
- EN 不自动恢复；弹匣武器换弹扣原攻击 EN 的三倍；过热武器逐发扣 EN。火神炮无限弹量，16 发一轮。
- 火箭筒 5 发、90mm 机枪 30 发、100mm/120mm 机枪 25 发、导弹发射器 3 发。火箭筒及 180mm 加农炮间隔 1 秒。
- 大魔胸炮单发过热 80%，冷却 5 秒，弹丸寿命 0.5 秒。
- 各队初始战力为参战人数（含 AI）×2000，时限 10 分钟，击毁按机体基础 COST + 套件 COST 扣除战力并加分。复活 3 秒无敌，开火立即失效。
- 比赛结束先演出 3 秒，背景全黑保留胜负 CUTIN 2 秒后显示积分榜；30 秒后返回房间，房主可提前带领所有人返回房间。

AI 随机使用吉姆、扎古ⅡF、陆战型吉姆、大魔及其套件。具有远程、均衡、格斗偏好，按不同节奏走位与开火；回避有反应延迟、概率和冷却，EN 耗尽主动接近格斗。锁定警告至少间隔 4 秒。

## 资源与验证

模型、骨架、动画、地图和视听素材来源于 ProjectGreed、ProjectDuel 与战斗行动 2 MOD。`public/assets/import-manifest.json` 保存导入来源和 SHA-256。重新导入需本机来源目录：

```powershell
node tools/import-rgm79.mjs F:/ProjectGreed F:/unity3D/UnityProject/ProjectDuel
```

硬直素材默认从 `E:/RustedWarfare_Reunion/mods/GundamWars_BattleOperation2_V5` 读取，可通过 `BATTLE_OPERATION_MOD` 覆盖。普通构建无需重新导入。

`npm.cmd test` 覆盖战斗模拟、资源、动画、AI、部署和真实 WebSocket。浏览器专项检查：`tests/identity-spectator-browser.mjs`、`tests/results-browser.mjs`、`tests/lobby-browser.mjs`。这些脚本使用本机 Edge 和打包后的 `client.html`；截图保存至不提交的 `tmp/verification/`。尚未验证公网高延迟或满房长时间负载。

## 0.3.7

- Shared armament library, 0079 T1 roster imports and standalone balance editor.
- Updated music, startup/deployment presentation and cursor synchronization.
- Death static and cracked-screen transitions; configurable ground sparks and lightweight continuous boost dust.

## 0.3.6

- Shorter, narrower rocket and missile trails; half-length head vulcan visuals.
- Projectile contact radius increased by 25%; Guncannon missile damage increased by 25%; missile acquisition one second faster.
- Sliding airdrops run 50% faster with matching reverse-thrust braking; Battle Start fades on the browser compositor.
- Clears previous-match results and canvas on entry; native Battle Operation 2 respawn protection decal.


自机移动、推进、转向和武器动作由客户端本地计算并上传同步，不再用服务端回包回滚自机位置。服务端统一处理命中伤害和对局结算。房主可在房间踢出玩家，被踢玩家返回大厅并保持连接。客户端和服务端需同时更新。发布仅生成文件夹版，不生成 ZIP。

## 0.3.4

房间支持 25v25。服务端压缩连续快照，并对传输副本中的机体位置、速度和动画时间做精度取整。

## 0.3.3

枪口闪光和命中特效复用带光晕的动画帧。服务端根据客机实际确认耗时调整同步窗口，保留带宽预算和积压上限。Ping 回复携带对应请求的时间戳。

## 0.3.2

房间支持 15v15，玩家和 AI 合计 30 个席位。客户端与服务端可协商 WebSocket 压缩，直线弹道按生成、消失和服务端校正同步。服务端按 50 Mbps 上行设计，在所有战斗连接间分配 36 Mbps 的快照预算。客户端仍以服务端判定的命中和伤害为准。

运行 `node tools/bench-room.mjs` 可测量 30 名机枪手同时开火的发送带宽和同步频率，附加 `--mixed` 可测试混合武装。压测通过共享 50 Mbps 下行代理模拟服务端上行，其中 5 名客机双向各增加 110 ms 延迟，同时统计应用层 RTT 和更新间隔。环境变量 `BENCH_SECONDS` 可设置 10 至 600 秒的活跃战斗采样时长。带宽按连接收到的 WebSocket 字节统计。

## 0.3.1

联机部署按本局服务端确认的编组槽位和套件显示。新客户端使用增量快照，慢客户端最多积压三份未确认状态。旧客户端仍可接收完整快照。

## 0.3.0

- 钢加农蓄力光束步枪：2 秒蓄力，普通射击 50% 过热，满蓄力 90%，间隔 1.25 秒。
- 试作型高达基础 COST 600，耐久 50000；机枪和火箭筒套件使用光束标枪，光束步枪套件使用双光束军刀。
- 推进器：格鲁古古 135，试作型高达 145，陆战型吉姆 / 吉姆 / 钢加农 115。
- 单位排序后重新编号，编组同步库存编号。名称同行显示最终 COST 与复活时间，例如 `375C 37.5S`。
- 开场 10 秒选择机体后自动出击；死亡机体保留碰撞和受击直至爆炸，负耐久达 -25% 立即爆炸。

运行 `npm.cmd run release` 生成 `build/v0.3.9` 的独立 HTML、Windows 服务端、版本清单与 SHA-256 校验值。

## Development unit editor and WIP releases

Open the root `client.html` (development build), then Base > Units > Edit. Edit unit attributes, WIP, shared weapon parameters, weapon library numbers, and per-kit equipment order/roles. Use the plus button to equip a weapon from the library. Fixed weapons remain restricted to their compatible units; action templates use the action slot. Removing a card only removes that kit binding.

The localhost developer client saves directly to the project. Standalone HTML asks for directory permission on first use and remembers the selected directory (the browser may request permission again). Both paths write `data/armaments/units`, `data/armaments/weapons`, and `public/assets/rgm79.json`. Shared changes affect every listed user of that library entry. The current page updates immediately. The directory picker requires Edge/Chrome; Cancel discards the unsaved editing session. `npm.cmd run client` also exposes the development editor on localhost.

`admin/balance-editor.html` retains its standalone WIP checkbox. Run `npm.cmd run package:client` after saving: root `client.html` includes all units and editor data, while `build/ProjectWar-Client/client.html` excludes WIP units and has no editor entry. Windows server packaging applies the same filter to its runtime catalog and selectable unit IDs. WIP does not delete source units or shared weapons; an all-WIP catalog fails packaging. Rebuild/restart a running server to apply saved data.

## Battle WebGL renderer

The battle world now uses a WebGL 1 sprite batcher (`public/battle-gl.js`); menus, HUD, tactical map and editor previews retain their existing Canvas/DOM paths. Unit animation and simulation are unchanged. Texture atlases are lazy and bounded to 64 MiB on coarse-pointer devices and 128 MiB on desktops (GPU atlas storage only, not total application memory). Map chunks carry revision stamps so recycled/destroyed terrain is re-uploaded correctly. The map chunk size is 1000 pixels to fit four parcels, including padding, in a 2048-pixel atlas.

Context loss switches rendering to Canvas 2D while gameplay continues; restoration rebuilds GPU resources lazily. `?renderer=canvas` forces the previous rendering path for comparison. `ProjectWar.graphics` exposes backend, draw calls, sprite count, uploads and atlas bytes. Resolution adaptation and existing mouse/touch controls apply to both paths.

Validation: `node tests/webgl-browser.mjs`, `node tests/webgl-parity-browser.mjs`, and `node tests/map-chunks.browser.mjs`. Mobile tests emulate viewport/touch in desktop Chromium; Android hardware performance still requires device measurements. The 100-unit batch test measures renderer submissions, not 50v50 simulation or real-device FPS.

## Desktop and Android clients (0.3.13)

- Windows: `npm run package:desktop` produces `build/v0.3.13/ProjectWar-win32-x64/ProjectWar.exe`. Keep the entire folder together; no CMD launcher or system WebView2 runtime is required. F11 toggles fullscreen. Persistent application data lives in `%APPDATA%/ProjectWar`; updates must preserve that directory.
- Android: copy `apps/toolchain.example.json` to ignored `apps/toolchain.local.json`, configure JDK 21, Android SDK (platform 37 / build tools 36.0.0), and Gradle 9.3.1, then run `npm run package:android`. The command produces ARM64 and ARMv7 APKs in `build/v0.3.13/Android`. These first APKs use Android's development signing key, not a store release key; preserve that key for install-over updates. Application data stays in Android's private app storage; uninstalling or clearing app data removes it.
- Both clients share the WebGL battle renderer and load external resources rather than a Base64 HTML bundle. Release catalog filtering excludes WIP units from selection and disables developer editing/training. Asset files remain shared, including textures referenced by other units. Music and bundled browser engines account for much of the package size.
- Local resource servers bind loopback only: Windows 13452, Android 13451. Game servers still use 13450. Stable local origins preserve storage across restarts. Android starts in landscape and pauses its Gecko session when backgrounded. No external navigation or popup windows are permitted.
- Validation: `node tests/desktop-app.mjs` tests the actual packaged Windows executable, offline battle, WebGL and storage across restarts. `node tests/android-asset-server.mjs` tests the actual Java resource server with an AssetManager test adapter and mobile-emulated battle in Edge. It does **not** validate GeckoView on a physical Android device; real-device performance, audio, lifecycle and GPU compatibility remain to be checked.
- `client/`, `build/`, Android build outputs, local toolchain paths and signing keys must not be committed. Delivery is a Windows folder and individual APKs, not ZIP files.
