import test from 'node:test';
import assert from 'node:assert/strict';
import {systemLanguage,translate,setLanguage,languagePreference,matchesLocalized} from '../public/i18n.js';
test('system locale resolves Chinese Japanese and English with English fallback',()=>{
 for(const [input,expected]of [[['zh-TW'],'zh-CN'],[['ja-JP'],'ja'],[['en-GB'],'en'],[['fr-FR'],'en'],[[],'en']])assert.equal(systemLanguage(input),expected);
});
test('display translations preserve numeric values and technical branch codes',()=>{
 assert.equal(translate('设置','en'),'Settings');assert.equal(translate('设置','ja'),'設定');assert.equal(translate('吉姆','ja'),'ジム');assert.equal(translate('光束步枪','en'),'Beam rifle');assert.equal(translate('EF_BeamSaber_AFB','ja'),'EF_BeamSaber_AFB');assert.match(translate('光束军刀 · AFB 2 级','en'),/AFB/);assert.equal(translate('伤害 7000 · DP 350','en'),'Damage 7000 · DP 350');assert.equal(translate('设置','zh-CN'),'设置');
});
test('language choices are validated and localized search retains source IDs',()=>{
 const original=languagePreference();setLanguage('en');assert.ok(matchesLocalized('beam rifle','光束步枪'));assert.ok(matchesLocalized('EF_Beam','EF_BeamRifle'));assert.equal(setLanguage('unsupported'),false);assert.equal(languagePreference(),'en');setLanguage(original);
});

test('Japanese display names are not translated a second time by DOM presentation',()=>{const label=translate('90mm机枪前期型 2 级 [三连发]','ja');assert.equal(translate(label,'ja'),label);assert.ok(label.includes('3点バースト'));});

test('all authored equipment names have English display translations',async()=>{const fs=await import('node:fs');for(const section of ['weapons','shields'])for(const file of fs.readdirSync('data/armaments/'+section)){if(!file.endsWith('.json'))continue;const entry=JSON.parse(fs.readFileSync('data/armaments/'+section+'/'+file));assert.ok(!/[\u3400-\u9fff]/.test(translate(entry.weapon?.name||entry.name,'en')),file);}});
