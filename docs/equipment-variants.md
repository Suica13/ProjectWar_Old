# 武器与盾牌变体

开发者版本：图鉴 → 武器总览 → 选择装备 → 创建变体。
填写唯一 ID 和名称后立即保存；变体可独立编辑，之后在单位编辑中加入指定槽位的候选。
删除变体前，需要移除所有单位配置和子变体对它的引用。原始装备不能通过这个入口删除。

## 本地开发者保存接口

沿用 `POST /editor-save`，从 `/editor-data` 获取 `saveToken` 和 `revision`。
创建时将完整装备放入 `patch.weapons[id]` 或 `patch.shields[id]`，设置 `variantOf` 为现有来源 ID。
`public/equipment-variants.js` 的 `createEquipmentVariant(armory, section, sourceId, id, name)` 可构造配置；武器条目 ID 和 weapon.id 会一起更新。
删除时将对应 patch 值设为 `null`。服务端检查引用、身份令牌和版本号，编译成功后更新源文件及运行时数据；失败回滚。
`assertVariantDeletion(armory, section, id)` 可在提交前检查引用。

变体是参数及资源引用的独立副本，修改来源不会自动覆盖变体。无需复制贴图文件。
