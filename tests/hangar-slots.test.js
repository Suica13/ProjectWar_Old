import test from "node:test";
import assert from "node:assert/strict";
import {normalizeHangarSlots} from "../public/base-ui.js";
import {UNIT_IDS} from "../public/catalog.js";
test("hangar preserves duplicate copies and empty positions",()=>{const inventory=Object.fromEntries(UNIT_IDS.map(id=>[id,id==="RGM_79"?2:0]));const slots=normalizeHangarSlots(inventory);assert.equal(slots.length,60);slots[51]=slots[0];slots[0]=null;assert.deepEqual(normalizeHangarSlots(inventory,slots),slots);});
test("default inventory is not truncated",()=>assert.equal(normalizeHangarSlots().filter(Boolean).length,UNIT_IDS.length));
