const pcm=x=>Math.round(Math.max(-1,Math.min(1,x))*32767)
self.onmessage=({data:{ch,sr,fmt,rate}})=>{
 try{
 const n=ch[0].length,k=ch.length
 if(fmt==='mp3'){
  importScripts('./lame.js')
  const encoder=new lamejs.Mp3Encoder(k,sr,rate),parts=[]
  for(let i=0;i<n;i+=1152){
   const block=ch.map(a=>Int16Array.from(a.subarray(i,i+1152),pcm))
   const out=encoder.encodeBuffer(...block)
   if(out.length)parts.push(out)
   if(i%(1152*80)===0)postMessage({progress:i/n})
  }
  parts.push(encoder.flush())
  postMessage({file:new Blob(parts,{type:'audio/mpeg'})})
 }else{
  const v=new DataView(new ArrayBuffer(44+n*2*k))
  const txt=(i,s)=>[...s].forEach((a,j)=>v.setUint8(i+j,a.charCodeAt(0))),u=(i,x)=>v.setUint32(i,x,true)
  txt(0,'RIFF');u(4,36+n*2*k);txt(8,'WAVEfmt ');u(16,16);u(20,1+k*65536);u(24,sr);u(28,sr*2*k);u(32,16*65536+2*k);txt(36,'data');u(40,n*2*k)
  for(let i=0;i<n;i++)for(let j=0;j<k;j++)v.setInt16(44+2*(i*k+j),pcm(ch[j][i]),true)
  postMessage({file:new Blob([v.buffer],{type:'audio/wav'})})
 }
 }catch(e){postMessage({error:e.message})}
}
