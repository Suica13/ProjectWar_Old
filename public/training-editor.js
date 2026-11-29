import {isDeveloperBuild} from './unit-editor.js';
// Reuse the existing editor with an isolated selection, not the player's formation.
export class TrainingEditor {
 constructor(host,base,getWorld,onApplied,onClose){
  Object.assign(this,{base,getWorld,onApplied,onClose});
  this.dialog=document.createElement('dialog');this.dialog.id='trainingUnitEditor';this.dialog.className='training-unit-editor';host.append(this.dialog);
  this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.close();});
 }
 get open(){return this.dialog.open;}
 show(actorId){
  const world=this.getWorld(),actor=world?.actors.get(actorId);if(!isDeveloperBuild()||!world?.training||!actor||this.open)return;
  const panel=document.getElementById('customizePanel');this.parent=panel.parentNode;this.next=panel.nextSibling;this.wasHidden=panel.hidden;this.panel=panel;
  this.editor=Object.create(this.base);Object.assign(this.editor,{profile:structuredClone(this.base.profile),customizeSlot:null,save:()=>{},storage:()=>{},closeCustomize:()=>this.close()});
  Object.assign(this.editor.profile,{unit:actor.unitId,kit:actor.kit});
  this.editor.render=()=>this.editor.customize();
  this.editor.actions={...this.base.actions,editorRefresh:async()=>{await this.base.actions.editorRefresh?.();if(this.getWorld()===world){world.applyConfiguration();this.onApplied();}}};
  this.dialog.append(panel);panel.hidden=false;this.dialog.showModal();this.editor.customize();
  // A previous unsaved lobby draft must not leak into this training selection.
  document.getElementById('unitEditorCancel')?.click();document.getElementById('unitEditorToggle')?.click();
 }
 close(){
  if(!this.open||this.editor?.editorSaving)return;
  document.getElementById('unitEditorCancel')?.click();
  this.parent.insertBefore(this.panel,this.next);this.panel.hidden=this.wasHidden;this.dialog.close();this.base.render();this.onClose?.();
 }
}
