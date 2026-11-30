// Display labels only. Saved IDs, tags and network values remain unchanged.
const tags={EFSF:'地球联邦军',ZEON:'吉翁公国军',PMC:'民间军事公司',OMNI:'地球联合军',ZAFT:'扎夫特',ORB:'奥布',AEUG:'奥古',TITANS:'提坦斯',Aircraft:'飞机',Amphibious:'水陆两用',Helicopter:'直升机',Hover:'气垫',Infantry:'步兵',LargeUnit:'大型单位',MA:'机动装甲',MS:'机动战士',MobilePod:'机动吊舱',Recon:'侦察',Ship:'舰船',Support:'支援',Tank:'坦克',Transport:'运输',Vehicle:'载具'};
export function tagLabel(value){
 const t=String(value||'');if(tags[t])return tags[t];
 const uc=t.match(/^(?:UC_)?(\d{4})_?T(\d+)$/);if(uc)return `宇宙世纪 ${uc[1]} · 第 ${uc[2]} 阶段`;
 const ce=t.match(/^CE_(\d{4})_T(\d+)$/);if(ce)return `宇宙纪元 ${ce[1]} · 第 ${ce[2]} 阶段`;
 return t;
}
export function slotLabel(value){return String(value).replace(/^MAIN /,'主武器 ').replace(/^SUB /,'副武器 ');}

export function serverMessage(message){return ({'Room in battle or full':'房间正在作战或人数已满','All pilots must be ready':'所有玩家准备后才能开始作战'})[message]||message;}
