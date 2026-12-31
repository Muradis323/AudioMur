;(()=>{
const speech=el('speechBox'),keys=el('keysBox'),synth=window.speechSynthesis,script=el('scriptText'),list=el('voicesList')
const read=(k,f='')=>{try{return localStorage.getItem('mz.'+k)??f}catch{return f}}
const store=(k,v)=>{try{localStorage.setItem('mz.'+k,v)}catch{}}
function enter(box){player.pause();stream.pause();box.showModal()}
let voices=[],token=0,paused=false,speaking=false,utterance
const tell=t=>el('speechInfo').textContent=t
script.value=read('draft')
script.oninput=()=>store('draft',script.value)
for(const [id,title,min,max] of [['rate','Скорость',50,200],['pitch','Высота',50,180],['volume','Громкость',0,100]]){
 const row=document.createElement('label')
 row.innerHTML=title+'<input type="range" min="'+min+'" max="'+max+'" id="say'+id+'"><output></output>'
 el('speechParams').append(row)
 const slider=row.querySelector('input')
 slider.value=read(id,100)
 slider.oninput=()=>{row.lastChild.textContent=slider.value+'%';store(id,slider.value)}
 slider.oninput()
}
function populate(){
 voices=(synth?.getVoices()||[]).filter(v=>v.localService).sort((a,b)=>Number(/^ru/i.test(b.lang))-Number(/^ru/i.test(a.lang))||a.lang.localeCompare(b.lang))
 list.replaceChildren(...voices.map(v=>new Option(v.name+' · '+v.lang,v.voiceURI)))
 if(voices.some(v=>v.voiceURI===read('voice')))list.value=read('voice')
 if(!voices.length)list.add(new Option('Нет локальных голосов',''))
 if(!speaking)tell(voices.length?'Голоса устройства · настройки применяются при запуске.':'Системные голоса не найдены. Проверь установленные голоса в настройках речи телефона.')
}
list.onchange=()=>store('voice',list.value)
synth?.addEventListener('voiceschanged',populate)
click('textOpen',()=>{enter(speech);populate()})
function stopSpeech(msg='Остановлено'){
 token++;speaking=paused=false;el('speechPause').textContent='Пауза'
 synth?.cancel();tell(msg)
}
click('speechExit',()=>speech.close())
speech.onclose=()=>stopSpeech()
click('speechStop',()=>stopSpeech())
click('speechPause',()=>{
 if(!speaking)return
 paused=!paused
 if(paused)synth.pause();else synth.resume()
 el('speechPause').textContent=paused?'Продолжить':'Пауза'
 tell(paused?'Пауза':'Озвучиваю…')
})
click('speakNow',()=>{
 const text=script.value.trim(),voice=voices[list.selectedIndex]
 stopSpeech()
 if(!text)return tell('Сначала введи текст.')
 if(!voice){populate();return}
 const id=token,parts=[]
 let rest=text
 while(rest){
  let n=rest.length
  if(n>190){const s=rest.slice(0,190);n=Math.max(s.lastIndexOf(' '),s.lastIndexOf('\n'));if(n<1)n=Array.from(s).slice(0,170).join('').length}
  parts.push(rest.slice(0,n));rest=rest.slice(n).trimStart()
 }
 let i=0
 const params={voice,lang:voice.lang,rate:val('sayrate')/100,pitch:val('saypitch')/100,volume:val('sayvolume')/100}
 function next(){
  if(id!==token)return
  if(i===parts.length){stopSpeech('Готово');return}
  if(paused){setTimeout(next,200);return}
  speaking=true;tell('Озвучиваю · '+(i+1)+' / '+parts.length)
  utterance=Object.assign(new SpeechSynthesisUtterance(parts[i++]),params)
  utterance.onend=next
  utterance.onerror=()=>{if(token===id)stopSpeech('Голос недоступен. Выбери другой голос устройства.')}
  synth.speak(utterance)
 }
 synth.resume();next()
})

const notes=[],samples=new Map(),active=new Map(),pointers=new Map()
let ac,master,bass,filter,delay,wet,send,limiter,out,armed=false,pedal=false,selected=0,busy='',recorder,tick,loading=false
const info=t=>el('keysInfo').textContent=t
const bank=new Promise((ok,no)=>{
 const req=indexedDB.open('AudioMur-Keys',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('samples')
 req.onsuccess=()=>ok(req.result);req.onerror=no
}).catch(()=>null)
async function save(i,data){
 const d=await bank
 if(!d)throw Error()
 await new Promise((ok,no)=>{
  const t=d.transaction('samples','readwrite'),s=t.objectStore('samples')
  if(data)s.put(data,i);else s.delete(i)
  t.oncomplete=ok;t.onabort=no
 })
}
// The shared sound has its own key, separate from the 20 individual slots.
const ROOT=9,SHARED='all-keys'
let shared=null,pitched=false
function prepareSound(buffer){
 // Skip the quiet lead-in so a tap produces sound promptly.
 let peak=0,start=buffer.length
 const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
 for(const data of channels)for(let i=0;i<data.length;i++)peak=Math.max(peak,Math.abs(data[i]))
 if(peak<.0005)throw Error('Почти тишина. Попробуй записать погромче.')
 const threshold=Math.max(.0003,peak*.035)
 for(const data of channels)for(let i=0;i<start;i++)if(Math.abs(data[i])>=threshold){start=i;break}
 return {buffer,offset:Math.max(0,start/buffer.sampleRate-.025)}
}
function switchVoice(on){
 pitched=!!shared&&on;store('pitched',pitched?'1':'0')
 el('keyboard').classList.toggle('pitched',pitched)
 el('voiceMode').classList.toggle('on',pitched)
 el('voiceMode').setAttribute('aria-pressed',pitched)
 el('voiceMode').textContent=pitched?'К обычным':'Мой звук'
 refresh()
}
click('voiceMode',()=>{if(!busy&&!loading){quiet();switchVoice(!pitched)}})
click('voiceMic',()=>record(true,true))
click('useTrack',async()=>{
 if(busy||loading)return
 if(!current)return info('Сначала выбери в плеере запись до 15 секунд.')
 if(!confirm('Сделать «'+current.name+'» звуком всех клавиш? '+(shared?'Предыдущий общий звук заменится.':'')))return
 quiet();busy='save';info('Подготовка звука…')
 try{await assign(current.file,true)}catch(err){info(err.name==='Error'?err.message:'Не удалось загрузить трек.')}finally{busy=''}
})
async function load(){
 loading=true
 try{
  const d=await bank
  if(!d)throw Error()
  const records=await new Promise((ok,no)=>{
   const r=d.transaction('samples').objectStore('samples').openCursor(),rows=[]
   r.onerror=no;r.onsuccess=()=>{const c=r.result;if(!c)return ok(rows);rows.push([c.key,c.value]);c.continue()}
  })
  for(const [i,data] of records){
   const decoded=await ac.decodeAudioData(data)
   if(i===SHARED)shared=prepareSound(decoded)
   else{samples.set(i,decoded);notes[i].classList.add('loaded')}
  }
  switchVoice(read('pitched')==='1')
 }catch{info('Не удалось загрузить сохранённые звуки.')}finally{loading=false}
}
const settings={},knobs=[]
for(const [name,title,min,max,start,unit] of [
 ['vol','Громкость',0,100,70,'%'],['tune','Тон',-12,12,0,' пт'],['bass','Бас',-12,12,0,' дБ'],['tone','Яркость',0,100,95,'%'],['echo','Эхо',0,80,0,'%'],['delay','Задержка',60,800,250,' мс'],['tail','Затухание',10,1500,180,' мс']
]){
 const b=document.createElement('button')
 b.className='dial';b.innerHTML='<i></i>'+title+'<output></output>'
 b.setAttribute('role','slider');b.setAttribute('aria-label',title);b.setAttribute('aria-valuemin',min);b.setAttribute('aria-valuemax',max)
 el('knobs').append(b)
 let origin,initial
 function change(v){
  const n=Math.max(min,Math.min(max,Math.round(v)))
  settings[name]=n;store('knob.'+name,n)
  b.setAttribute('aria-valuenow',n);b.style.setProperty('--arc',280*(n-min)/(max-min)+'deg')
  b.lastChild.textContent=n+unit
  if(master)adjust()
 }
 knobs.push(()=>change(start));change(+read('knob.'+name,start))
 const coordinate=e=>matchMedia('(orientation:portrait)').matches?e.clientX:-e.clientY
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);origin=coordinate(e);initial=settings[name]}
 b.onpointermove=e=>{if(b.hasPointerCapture(e.pointerId))change(initial+(coordinate(e)-origin)*(max-min)/140)}
 b.onkeydown=e=>{if(e.key.startsWith('Arrow')){e.preventDefault();change(settings[name]+(['ArrowUp','ArrowRight'].includes(e.key)?1:-1))}}
 b.ondblclick=()=>change(start)
}
click('dialReset',()=>knobs.forEach(reset=>reset()))
function adjust(){
 const smooth=(p,v)=>p.setTargetAtTime(v,ac.currentTime,.018)
 smooth(master.gain,settings.vol/100);smooth(bass.gain,settings.bass)
 smooth(filter.frequency,Math.min(ac.sampleRate/2,240*2**(settings.tone/16)))
 smooth(wet.gain,settings.echo/100);smooth(delay.delayTime,settings.delay/1000)
 for(const {src} of active.values())smooth(src.detune,settings.tune*100)
}
function init(){
 ac=new AudioContext({latencyHint:'interactive'})
 master=ac.createGain();bass=ac.createBiquadFilter();bass.type='lowshelf';bass.frequency.value=240
 filter=ac.createBiquadFilter();filter.Q.value=-3
 delay=ac.createDelay(1);wet=ac.createGain();send=ac.createGain();send.gain.value=.36
 limiter=ac.createDynamicsCompressor();limiter.threshold.value=-10;limiter.ratio.value=12
 bass.connect(filter);filter.connect(master);filter.connect(delay);delay.connect(send).connect(delay);delay.connect(wet).connect(master)
 master.connect(limiter).connect(ac.destination)
 out=ac.createMediaStreamDestination();limiter.connect(out);adjust();load()
}
function release(id,force=false){
 const v=active.get(id)
 if(!v)return
 if(!force&&(pedal||v.sample))return
 const t=ac.currentTime,d=force ? .012:settings.tail/1000
 v.env.gain.cancelScheduledValues(t);v.env.gain.setTargetAtTime(0,t,d/5);v.src.stop(t+d+.02);active.delete(id)
}
function quiet(){
 for(const id of active.keys())release(id,true)
 pointers.clear();notes.forEach(b=>b.classList.remove('down'))
 delay.disconnect();send.disconnect();filter.disconnect();delay=ac.createDelay(1)
 filter.connect(master);filter.connect(delay);delay.connect(send).connect(delay);delay.connect(wet);adjust()
}
function trigger(i,id){
 if(loading||busy==='mic'||busy==='wait'||busy==='save')return
 if(ac.state!=='running')ac.resume()
 if(active.size>=32)release(active.keys().next().value,true)
 release(id,true)
 const sample=pitched?shared.buffer:samples.get(i),src=sample?ac.createBufferSource():ac.createOscillator(),env=ac.createGain(),t=ac.currentTime
 if(sample){
  src.buffer=sample;env.gain.value=1
  if(pitched)src.playbackRate.value=2**((i-ROOT)/12)
 }
 else{
  src.setPeriodicWave(ac.createPeriodicWave(new Float32Array(6),new Float32Array([0,1,.44,.17,.08,.04])))
  src.frequency.value=261.6256*2**(i/12)
  env.gain.setValueAtTime(.001,t);env.gain.linearRampToValueAtTime(.45,t+.007);env.gain.exponentialRampToValueAtTime(.001,t+4)
 }
 src.detune.value=settings.tune*100;src.connect(env).connect(bass)
 const v={src,env,sample};active.set(id,v)
 src.onended=()=>{if(active.get(id)===v)active.delete(id);src.disconnect();env.disconnect()}
 if(sample)src.start(t,pitched?shared.offset:0);else{src.start();src.stop(t+4.1)}
}
const labels=['До','До♯','Ре','Ре♯','Ми','Фа','Фа♯','Соль','Соль♯','Ля','Ля♯','Си']
let white=0
for(let i=0;i<20;i++){
 const b=document.createElement('button'),name=labels[i%12]
 b.className='note';b.textContent=name+(4+Math.floor(i/12));b.dataset.note=i
 if(name.includes('♯')){b.classList.add('black');b.style.left=(white/12*100-2.55)+'%'}else white++
 if(i===ROOT)b.classList.add('root')
 el('keyboard').append(b);notes.push(b)
 b.onpointerdown=e=>{
  e.preventDefault()
  if(loading||(busy&&busy!=='mix'))return
  b.setPointerCapture(e.pointerId)
  if(armed){selected=i;refresh()}
  b.classList.add('down');pointers.set(e.pointerId,i);trigger(i,e.pointerId)
 }
 b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>{
  if(!pointers.has(e.pointerId))return
  pointers.delete(e.pointerId);if(![...pointers.values()].includes(i))b.classList.remove('down')
  release(e.pointerId)
 }
 b.onclick=e=>{
  if(e.detail||loading||(busy&&busy!=='mix'))return
  if(armed){selected=i;refresh()}
  const id=Symbol();trigger(i,id);setTimeout(()=>release(id),300)
 }
}
function refresh(){
 el('voiceMic').hidden=el('useTrack').hidden=armed
 el('voiceMode').hidden=armed||!shared
 el('arm').textContent=armed?'✓ Играть':'Звуки клавиш'
 el('arm').classList.toggle('on',armed)
 el('mixRec').hidden=armed;el('dialReset').hidden=armed
 el('sampleRec').hidden=el('loadSample').hidden=!armed
 el('removeSample').hidden=!armed||!samples.has(selected)
 notes.forEach((b,i)=>b.classList.toggle('chosen',armed&&selected===i))
 if(armed)info(notes[selected].textContent+' · Выбери клавишу и запиши звук до 15 с')
 else if(pitched)info('Мой звук · Ля4 — оригинал при тоне 0 · 20 нот')
 else info('Микрофон · Запиши один звук для всех 20 клавиш')
}
click('keysOpen',()=>{
 enter(keys)
 try{if(!ac)init();ac.resume();armed=false;refresh();if(loading)info('Загружаю звуки…')}
 catch{info('Не удалось запустить звук. Открой в Safari.')}
})
click('arm',()=>{if(!busy&&!loading){quiet();armed=!armed;switchVoice(false)}})
click('holdKey',()=>{
 pedal=!pedal;el('holdKey').classList.toggle('on',pedal);el('holdKey').setAttribute('aria-pressed',pedal)
 if(!pedal)for(const id of active.keys())if(!pointers.has(id))release(id)
})
click('silence',()=>{if(ac)quiet();finish()})
keys.oncancel=e=>{if(busy){e.preventDefault();finish()}}
click('keysExit',()=>{if(busy)return finish();keys.close()})
keys.onclose=()=>{if(ac)quiet()}
function replaceOK(){return !samples.has(selected)||confirm('Заменить звук на '+notes[selected].textContent+'?')}
async function assign(blob,all=false){
 if(!blob.size||blob.size>25*1024*1024)throw Error('Выбери непустой файл до 25 МБ.')
 const data=await blob.arrayBuffer(),buffer=await ac.decodeAudioData(data.slice(0))
 if(buffer.duration>16)throw Error('Сначала обрежь запись до 15 секунд в плеере.')
 if(all){
  const next=prepareSound(buffer)
  await save(SHARED,data)
  shared=next;switchVoice(true)
  return
 }
 await save(selected,data)
 samples.set(selected,buffer);notes[selected].classList.add('loaded');refresh()
 info(notes[selected].textContent+' · Сохранено. Нажми клавишу для проверки.')
}
click('loadSample',()=>{if(!busy&&replaceOK())el('soundFile').click()})
el('soundFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file||busy)return
 busy='save'
 try{await assign(file)}catch(err){info(err.name==='Error'?err.message:'Не удалось прочитать или сохранить звук.')}finally{busy=''}
}
click('removeSample',async()=>{
 if(busy||!confirm('Удалить свой звук с '+notes[selected].textContent+' и вернуть ноту?'))return
 busy='save'
 try{await save(selected,null);samples.delete(selected);notes[selected].classList.remove('loaded');refresh()}
 catch{info('Не удалось убрать звук.')}finally{busy=''}
})
function finish(){
 if(recorder?.state==='recording'){clearInterval(tick);busy='save';info('Сохраняю…');recorder.stop()}
}
async function record(mic,all=false){
 if(busy){if(busy===(mic?'mic':'mix'))finish();return}
 if(loading||mic&&!all&&!replaceOK())return
 if(all&&shared&&!confirm('Записать новый звук для всех клавиш? Предыдущий общий звук заменится. Отдельные записи останутся.'))return
 busy='wait';quiet()
 const button=el(all?'voiceMic':mic?'sampleRec':'mixRec'),old=button.innerHTML
 let source,meterInput,frame
 const level=el('voiceLevel')
 function reset(){
  cancelAnimationFrame(frame);meterInput?.disconnect();level.hidden=true
  if(all){el('useTrack').hidden=false;el('voiceMode').hidden=!shared;el('dialReset').hidden=false}
  if(mic)source?.getTracks().forEach(t=>t.stop())
  clearInterval(tick);recorder=null;busy='';button.innerHTML=old;button.classList.remove('hot')
 }
 try{
  info(mic?'Разреши доступ к микрофону…':'Подготовка записи…')
  await ac.resume()
  source=mic?await navigator.mediaDevices.getUserMedia({audio:true}):out.stream
  if(mic){
   meterInput=ac.createMediaStreamSource(source)
   const meter=ac.createAnalyser();meter.fftSize=512;meterInput.connect(meter)
   const data=new Float32Array(meter.fftSize)
   if(all){level.hidden=false;el('useTrack').hidden=el('voiceMode').hidden=el('dialReset').hidden=true}
   function measure(){
    meter.getFloatTimeDomainData(data)
    let max=0
    for(const v of data)max=Math.max(max,Math.abs(v))
    level.value=Math.sqrt(max)
    frame=requestAnimationFrame(measure)
   }
   if(all)measure()
  }
  const mimeType=['audio/mp4','audio/webm;codecs=opus','audio/ogg;codecs=opus'].find(x=>MediaRecorder.isTypeSupported(x))
  recorder=new MediaRecorder(source,mimeType?{mimeType}:{})
  const parts=[]
  recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
  recorder.onerror=()=>{recorder.onstop=null;reset();info('Запись прервалась. Попробуй ещё раз.')}
  recorder.onstop=async()=>{
   clearInterval(tick);busy='save'
   if(mic)source.getTracks().forEach(t=>t.stop())
   try{
    const type=recorder.mimeType||parts[0]?.type||'audio/mp4',blob=new Blob(parts,{type})
    if(!blob.size)throw Error('Запись пустая. Попробуй ещё раз.')
    if(mic)await assign(blob,all)
    else{
     const ext=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':'webm'
     const ok=await add([new File([blob],'Пианино '+new Date().toLocaleTimeString('ru').replaceAll(':','-')+'.'+ext,{type})])
     info(ok?'Игра сохранена в плейлисте':'Игра добавлена временно. Сохрани файл до закрытия.')
    }
   }catch(err){info(err.name==='Error'?err.message:'Не удалось сохранить запись. Проверь свободное место.')}finally{reset()}
  }
  recorder.start();busy=mic?'mic':'mix';button.classList.add('hot');button.textContent='■ Готово'
  const start=Date.now(),limit=mic?15:600
  const updateTimer=()=>{
   const s=Math.floor((Date.now()-start)/1000)
   info((all?'Скажи «мяу» и нажми «Готово»':mic?'Запись '+notes[selected].textContent:'Запись игры')+' · '+time(s)+' / '+time(limit))
   if(s>=limit)finish()
  }
  tick=setInterval(updateTimer,200);updateTimer()
 }catch{reset();info(mic?'Проверь доступ к микрофону и попробуй снова.':'Браузер не поддерживает запись игры.')}
}
click('mixRec',()=>record(false))
click('sampleRec',()=>record(true))
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&keys.open){finish();if(ac)quiet()}
})
})()

