import test from 'node:test';
import assert from 'node:assert/strict';
import {tagLabel,slotLabel,serverMessage} from '../public/player-labels.js';
test('player labels translate tags without altering unknown model and branch codes',()=>{
 assert.equal(tagLabel('EFSF'),'地球联邦军');assert.equal(tagLabel('CE_0071_T1'),'宇宙纪元 0071 · 第 1 阶段');assert.equal(tagLabel('UC_0079_T1'),'宇宙世纪 0079 · 第 1 阶段');assert.equal(tagLabel('AFB'),'AFB');assert.equal(slotLabel('MAIN 2'),'主武器 2');assert.equal(slotLabel('SUB 3'),'副武器 3');assert.equal(serverMessage('All pilots must be ready'),'所有玩家准备后才能开始作战');
});
