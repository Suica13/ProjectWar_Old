// Lobby, training and network rooms share in-flight loads. Keep only the two
// most recently requested battle surfaces, even after browsing many maps.
export class MapSurfaces {
 constructor(load,capacity=2) {
  this.load=load;
  this.capacity=capacity;
  this.entries=new Map();
 }
 get(map) {
  let entry=this.entries.get(map);
  if(entry)this.entries.delete(map);
  else {
   entry=Promise.resolve().then(()=>this.load(map)).catch(error=>{
    if(this.entries.get(map)===entry)this.entries.delete(map);
    throw error;
   });
  }
  this.entries.set(map,entry);
  if(this.entries.size>this.capacity)this.entries.delete(this.entries.keys().next().value);
  return entry;
 }
}
