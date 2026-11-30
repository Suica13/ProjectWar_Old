# 0.3.30 测试整理

## 判断标准

失败不等于可以删除。保留能发现玩家可见故障、数据丢失、联机不同步或导入资源缺失的测试；过期规则重写，重复且已由更直接的测试覆盖的断言撤除。不使用 skip、todo 或忽略退出码来绕过失败。

## 撤除与替代

| 原检查 | 撤除原因 | 保留的替代覆盖 |
| --- | --- | --- |
| combat 的原始资源哈希、全部动画与 Greed 完全一致 | 资源已去重，动画有重定向和原生模块扩展；逐字节一致不是产品要求 | import-contracts 的全目录纹理和动画引用，rig、animation-continuity、shared-melee |
| kits / balance-feedback / native-weapon-templates / duel-profile / city 的原 MOD 原样数值快照 | 当前耐久、EN、抗性、速度和伤害已修改，且支持编辑 | import-contracts 的一次性迁移、幂等性和手动值保留；balance-editor、damage-presets |
| weapon-family-defaults / balance-mortar-motion 的全目录同数值约束 | 独立变体和舰炮允许不同参数 | weapon-accuracy 的实际散布，manual-reload-cannon、charge-lock、weapon-parameters |
| balance-editor 固定武器只能绑定原单位 | 已允许编辑主副槽位和候选 | unit-editor、weapon-slots、equipment-bindings |
| special-armaments 所有单位必须拥有冲撞技能 | 冲撞已是可拆卸副武器，载具也不要求拥有它 | action-settings、tackle-contact 的按键、接触、建筑碰撞及惯性 |
| action-settings 的重复冲撞接触检查 | 与专门接触测试重叠，旧夹具的移动目标会改变接触时间 | tackle-contact 的首次接触、友军、落空与建筑物 |
| combat / fixed-armament-cycles 对头炮计数器及旧时刻的断言 | 内部计数器已表示枪口索引，时序可配置 | secondary、weapon-behavior-fixes 检查实际发射事件和弹数 |
| combat-polish / feedback 的全炮类固定一秒发射 | 已多次调整间隔，独立武器可编辑 | deployment-weapon-fixes、manual-reload-cannon、weapon-accuracy |
| combat 的扇形护盾伤害模型 | 已改实际矩形盾牌判定盒 | shield-hitbox、shieldless-guard |
| roster / mechanics 对所有单位统一发射、装填、追上推进目标的假设 | 新增空武器、迫击炮、系统开关和载具，不共享这些行为 | roster 保留全部配置装配、姿态及复活身份；具体武器由专用行为测试覆盖 |
| ranged-hold-library 跨单位贴图重复装配测试 | 与 armaments 的显式跨单位装配、weapon-display 和资源引用检查重叠；旧夹具未设置实际装备行 | armaments、weapon-display、import-contracts、unit-preview |
| Lv2 必须逐字段复用 Lv1 的数据快照 | 各等级和前后期型允许独立编辑，动画可有机体适配 | 升级引用去重后的可解析性、编译资源检查、weapon-independence |

## 按当前契约重写

- 旧“套件”测试显式配置主副武器行，避免编辑过的玩家默认配置改变测试目标。
- 三连发验证按下触发、完整三发、按住不重复、冷却与弹数；候选槽权限显式设置。
- 蓄力验证武器配置中的满蓄力伤害与 DP；不再强制一律为基础数值的 1.5 倍。
- 复活按 COST 决定的就绪时间等待；硬直与死亡保留惯性。
- 所有单位装配与姿态仍遍历全图鉴；MS 换弹上身动画只在有手持武器和手臂的单位上验证。
- 联机检查等待实际房间或快照状态，设超时失败；不以固定 50/100 毫秒作为消息已处理的依据。
- 效果测试验证引用、实际绘制、世界坐标滞留和寿命；独立原生效果不强制套同一种尾迹颜色。

## 测试发现并修复的实际问题

- 部署落地分支引用未定义的单位数据。
- AI 的 HQ 内部出发路线被静态阻塞格困住；阻塞边缓存改为有方向，允许走出，仍阻止从外面穿入。
- 水中状态可能返回 undefined，导致第一次入水没有正确识别状态变化。
- 纯模块导入时拖拽预览无条件访问浏览器全局，阻断编辑器数据验证。
- 编辑保存错误拒绝负数速度/转向修正；新导入的 50% 水中适应性未统一为 75%。
- 武器适配器覆盖公共动画集、部分原生格斗模板引用不存在的动画。
- MS_05SP 和 RGM_79DO 的机枪显示索引错误；TFA_2 迫击炮弹匣不足一轮。
- 新移植的部分手持武器缺少切换动画；新舰炮等武器缺少可识别的编辑模板名称。

## 验证

执行 `node --test tests/*.test.js`，以及 `node tests/t1-presentation.browser.mjs`。浏览器检查涵盖战舰专用格纳库、完整预览比例、CE 特殊弹体绘制。独立浏览器脚本并非全部重跑；本次结论不代表全部历史浏览器脚本已迁移。

最终全量结果：514 项通过，0 失败，0 跳过，0 待办；耗时约 107 秒。已重新生成客户端与编辑器。
