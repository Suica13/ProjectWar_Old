import {assetUrl} from './assets.js';
export const AVATARS=['Pilot_EFSF_0079_Common_1.png','Pilot_EFSF_0079_Common_2.png','Pilot_EFSF_0079_Common_3.png','Pilot_EFSF_0079_Officer_1.png','Pilot_ZEON_0079_Common_1.png'].map(n=>'pilots/'+n);
export function validAvatar(value){return AVATARS.includes(value)||typeof value==='string'&&value.length<=24000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)?value:AVATARS[0];}
export function avatarURL(value){value=validAvatar(value);return value.startsWith('data:')?value:assetUrl(value);}
export function savedAvatar(){return validAvatar(localStorage.getItem('projectwar-player-avatar'));}
export function mountAvatar(onChange){
 const button=document.createElement('button');button.id='playerAvatar';button.title='选择玩家头像';button.innerHTML='<img alt="玩家头像">';document.getElementById('pilotName').closest('label').after(button);
 const dialog=document.createElement('dialog');dialog.id='avatarPicker';dialog.innerHTML='<h2>玩家头像</h2><div class="avatar-options"></div><label>上传头像<input type="file" accept="image/png,image/jpeg,image/webp"></label><p role="status"></p><button class="cancel">关闭</button>';document.getElementById('start').append(dialog);
 const refresh=()=>button.firstChild.src=avatarURL(savedAvatar());refresh();window.addEventListener('player-avatar-restored',refresh);
 const select=value=>{localStorage.setItem('projectwar-player-avatar',value);refresh();onChange(value);dialog.close();};
 for(const value of AVATARS){const b=document.createElement('button');const img=new Image();img.src=avatarURL(value);img.alt='驾驶员头像';b.append(img);b.onclick=()=>select(value);dialog.querySelector('.avatar-options').append(b);}
 button.onclick=()=>dialog.showModal();dialog.querySelector('.cancel').onclick=()=>dialog.close();
 dialog.querySelector('input').onchange=async e=>{const file=e.target.files[0];if(!file)return;const status=dialog.querySelector('[role=status]');try{if(file.size>10*1024*1024)throw Error('图片不能超过10MB');const bitmap=await createImageBitmap(file);const canvas=document.createElement('canvas');canvas.width=canvas.height=96;const c=canvas.getContext('2d'),size=Math.min(bitmap.width,bitmap.height);c.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,96,96);bitmap.close();const value=canvas.toDataURL('image/jpeg',.75);if(value.length>24000)throw Error('图片过大，请选择其他图片');select(value);status.textContent='';}catch(error){status.textContent='无法读取头像：'+error.message;}finally{e.target.value='';}};
}
