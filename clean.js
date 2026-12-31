import init from './rnnoise.js'
self.onmessage=async({data:{channels,amount}})=>{
 try{
  const lib=await init({wasmBinary:await (await fetch('./rnnoise.wasm')).arrayBuffer()})
  const ptr=lib._malloc(480*4),base=ptr>>2
  for(let k=0;k<channels.length;k++){
   const a=channels[k],state=lib._rnnoise_create(0)
   if(!state||!ptr)throw Error('Не хватает памяти')
   const heap=lib.HEAPF32
   // One extra window flushes RNNoise's overlap-add delay.
   for(let i=0;i<a.length+480;i+=480){
    for(let j=0;j<480;j++)heap[base+j]=(a[i+j]||0)*32768
    lib._rnnoise_process_frame(state,ptr,ptr)
    if(i)for(let j=0;j<480&&i-480+j<a.length;j++){
     let p=i-480+j
     a[p]=a[p]*(1-amount)+amount*heap[base+j]/32768
    }
    if(i%48000===0)postMessage({progress:(k+i/a.length)/channels.length})
   }
   lib._rnnoise_destroy(state)
  }
  lib._free(ptr);postMessage({channels},channels.map(a=>a.buffer))
 }catch(e){postMessage({error:e.message})}
}
