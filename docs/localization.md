# 显示语言

设置 → 语言支持 `auto`、`zh-CN`、`en`、`ja`。首次使用系统 `navigator.languages`，其他语言回退英语；偏好存于 `projectwar.language`，不写入单位、武器或联机配置。

`public/i18n.js` 提供 `translate()`、`matchesLocalized()` 和增量 DOM 显示适配。`locale-ui.js` 保存完整界面短语和动态标签；`locale-equipment.js` 保存专名与可组合的武器名词。优先匹配完整短语，动态数值保持原值。新增完整说明时应提供完整英文和日文句子，不应只依赖短词拼接。

DOM 适配保留原文及当前译文以支持即时切换，仅访问新增或变更的子树；纯数值跳过，不在每帧遍历整页。输入值、option 值、data ID、内部配置不会翻译。用户内容须用 `translate="no"`，技术编辑区域使用 `data-i18n-skip="true"`。Canvas 固定界面文字显式调用 `translate()`，玩家姓名绕过翻译。

验证命令：`node --test tests/i18n.test.js`、`node tests/i18n.browser.mjs`。后者启动临时本地开发服务并检查三种系统语言、偏好保存、动态切换、搜索、编辑兼容及战斗显示。测试产物在 `tmp/verification/i18n-*`。
