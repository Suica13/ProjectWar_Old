# 机体与武器管理

直接打开项目根目录的 `admin/balance-editor.html`。左侧切换机体或武器库并搜索；右侧填写属性、武器参数、装备许可、套件 COST。修改自动暂存于当前浏览器，支持 JSON 导入和导出。

使用 Edge/Chrome 的「保存到项目」选择 ProjectWar 文件夹，会写入 `data/armaments`。生成客户端后生效：

```powershell
npm.cmd run package:client
```

不支持目录保存的浏览器可以导出 JSON，然后执行：

```powershell
npm.cmd run import:balance -- 路径/projectwar-balance.json
npm.cmd run package:client
```

导入工具先验证机体 ID、数值、武器许可、槽位及挂载骨架，再写入文件。客户端和服务端共用生成的 `public/assets/rgm79.json`；服务端需要重新启动，已打包的程序需要重新打包。编辑器不是游戏内玩家改数值入口。

## 数据目录

- `weapons/<ID>.json`：所有武器，包括手持、固定武装、冲撞等行动和空槽占位。武器数值位于 `weapon`；贴图、图层、动画位于 `presentation`。
- `units/<ID>.json`：机体属性 `attributes`、手持许可 `allowedWeapons`、武器槽位、套件和行动引用。
- `profiles/<ID>.json`：原始骨架挂载、图层、动画及套件基准。
- `roster/<ID>.json`：新增机体蓝本，重新导入旧机体时用于恢复扩充目录。
- `music.json`：Greed 菜单/战斗曲库。
- `0079-t1-import.json`：此次科技树导入范围。

武器管理 ID 可以带 `@机体ID` 后缀，代表原数值不同的独立版本。要共用一份数值，让多个机体引用同一个武器库 ID。

`mountType` 为 `handheld` 的武器可以授权给其他机体；`fixed` / `action` 通过 `compatibleUnits` 保持机体绑定，不自动变成可手持装备。`fixedSlots` 和 `actions` 都引用武器库 ID。火神炮、胸部扩散炮等固定武装使用 `switchAnimation:false` 和 `tuning.switchTime:0.1`。

## 槽位与套件

`handheldSlots` 的 0 为格斗，1 为默认主武器，2 预留副武器，3 及以后为其他主武器。槽位需连续；不得覆盖固定武装（原生徒手格斗允许替换）。这些是内部槽位，不等于玩家按键编号。

`kits` 配置套件 ID、名称、附加 COST；`kitSlots` 指向默认主武器；`kitMainSlots` 为该套件完整主武器列表，最多五件，不包含副武器槽 2。`kitMelee` 可按套件覆盖默认格斗。编辑器的「完整配置」可调整这些高级字段。

例如给吉姆使用扎古机枪：在允许列表勾选 `ZN_120mmMG`，将 1 号槽改为该武器，并按需调整原套件名称。武器贴图、枪口和动作随武器库引用生成。新组合仍建议实际预览，必要时微调 `presentation.layers` 的挂载。

## 本次导入范围

按 ProjectGreed `development-tree.json` 中联邦/吉翁 `UC_0079_T1` 全部科技节点筛选 `unitTags` 包含 MS 的单位，共 63 台；保留原有格鲁古古，总目录 64 台。新增 57 台使用临时数值并标记 `balanceStatus:placeholder`，已有 7 台保留原调整值。分类沿用 Greed，因此包含其标为 MS 的核心推进机、坦克型 MS 等。

导入的是贴图、骨架、动画及武器套件的基础战斗适配，不包含 Greed 的科技研发解锁流程、变形、运输或特殊技能规则。特殊武器当前按通用武器行为处理，数值在编辑器中调整。

曲库为菜单 6 首、战斗 11 个不同音频文件，按场景随机播放且避免连续重复。Greed 战斗列表的一条别名重复引用同一文件，因此合并重复文件。

维护命令：`node tools/import-greed-t1.mjs`、`node tools/import-greed-music.mjs`、`npm.cmd run build:armaments`、`npm.cmd run package:editor`。一次性旧武器提取工具之后需运行 `tools/migrate-fixed-armaments.mjs`，不可用它覆盖现有配置。


## 双炮移植规则（2026-12-02）

- 双重肩部加农炮：默认 COST 100。
- 双重迫击炮：默认 COST 100。连发数、弹匣容量不代表炮管数量；单管多连发不能误判为双重。
- 以原 MOD 真实发射口和挂点为依据，同时支持左右两个挂点和单挂点交替炮口。Fake 辅助炮塔或重复坐标不额外计数。
- 单管型、手持加农炮、光束炮和舰炮不套用这条规则，保留各自已配置的 COST。
- 该规则是首次移植默认值，不是每次启动强制覆盖。`weapon.artilleryCostImportVersion: 1` 表示已应用，后续编辑器调整 COST 会保留。
- 复用已有武器时共用其 COST，不因机体不同重复生成武器。不同等级的双炮默认同为100 COST，特例后续单独编辑。

入口：`public/weapon-import-defaults.js` 的 `initializeArtilleryCost`，由导入注册和武器编译共用。
