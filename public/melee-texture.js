// Kick art belongs to the unit adapter, never to the shared weapon definition.
export function meleeTexture(layer,actor,data){
 const w=actor.hp>0&&actor.attack&&!actor.attack.skill?data.weapons[actor.attack.slot]:null;
 return w?.attackTextures?.[layer.name]||layer.texture;
}
