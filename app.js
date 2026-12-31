const $=s=>document.querySelector(s), el=id=>$('#'+id),click=(id,f)=>el(id).onclick=f, say=s=>el('status').textContent=s;
const icons={logo:'M2 10v4m5-9v14m5-17v20m5-15v10m5-7v4',wave:'M2 10v4m5-9v14m5-17v20m5-15v10m5-7v4',mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8',up:'M12 16V3m-5 5 5-5 5 5M3 15v5h18v-5',down:'M12 3v13m-5-5 5 5 5-5M3 16v5h18v-5',play:'M6 4v16l14-8z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',back:'M5 5v14M19 5 8 12l11 7z',end:'M19 5v14M5 5l11 7-11 7z',cut:'M9 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 8l13 13M8 16 21 3',ear:'M3 18v-6a9 9 0 1 1 18 0v6M3 13h4v7H3zM21 13h-4v7h4z',reset:'M4 5v6h6M4 11a8 8 0 1 1 1 6',star:'M10 3Q10 12 2 13Q10 14 10 22Q11 14 18 13Q11 12 10 3M19 2v6m-3-3h6',bass:'M2 11v2m4-6v10m4-14v18m4-16v14m4-10v6m4-4v2',film:'M3 9h18v12H3zM3 9 2 5l18-3 1 4zM7 5l3 3m4-4 3 3',dome:'M3 21h18M5 21v-9h14v9M5 12q-1-4 7-9 8 5 7 9M10 21v-5h4v5',hall:'M2 21V5m20 16V5M5 21v-8h14v8M5 13q7-11 14 0M9 21v-5m6 5v-5',robot:'M3 7h18v13H3zM12 7V2m-4 9v2m8-2v2m-6 4h4',tune:'M5 3v5m0 4v9m7-18v10m0 4v4m7-18v6m0 4v8M2 10h6m1 5h6m1-4h6'};
Object.assign(icons,{shuffle:"M3 6h3c5 0 6 12 11 12h4m-3-3 3 3-3 3M3 18h3q2 0 4-4m4-5q2-3 4-3h3m-3-3 3 3-3 3",repeat:"M3 11V8q0-3 3-3h14m-3-3 3 3-3 3M21 13v3q0 3-3 3H4m3-3-3 3 3 3"})
const icon=i=>'<svg viewBox="0 0 24 24"><path d="'+icons[i]+'"/></svg>';
document.querySelectorAll('[data-i]').forEach(x=>x.insertAdjacentHTML('afterbegin',icon(x.dataset.i)));
const player=el('audio'),val=k=>+el(k).value,time=x=>Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0')
const tracks=[],tabs=[...document.querySelectorAll('nav button')],c=$('canvas'),g=c.getContext('2d')
let current,ctx,input,analysis,chain,fx=0,raw=false,loop=false,shuffle=false,stopAt=0,rec,job=false,page=0,output,trackURL,downURL,peaks=[],busyMic=false
const db=new Promise((ok,no)=>{const r=indexedDB.open('AudioMur-3',1);r.onupgradeneeded=()=>r.result.createObjectStore('tracks',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=no})
async function disk(op,...args){const d=await db;return new Promise((ok,no)=>{const t=d.transaction('tracks',op==='getAll'?'readonly':'readwrite'),q=t.objectStore('tracks')[op](...args);t.oncomplete=()=>ok(q.result);t.onabort=no})}
function controls(){
 const blocked=job||busyMic
 document.querySelectorAll('button,select,input').forEach(b=>b.disabled=blocked)
 if(rec)el('rec').disabled=false
}
function pageTo(n){
 page=n;stopAt=0;tabs.forEach((b,i)=>b.classList.toggle('on',i===n))
 ;['studio','editor','converter'].forEach((k,i)=>el(k).hidden=n!==i+1)
 el('deck').hidden=n===1;el('effects').hidden=n===1
 if(n===1)player.pause()
 el('out').hidden=true
 if(n===2)scan()
 draw()
}
tabs.forEach((b,i)=>b.onclick=()=>pageTo(i))
const modes=['Чистый','Диктор','Бас','Кино','Мечеть','Аль-Харам','Студия','Робот']
modes.forEach((name,i)=>{const b=document.createElement('button');b.innerHTML=icon(['wave','mic','bass','film','dome','hall','tune','robot'][i])+name;b.onclick=()=>{fx=i;raw=false;update()};el('presets').append(b)})
for(const [id,title] of [['low','Низы'],['mid','Середина'],['high','Верхи'],['gain','Усиление']]){
 el('prefs').insertAdjacentHTML('beforeend','<label>'+title+'<input type="range" min="-12" max="12" value="0" id="'+id+'"><output id="'+id+'V">0 дБ</output></label>')
 el(id).oninput=()=>{raw=false;update()}
}
function graph(o,source,target){
 const filters=['lowshelf','peaking','highshelf'].map((type,i)=>{let b=o.createBiquadFilter();b.type=type;b.frequency.value=[170,1500,4800][i];return b})
 const [low,mid,high]=filters,amp=o.createGain(),mod=o.createGain(),depth=o.createGain(),osc=o.createOscillator(),wet=o.createGain(),cv=o.createConvolver(),sum=o.createGain(),limit=o.createDynamicsCompressor()
 osc.frequency.value=65;osc.connect(depth).connect(mod.gain);osc.start()
 source.connect(low).connect(mid).connect(high).connect(mod).connect(amp).connect(sum)
 amp.connect(cv).connect(wet).connect(sum)
 limit.threshold.value=-2;limit.ratio.value=14;limit.knee.value=1;limit.attack.value=.002;limit.release.value=.15
 sum.connect(limit).connect(target)
 let last=-1
 function apply(){
  const m=raw?0:val('mix')/100,k=raw?0:fx
  const p=[[0,0,0],[1,4,2],[9,0,-1],[5,1,2],[-1,1,0],[0,2,2],[2,2,4],[0,0,0]][k]
  filters.forEach((f,i)=>f.gain.value=(raw?0:val(['low','mid','high'][i]))+p[i]*m)
  depth.gain.value=k===7?m:0;mod.gain.value=1-depth.gain.value
  amp.gain.value=raw?1:10**(val('gain')/20)
  let t=[0,0,0,.65,1.8,3.8,.22,0][k]
  if(k!==last&&t){let ir=o.createBuffer(2,Math.round(t*o.sampleRate),o.sampleRate),seed=7;for(let j=0;j<2;j++){let a=ir.getChannelData(j);for(let i=0;i<a.length;i++){seed=seed*16807%2147483647;a[i]=(seed/1073741824-1)*(1-i/a.length)**3}}cv.buffer=ir}
  last=k;wet.gain.value=t?m*[0,0,0,.45,1.05,1.6,.24,0][k]:0
 }
 apply();return apply
}
function update(){
 el('amt').textContent=val('mix')+'%';el('original').classList.toggle('on',raw)
 ;[...el('presets').children].forEach((b,i)=>b.classList.toggle('on',!raw&&i===fx))
 for(let k of ['low','mid','high','gain'])el(k+'V').textContent=val(k)+' дБ'
 chain?.()
}
el('mix').oninput=()=>{raw=false;update()}
click('original',()=>{raw=!raw;update()})
click('reset',()=>{raw=false;fx=0;for(let k of ['low','mid','high','gain'])el(k).value=0;el('mix').value=65;update()})
function unlock(){
 if(!ctx){ctx=new AudioContext();input=ctx.createMediaElementSource(player);analysis=ctx.createAnalyser();analysis.fftSize=1024;analysis.connect(ctx.destination);chain=graph(ctx,input,analysis)}
 if(ctx.state!=='running')ctx.resume()
 return ctx
}
function list(){
 el('count').textContent=tracks.length;el('queue').replaceChildren()
 tracks.forEach((t,i)=>{
 const row=document.createElement('div'),b=document.createElement('button'),x=document.createElement('button'),span=document.createElement('span')
 row.className='item';b.className=t===current?'on':'bare';span.className='cut';span.textContent=t.name;b.append(document.createTextNode(String(i+1).padStart(2,'0')),span)
 b.onclick=()=>{if(page===1)pageTo(0);if(t===current)toggle();else select(t,true)}
 x.textContent='×';x.className='bare';x.ariaLabel='Убрать '+t.name
 x.onclick=async()=>{if(!confirm('Убрать «'+t.name+'» из плейлиста и удалить его локальную копию?'))return
 tracks.splice(tracks.indexOf(t),1);if(t===current)select(tracks[i]||tracks[0]);list();try{await disk('delete',t.id)}catch{say('Не удалось удалить копию из хранилища.')}}
 row.append(b,x);el('queue').append(row)
 })
 controls()
}
async function add(files){
 let added=Array.from(files,(file,i)=>({name:file.name,file,id:crypto.randomUUID(),date:Date.now()+i}))
 if(!added.length)return
 tracks.push(...added);select(added[0]);say('В плейлисте · '+tracks.length)
 try{for(let track of added)await disk('put',track)}catch{say('Не хватило хранилища. Новые файлы могут исчезнуть после закрытия.')}
}
function select(t,start=false){
 player.pause();stopAt=0;peaks=[];current=t
 if(trackURL)URL.revokeObjectURL(trackURL)
 el('name').textContent=t?.name||'Добавь аудиофайл'
 el('info').textContent=t?(t.file.size/1048576).toFixed(2)+' МБ · '+t.name.split('.').pop().toUpperCase():'M4A · MP3 · WAV'
 if(t){trackURL=URL.createObjectURL(t.file);player.src=trackURL;player.load();if(start)play()}
 else{player.removeAttribute('src');player.load();say('Плейлист пуст.')}
 list();draw()
}
const restored=disk('getAll').then(items=>{tracks.push(...items.sort((a,b)=>a.date-b.date));if(!current&&tracks.length)select(tracks[0]);else list()}).catch(()=>say('Плейлист работает до закрытия страницы.'))
function pick(){el('files').value='';el('files').click()}
click('add',pick);click('more',pick);el('files').onchange=async e=>{const batch=[...e.target.files];await restored;if(page===1)pageTo(0);await add(batch)}
function duration(){return Number.isFinite(player.duration)?player.duration:0}
function play(){if(!current)return pick();unlock();player.play().catch(e=>{if(e.name!=='AbortError')say('Не удалось начать воспроизведение. Проверь формат файла.')})}
function toggle(){if(player.paused){stopAt=0;play()}else player.pause()}
function move(step){if(!tracks.length)return pick();let i=tracks.indexOf(current);if(shuffle&&tracks.length>1)step=1+Math.floor(Math.random()*(tracks.length-1));select(tracks[(i+step+tracks.length)%tracks.length],true)}
click('play',toggle);click('prev',()=>move(-1));click('next',()=>move(1))
click('repeat',()=>{loop=!loop;el('repeat').classList.toggle('active',loop);say(loop?'Повтор трека включён':'Повтор выключен')})
click('shuffle',()=>{shuffle=!shuffle;el('shuffle').classList.toggle('active',shuffle);say(shuffle?'Случайный порядок':'По порядку')})
player.onloadedmetadata=()=>{if(player.duration===Infinity)player.currentTime=1e9;resetTrim();if(page===2)scan();draw()}
player.ondurationchange=()=>{if(duration()){resetTrim();if(player.currentTime>duration())player.currentTime=0;draw()}}
player.onerror=()=>{if(current)say('Браузер не смог открыть трек. Попробуй другой файл.')}
player.onplay=()=>{el('play').innerHTML=icon('pause');el('play').ariaLabel='Пауза';animate()}
player.onpause=()=>{el('play').innerHTML=icon('play');el('play').ariaLabel='Воспроизвести';draw()}
player.onended=()=>{if(stopAt){stopAt=0;return}if(loop){player.currentTime=0;play()}else if(shuffle||tracks.indexOf(current)<tracks.length-1)move(1)}
el('seek').oninput=()=>seek(val('seek'))
function seek(f){if(duration()){stopAt=0;player.currentTime=duration()*f;draw()}}
c.onclick=e=>seek(e.offsetX/c.clientWidth)
function setTrim(a,b){
 let d=duration();a=Math.max(0,Math.min(a,d));b=Math.max(a,Math.min(b,d))
 for(let k of ['left','right','a','b']){el(k).max=d;el(k).value=(k==='a'||k==='left'?a:b).toFixed(2)}
 el('from').textContent=time(a);el('to').textContent=time(b);draw()
}
function resetTrim(){setTrim(0,duration())}
for(let k of ['left','a'])el(k)[k==='a'?'onchange':'oninput']=()=>setTrim(Math.min(val(k),val('b')),val('b'))
for(let k of ['right','b'])el(k)[k==='b'?'onchange':'oninput']=()=>setTrim(val('a'),Math.max(val('a'),val(k)))
click('full',resetTrim)
click('listen',()=>{if(!current)return pick();if(val('b')<=val('a'))return say('Выбери фрагмент.');stopAt=val('b');player.currentTime=val('a');play()})
let scanning,frame
async function scan(){
 let t=current;if(!t||scanning===t||peaks.length||t.file.size>30000000||duration()>600)return
 scanning=t
 try{let b=await unlock().decodeAudioData(await t.file.arrayBuffer());if(current!==t)return
 let a=b.getChannelData(0),step=Math.ceil(a.length/600)
 for(let i=0;i<a.length;i+=step){let p=0;for(let j=i;j<Math.min(i+step,a.length);j+=4)p=Math.max(p,Math.abs(a[j]));peaks.push(p)}
 draw()}catch{}finally{if(scanning===t)scanning=null}
}
function draw(){
 let w=c.clientWidth,h=c.clientHeight;if(!w)return
 if(c.width!==w*2||c.height!==h*2){c.width=w*2;c.height=h*2;g.scale(2,2)}
 const d=duration(),f=d?player.currentTime/d:0
 el('time').textContent=time(player.currentTime||0);el('total').textContent=time(d);el('seek').value=f
 g.clearRect(0,0,w,h);g.fillStyle='#353245';for(let j=1;j<12;j++)g.fillRect(w*j/12,0,.6,h)
 let spectrum=new Uint8Array(512);if(analysis&&!player.paused)analysis.getByteFrequencyData(spectrum)
 let grad=g.createLinearGradient(0,0,w,0);['#7057fd','#af85ff','#f2caff','#b08aff','#7965fc'].forEach((s,i)=>grad.addColorStop(i/4,s));g.fillStyle=grad
 for(let x=3;x<w;x+=4){let u=x/w,p=page===2&&peaks.length?peaks[Math.floor(u*peaks.length)]*1.6:!player.paused?spectrum[Math.floor(2+u*u*380)]/255:current?.015:(.22+.78*Math.sin(u*19+.6)**2)*(.23+.77*Math.abs(Math.sin(x*345.15)*Math.cos(x*7.9)));let r=Math.max(1.3,Math.min(1,p)*h*.43);g.fillRect(x,h/2-r,2.6,r*2)}
 if(page===2&&d){g.fillStyle='#080916bb';g.fillRect(0,0,w*val('a')/d,h);g.fillRect(w*val('b')/d,0,w,h);g.fillStyle='#f9c5e1';for(let k of ['a','b'])g.fillRect(w*val(k)/d-1,0,2,h)}
 if(current){g.fillStyle='#ff8296';g.fillRect(f*w,0,2,h)}
}
function animate(){cancelAnimationFrame(frame);if(stopAt&&player.currentTime>=stopAt){player.pause();stopAt=0}draw();if(!player.paused)frame=requestAnimationFrame(animate)}
player.ontimeupdate=()=>{if(stopAt&&player.currentTime>=stopAt)player.pause()}
window.onresize=draw;update();draw()
function result(file){
 output=file;el('out').hidden=false;el('progress').hidden=true;el('job').textContent='Готово'
 el('message').textContent=file.name+' · '+(file.size/1048576).toFixed(2)+' МБ'
 if(downURL)URL.revokeObjectURL(downURL);downURL=URL.createObjectURL(file)
 el('readyFile').hidden=false;el('download').href=downURL;el('download').download=file.name;el('download').textContent='Скачать '+file.name.split('.').pop().toUpperCase()
 el('share').hidden=!navigator.canShare?.({files:[file]});el('keep').hidden=false
 el('out').scrollIntoView({block:'nearest'})
}
click('share',async()=>{try{await navigator.share({files:[output]})}catch(e){if(e.name!=='AbortError')say('Используй кнопку скачивания.')}})
click('keep',async()=>{await add([output]);pageTo(0);say('Копия добавлена в плейлист.')})
let meterTimer
click('rec',async()=>{
 if(rec){el('rec').disabled=true;if(rec.state==='recording')rec.stop();return}
 let stream
 try{
  player.pause();busyMic=true;controls();el('timer').textContent='00:00'
  const context=unlock()
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Нужен современный браузер с доступом к микрофону по HTTPS.')
  stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})
  let meter=context.createAnalyser();context.createMediaStreamSource(stream).connect(meter)
  const mimeType=['audio/mp4','audio/webm;codecs=opus','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t))
  rec=new MediaRecorder(stream,mimeType?{mimeType}:{});let parts=[],start=performance.now(),data=new Float32Array(meter.fftSize)
  rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
  rec.onstop=async()=>{
   clearInterval(meterTimer);stream.getTracks().forEach(t=>t.stop())
   const type=rec.mimeType||parts[0]?.type||'audio/webm',ext=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm'
   rec=null;busyMic=false;controls();el('rec').innerHTML=icon('mic')+'Начать запись';el('level').style.width='0%'
   pageTo(0)
   if(!parts.length)return say('Пустая запись. Проверь микрофон.')
   const f=new File(parts,['Запись',new Date().toLocaleString('ru-RU').replaceAll(':','-')].join(' ')+'.'+ext,{type})
   result(f);el('keep').hidden=true;await add([f])
  }
  rec.start();el('rec').textContent='■ Остановить';controls()
  meterTimer=setInterval(()=>{meter.getFloatTimeDomainData(data);el('level').style.width=Math.min(100,Math.max(...data)*240)+'%';el('timer').textContent=time((performance.now()-start)/1000)},90)
 }catch(e){stream?.getTracks().forEach(t=>t.stop());busyMic=false;rec=null;controls();pageTo(0);say('Запись недоступна. Открой сайт в Safari и разреши микрофон. '+e.message)}
})
function encode(b,fmt,rate){
 return new Promise((ok,no)=>{
 const w=new Worker('./encode.js'),ch=[]
 w.onerror=()=>{w.terminate();no(Error('Не запустился кодировщик. Обнови приложение при включённом интернете.'))}
 w.onmessage=({data})=>{if(data.progress!==undefined){el('progress').value=data.progress;return}
 w.terminate();if(data.error)no(Error(data.error));else ok(data.file)}
 for(let j=0;j<Math.min(2,b.numberOfChannels);j++)ch.push(b.getChannelData(j).slice())
 w.postMessage({ch,sr:b.sampleRate,fmt,rate},ch.map(x=>x.buffer))
 })
}
async function exportAudio(trim){
 if(!current)return pick()
 const item=current,fmt=trim?el('format').value:'mp3',rate=trim?192:val('rate'),process=!raw&&(trim||el('bake').checked)
 const start=trim?val('a'):0,end=trim?val('b'):Infinity
 if(end<=start)return say('Укажи конец позже начала.')
 job=true;controls();player.pause();stopAt=0;el('out').hidden=false;el('progress').hidden=false;el('readyFile').hidden=true
 el('job').textContent='Читаю аудио…';el('message').textContent='Оставь окно открытым.';el('progress').removeAttribute('value');el('out').scrollIntoView({block:'nearest'})
 try{
  const context=unlock()
  let b=await context.decodeAudioData(await item.file.arrayBuffer())
  let len=Math.min(b.duration,end)-start
  if(len<=0)throw Error('Проверь границы фрагмента.')
  if(trim||process||![44100,48000].includes(b.sampleRate)){
   let sr=[44100,48000].includes(b.sampleRate)?b.sampleRate:44100
   const o=new OfflineAudioContext(Math.min(b.numberOfChannels,2),Math.ceil(len*sr),sr)
   const source=o.createBufferSource(),edge=o.createGain();source.buffer=b
   if(process)graph(o,source,edge);else source.connect(edge)
   if(trim&&el('fade').checked){const r=Math.min(.1,len/2);edge.gain.setValueAtTime(0,0);edge.gain.linearRampToValueAtTime(1,r);edge.gain.setValueAtTime(1,len-r);edge.gain.linearRampToValueAtTime(0,len)}
   edge.connect(o.destination);source.start(0,start,len);b=await o.startRendering()
  }
  el('job').textContent='Сохраняю '+fmt.toUpperCase();const blob=await encode(b,fmt,rate)
  const name=item.name.replace(/\.[^.]*$/,'')+(trim?' — фрагмент':' — '+rate)+'.'+fmt
  result(new File([blob],name,{type:blob.type}))
 }catch(e){el('progress').hidden=true;el('job').textContent='Не удалось сохранить';el('message').textContent='Проверь формат и свободную память. '+e.message}
 finally{job=false;controls()}
}
click('convert',()=>exportAudio(false));click('saveTrim',()=>exportAudio(true))
if('serviceWorker' in navigator){
 navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{el('offline').textContent='● Готово офлайн';el('offline').style.color='#98ebc7'}).catch(()=>el('offline').textContent='Офлайн-копия недоступна. Открой по HTTPS.')
}else el('offline').textContent='Для установки открой ссылку в Safari.'
