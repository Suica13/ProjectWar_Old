import {createBufferFromTypedArray, drawBufferInfo} from './twgl-draw.js';

// Sprites and strips use four corners. Polygons can share the same material
// batch without reordering transparent geometry or adding a draw call.
export class IndexedBatch {
 constructor(gl, maxQuads) {
  this.gl = gl;
  this.quadIndices = new Uint16Array(maxQuads * 6);
  this.mixedIndices = new Uint16Array(this.quadIndices.length);
  for (let i = 0; i < maxQuads; i++) this.writeQuad(this.quadIndices, i * 6, i * 4);
  this.quads = {indices: createBufferFromTypedArray(gl, this.quadIndices, gl.ELEMENT_ARRAY_BUFFER), elementType: gl.UNSIGNED_SHORT};
  this.mixed = {indices: createBufferFromTypedArray(gl, this.mixedIndices, gl.ELEMENT_ARRAY_BUFFER, gl.DYNAMIC_DRAW), elementType: gl.UNSIGNED_SHORT};
  this.reset();
 }
 reset() {
  this.count = 0;
  this.hasTriangle = false;
  this.hasQuad = false;
 }
 writeQuad(indices, offset, vertex) {
  indices[offset] = vertex;
  indices[offset + 1] = vertex + 1;
  indices[offset + 2] = vertex + 2;
  indices[offset + 3] = vertex;
  indices[offset + 4] = vertex + 2;
  indices[offset + 5] = vertex + 3;
 }
 quad(vertex) {
  this.hasQuad = true;
  if (this.hasTriangle) this.writeQuad(this.mixedIndices, this.count, vertex);
  this.count += 6;
 }
 triangle(vertex) {
  if (!this.hasTriangle) {
   this.hasTriangle = true;
   if (this.count) this.mixedIndices.set(this.quadIndices.subarray(0, this.count));
  }
  this.mixedIndices[this.count++] = vertex;
  this.mixedIndices[this.count++] = vertex + 1;
  this.mixedIndices[this.count++] = vertex + 2;
 }
 draw(stats) {
  const gl = this.gl;
  if (!this.hasQuad) {
   drawBufferInfo(gl, IndexedBatch.triangles, gl.TRIANGLES, this.count);
  } else {
   const info = this.hasTriangle ? this.mixed : this.quads;
   if(this.boundIndices!==info.indices){
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,info.indices);this.boundIndices=info.indices;
   }
   if (this.hasTriangle) {
    gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, this.mixedIndices.subarray(0, this.count));
    stats.geometryUploadBytes += this.count * 2;
   }
   drawBufferInfo(gl, info, gl.TRIANGLES, this.count);
  }
  this.reset();
 }
 static triangles = {};
}