// Monitor only while the dialog is visible. No recording or network output.
;(()=>{
 const box=el('monitorBox'),button=el('liveToggle'),meter=el('liveMeter')
 const msg=t=>el('liveStatus').textContent=t
 let session=null
 function update(){
  for(const id of ['liveVol','liveEcho','liveDelay']){
   const slider=el(id)
   slider.nextElementSibling.textContent=slider.value+(id==='liveDelay'?' мс':'%')
  }
  if(!session?.output)return
  const {context,output,echo,delay}=session,t=context.currentTime
  output.gain.setTargetAtTime(val('liveVol')/100,t,.015)
  echo.gain.setTargetAtTime(val('liveEcho')/100,t,.02)
  delay.delayTime.setTargetAtTime(val('liveDelay')/1000,t,.03)
 }
 for(const id of ['liveVol','liveEcho','liveDelay'])el(id).oninput=update
 function stop(text='Микрофон выключен'){
  const old=session;session=null
  if(old){
   cancelAnimationFrame(old.frame)
   old.output?.disconnect()
   old.stream?.getTracks().forEach(track=>track.stop())
   old.context?.close().catch(()=>{})
  }
  meter.value=0;button.classList.remove('hot');button.innerHTML=icon('mic')+'Включить микрофон'
  msg(text)
 }
 click('liveOpen',()=>{
  player.pause();stream.pause();el('liveVol').value=15;update()
  msg('Ты услышишь себя в наушниках. Запись не сохраняется.');box.showModal()
 })
 click('liveExit',()=>{stop();box.close()})
 box.onclose=()=>stop()
 window.addEventListener('pagehide',()=>{if(session)stop()})
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&session)stop()})
 click('liveToggle',async()=>{
  if(session)return stop()
  const run=session={}
  button.classList.add('hot');button.textContent='Отменить'
  msg('Разреши доступ к микрофону…')
  try{
   const context=run.context=new AudioContext({latencyHint:'interactive'})
   await context.resume()
   if(session!==run)return
   const source=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:false,channelCount:1}})
   if(session!==run||!box.open||document.hidden){source.getTracks().forEach(track=>track.stop());if(run===session)stop();return}
   run.stream=source
   source.getAudioTracks()[0].onended=()=>{if(session===run)stop('Микрофон отключён устройством.')}
   await context.resume()
   if(session!==run)return
   const input=context.createMediaStreamSource(source),filter=context.createBiquadFilter(),analyser=context.createAnalyser()
   filter.type='highpass';filter.frequency.value=75
   const output=run.output=context.createGain(),delay=run.delay=context.createDelay(1),echo=run.echo=context.createGain()
   output.gain.value=0;echo.gain.value=0
   input.connect(filter);filter.connect(analyser);filter.connect(output)
   filter.connect(delay).connect(echo).connect(output)
   update();output.connect(context.destination)
   analyser.fftSize=1024
   const data=new Float32Array(analyser.fftSize)
   function show(){
    if(session!==run)return
    analyser.getFloatTimeDomainData(data)
    let peak=0
    for(const v of data)peak=Math.max(peak,Math.abs(v))
    meter.value=Math.sqrt(peak);run.frame=requestAnimationFrame(show)
   }
   show();button.textContent='Выключить микрофон'
   msg('Микрофон включён · Слышно в реальном времени')
  }catch{if(session===run)stop('Не удалось включить микрофон. Проверь разрешение в браузере.')}
 })
})()
