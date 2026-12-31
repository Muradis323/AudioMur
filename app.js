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
 const blocked=job||busyMic||!!linkJob
 document.querySelectorAll('button,select,input').forEach(b=>b.disabled=blocked)
 if(rec)el('rec').disabled=false
 if(linkJob)el('cancelLink').disabled=false
}
function pageTo(n){
 page=n;stopAt=0;tabs.forEach((b,i)=>b.classList.toggle('on',i===n))
 ;['studio','editor','converter'].forEach((k,i)=>el(k).hidden=n!==i+1)
 el('deck').hidden=n===1;el('effects').hidden=n===1
 if(n===1){player.pause();stream.pause();showLink(false)}
 el('out').hidden=true
 if(n===2)scan();if(n!==1&&!el('pro').hidden)meter()
 draw()
}
tabs.forEach((b,i)=>b.onclick=()=>pageTo(i))
const modes=['Чистый','Диктор','Бас','Кино','Мечеть','Аль-Харам','Студия','Робот']
modes.forEach((name,i)=>{const b=document.createElement('button');b.innerHTML=icon(['wave','mic','bass','film','dome','hall','tune','robot'][i])+name;b.onclick=()=>{usePatch({},name,[0,0,0,0,i,val("mix")])};el('presets').append(b)})
for(const [id,title] of [['low','Низы'],['mid','Середина'],['high','Верхи'],['gain','Усиление']]){
 el('prefs').insertAdjacentHTML('beforeend','<label>'+title+'<input type="range" min="-12" max="12" value="0" id="'+id+'"><output id="'+id+'V">0 дБ</output></label>')
 el(id).oninput=()=>{raw=false;update()}
}
const groups=[
 ['Фильтры и паузы','wave','Срез убирает низкий гул. Если пропадают тихие слоги, уменьши порог или глубину приглушения.',[
 ['hp','Низкий срез',0,200,5,0,'Гц'],['hum','Сетевой гул',[0,50,60],0,0,0,'Гц'],['gate','Порог тишины',-70,-25,1,-52,'дБ'],['floor','Приглушение пауз',0,100,1,0,'%'],['releaseGate','Сглаживание',15,120,5,45,'мс']]],
 ['Тембр голоса','mic','Теплота добавляет гармоники. Де-эссер смягчает резкие «с» и «ш».',[
 ['warm','Теплота',0,100,1,0,'%'],['body','Плотность · 180 Гц',-8,8,.5,0,'дБ'],['box','Гулкость · 380 Гц',-9,6,.5,0,'дБ'],['clarity','Разборчивость · 3 кГц',-6,9,.5,0,'дБ'],['air','Воздух · 11 кГц',-6,9,.5,0,'дБ'],['ess','Де-эссер',0,100,1,0,'%'],['essHz','Частота де-эссера',4000,9500,250,6500,'Гц']]],
 ['Эквалайзер · 10 полос','tune','Двойное касание названия возвращает исходное значение.',[31,63,125,250,500,1000,2000,4000,8000,16000].map((h,i)=>['band'+i,h<1000?h+' Гц':h/1000+' кГц',-12,12,.5,0,'дБ'])],
 ['Компрессор и уровень','bass','Компрессор сглаживает перепады громкости. Следи за пиком на выходе и оставляй запас.',[
 ['pre','Вход',-18,18,.5,0,'дБ'],['ratio','Сжатие',1,10,.5,1,': 1'],['threshold','Порог',-48,-4,1,-20,'дБ'],['attack','Атака',1,90,1,10,'мс'],['release','Восстановление',40,650,10,180,'мс'],['knee','Мягкость перехода',0,30,1,10,'дБ'],['makeup','Выход',-18,15,.5,0,'дБ'],['ceiling','Порог лимитера',-12,0,.5,-2,'дБ']]],
 ['Реверберация','dome','Объём помещения. Небольшая задержка отделяет голос от отражений.',[
 ['room','Уровень',0,100,1,0,'%'],['decay','Длина',.2,6,.1,1.8,'с'],['predelay','Предзадержка',0,150,1,28,'мс'],['tone','Яркость отражений',1000,16000,250,7000,'Гц']]],
 ['Эхо','hall','Время между повторами и глубина затухания. Фильтр делает повторы мягче.',[
 ['echo','Уровень',0,85,1,0,'%'],['delay','Интервал',45,1000,5,285,'мс'],['feedback','Обратная связь',0,78,1,27,'%'],['dark','Частота среза',800,12000,100,4700,'Гц']]],
 ['Двойной голос и панорама','film','Вторая копия голоса слегка меняет задержку. Смешай её с основной для эффекта хора.',[
 ['double','Дубль',0,75,1,0,'%'],['distance','Запаздывание',8,65,1,24,'мс'],['lfo','Модуляция',0,6,.1,1.8,'мс'],['speed','Скорость модуляции',.1,3,.1,.6,'Гц'],['pan','Панорама',-100,100,1,0,'%']]]
]
const settings=groups.flatMap(g=>g[3]),defaults=Object.fromEntries(settings.map(s=>[s[0],s[5]]))
let p={...defaults},preset='',meterFrame,noiseWorker
const patches={
 'Студийный вокал':{hp:75,body:1.5,box:-2,clarity:2,air:2,ess:44,ratio:3,threshold:-20,makeup:3,room:19,decay:1.6,predelay:40,double:7},
 'Тёплый баритон':{hp:60,body:3,box:-1.5,clarity:1.5,warm:30,ess:25,ratio:2.5,makeup:2,room:12,decay:1.1},
 'Чистая речь':{hp:90,floor:68,gate:-52,box:-2,clarity:2.5,ess:39,ratio:3,threshold:-22,makeup:3},
 'Вокал с эхом':{hp:75,box:-2,clarity:1.5,ratio:2,ess:32,makeup:2,echo:23,delay:345,feedback:35,room:22,decay:2.3,predelay:50},
 'Большой зал':{hp:65,box:-1.5,air:1,room:41,predelay:62,decay:4.3,tone:5750,echo:8,delay:175,feedback:19},
 'Мягкое чтение':{hp:70,body:1,box:-1,ess:28,ratio:1.5,room:17,decay:2.5,predelay:47,tone:5500},
 'Объёмный хор':{hp:80,air:2,double:39,lfo:3.3,speed:.8,distance:32,room:23,decay:2.1,ratio:2},
 'Радио':{hp:95,body:2,clarity:2,air:1,ess:50,ratio:5,threshold:-25,attack:4,release:110,warm:25,makeup:6}
}
function toneGraph(o,source,target){
 const gain=(v=1)=>{let n=o.createGain();n.gain.value=v;return n}
 const filter=(kind,hz,q=.707)=>{let n=o.createBiquadFilter();n.type=kind;n.frequency.value=hz;n.Q.value=q;return n}
 const db=x=>10**(x/20)
 const ms=x=>x*.001
 const live=o===ctx
 const set=(a,v)=>{if(live)a.setTargetAtTime(v,o.currentTime,.009);else a.value=v}
 const original=gain(0),active=gain(),pre=gain(),trim=gain(),output=gain(),sum=gain()
 source.connect(original).connect(target)
 const hp=filter('highpass',20),notches=[1,2,3].map(()=>filter('peaking',50,22))
 const eq=[...groups[2][3].map((_,i)=>filter('peaking',[31,63,125,250,500,1000,2000,4000,8000,16000][i],1.38)),
 filter('peaking',180),filter('peaking',380,1.1),filter('peaking',3000),filter('highshelf',11000),
 filter('lowshelf',170),filter('peaking',1500),filter('highshelf',4800)]
 const join=(...ns)=>ns.reduce((a,b)=>a.connect(b))
 const highpassed=gain(),unfiltered=gain()
 source.connect(pre);join(pre,hp,highpassed,trim);join(pre,unfiltered,trim)
 const gateGain=gain(),postEQ=join(trim,...notches,...eq)
 function curve(fn,size=4097){
  const n=o.createWaveShaper();n.curve=Float32Array.from({length:size},(_,i)=>fn(i*2/(size-1)-1));return n
 }
 // Rectified side chains control gain without processing audio on the UI thread.
 function envelope(signal){
  const lp=filter('lowpass',10,.5)
  join(signal,curve(Math.abs),lp);return lp
 }
 const detector=envelope(pre),sense=gain(),amount=gain()
 join(detector,sense,curve(x=>Math.max(0,Math.min(1,x))**2),amount,gateGain.gain)
 join(postEQ,gateGain)
 const essBand=filter('bandpass',6500,1.1),essShelf=filter('highshelf',6500),essAmount=gain(),sensitivity=gain(39)
 join(gateGain,essBand)
 join(envelope(essBand),sensitivity,curve(x=>Math.max(0,x)),essAmount,essShelf.gain)
 gateGain.connect(essShelf)
 const dry=gain(),warm=gain(0),mix=gain(),saturate=curve(x=>Math.tanh(2.4*x)/1.6)
 join(essShelf,dry,mix);join(essShelf,saturate,warm,mix)
 const comp=o.createDynamicsCompressor(),bypass=gain(),squash=gain(0),body=gain()
 join(mix,comp,squash,body);join(mix,bypass,body)
 const osc=o.createOscillator(),robot=gain(),mod=gain(0)
 osc.frequency.value=68;osc.start();join(osc,mod,robot.gain);join(body,robot,sum)
 const dl=o.createDelay(1.2),fb=gain(),low=filter('lowpass',4700),repeat=gain(0)
 join(robot,dl,low,repeat,sum);join(low,fb,dl)
 const delay=o.createDelay(.2),chorus=gain(0),lfo=o.createOscillator(),depth=gain(0)
 lfo.start();join(lfo,depth,delay.delayTime);join(robot,delay,chorus,sum)
 const cv=o.createConvolver(),wet=gain(0),early=o.createDelay(.2),tone=filter('lowpass',7000)
 join(robot,early,cv,tone,wet,sum)
 const pan=o.createStereoPanner(),lim=o.createDynamicsCompressor()
 lim.ratio.value=20;lim.knee.value=0;lim.attack.value=.001;lim.release.value=.13
 join(sum,output,pan,lim,active,target)
 let length=0
 function apply(){
  set(original.gain,raw?1:0);set(active.gain,raw?0:1)
  const m=val('mix')/100,k=fx
  set(pre.gain,db(p.pre));set(hp.frequency,p.hp||20);set(highpassed.gain,p.hp?1:0);set(unfiltered.gain,p.hp?0:1)
  notches.forEach((f,i)=>{set(f.frequency,(p.hum||50)*(i+1));set(f.gain,p.hum?[-30,-20,-12][i]:0)})
  set(detector.frequency,1000/p.releaseGate);set(sense.gain,1/db(p.gate));set(amount.gain,p.floor/100);set(gateGain.gain,1-p.floor/100)
  const boosts=[[0,0,0],[1,4,2],[9,0,-1],[5,1,2],[-1,1,0],[0,2,2],[2,2,4],[0,0,0]][k]
  const levels=[...eq.slice(0,10).map((_,i)=>p['band'+i]),p.body,p.box,p.clarity,p.air,...['low','mid','high'].map((key,i)=>val(key)+m*boosts[i])]
  eq.forEach((b,i)=>set(b.gain,levels[i]))
  set(essBand.frequency,p.essHz);set(essShelf.frequency,p.essHz*.83);set(essAmount.gain,-p.ess*.13)
  set(warm.gain,p.warm/100);set(dry.gain,1-p.warm/100)
  set(comp.attack,ms(p.attack));set(comp.release,ms(p.release));set(comp.knee,p.knee);set(comp.threshold,p.threshold);set(comp.ratio,p.ratio)
  set(squash.gain,p.ratio>1?db(.5*p.threshold*(1-1/p.ratio)):0);set(bypass.gain,p.ratio>1?0:1)
  set(robot.gain,k===7?1-m:1);set(mod.gain,k===7?m:0)
  set(dl.delayTime,ms(p.delay));set(low.frequency,p.dark);set(fb.gain,p.feedback/100);set(repeat.gain,p.echo/100)
  set(delay.delayTime,ms(p.distance));set(lfo.frequency,p.speed);set(depth.gain,ms(p.lfo));set(chorus.gain,p.double/100)
  const time=p.room?p.decay:[0,0,0,.65,1.8,3.8,.22,0][k]
  if(time&&time!==length){
   length=time
   const ir=o.createBuffer(2,Math.round(time*o.sampleRate),o.sampleRate)
   let seed=7
   for(let j=0;j<2;j++){const a=ir.getChannelData(j);for(let i=0;i<a.length;i++){seed=seed*16807%2147483647;a[i]=(seed/1073741824-1)*(1-i/a.length)**3}}
   cv.buffer=ir
  }
  set(early.delayTime,ms(p.predelay));set(tone.frequency,p.tone)
  set(wet.gain,p.room?p.room*.016:m*[0,0,0,.45,1.05,1.6,.24,0][k])
  set(output.gain,db(p.makeup+val('gain')));set(pan.pan,p.pan/100);set(lim.threshold,p.ceiling)
 }
 apply();return apply
}
function refreshPro(){
 for(const [k,,,,,,unit] of settings){
  el('s_'+k).value=p[k];el('v_'+k).textContent=k==='hum'&&!p[k]?'Выкл.':k==='hp'&&!p[k]?'Выкл.':p[k]+' '+unit
 }
 for(const b of el('styles').children)b.classList.toggle('on',b.textContent===preset&&!raw)
 el('ab').classList.toggle('on',raw);el('ab').textContent=raw?'Вернуть FX':'Оригинал'
 el('proText').textContent=raw?'Сейчас звучит оригинал.':preset?'Звук · '+preset:'Выбери готовый звук или настрой каждый модуль отдельно.'
}
function usePatch(values={},name='',quick=[0,0,0,0,0,65]){
 p={...defaults,...values};preset=name;raw=false
 ;['low','mid','high','gain'].forEach((k,i)=>el(k).value=quick[i])
 fx=quick[4];el('mix').value=quick[5];update()
}
function tip(s){el('note').textContent=s}
for(const [title,ic,hint,options] of groups){
 const d=document.createElement('details')
 d.innerHTML='<summary>'+icon(ic)+title+'</summary><p>'+hint+'</p>'
 for(const [key,name,min,max,step,v,unit] of options){
  const area=document.createElement('div');area.className='setting'
  area.innerHTML='<label for="s_'+key+'"><span>'+name+'</span><output id="v_'+key+'"></output></label>'
  const field=document.createElement(Array.isArray(min)?'select':'input');field.id='s_'+key
  if(Array.isArray(min))min.forEach(x=>field.add(new Option(x?x+' Гц':'Выкл.',x)))
  else Object.assign(field,{type:'range',min,max,step})
  field.value=v
  function adjust(){p[key]=Number(field.value);preset='';raw=false;update()}
  field.oninput=key==='decay'?()=>area.querySelector('output').textContent=field.value+' с':adjust
  field.onchange=adjust
  area.querySelector('label').ondblclick=()=>{field.value=v;adjust()}
  area.append(field);d.append(area)
 }
 const reset=document.createElement('button');reset.textContent='Сбросить раздел';reset.className='mini bare'
 reset.onclick=()=>{for(const [k] of options)p[k]=defaults[k];preset='';raw=false;update()}
 d.append(reset);el('modules').append(d)
}
for(const [name,settings] of Object.entries(patches)){
 const b=document.createElement('button');b.textContent=name;b.onclick=()=>{usePatch(settings,name);tip('')};el('styles').append(b)
}
click('proToggle',()=>{
 const open=el('pro').hidden;el('pro').hidden=!open
 el('proToggle').setAttribute('aria-expanded',open)
 el('effects').classList.toggle('proOpen',open)
 if(open){refreshPro();meter();el('effects').scrollIntoView({block:'start',behavior:'smooth'})}
})
click('proPlay',toggle);click('ab',()=>{raw=!raw;update()})
click('saveJump',()=>{el('master').open=true;el('master').scrollIntoView({block:'center',behavior:'smooth'})})
click('bounce',()=>{if(raw){raw=false;update()}exportAudio(false,true)})
click('proReset',()=>{usePatch();tip('Обработка сброшена.')})
let bank=[]
try{bank=JSON.parse(localStorage.getItem('audio-prof-v1')||'[]')}catch{}
function renderBank(index=0){
 el('saved').replaceChildren()
 bank.forEach(({name},i)=>el('saved').add(new Option(name,i)))
 if(!bank.length)el('saved').add(new Option('Пока нет профилей',0))
 el('saved').value=index
}
function writeBank(index){try{localStorage.setItem('audio-prof-v1',JSON.stringify(bank))}catch{alert('Профиль доступен только до закрытия страницы.')}renderBank(index)}
renderBank()
click('storePatch',()=>{
 const name=prompt('Имя настройки',preset||'Мой голос')?.trim().slice(0,55);if(!name)return
 let idx=bank.findIndex(x=>x.name===name)
 if(idx!==-1&&!confirm('Заменить настройки «'+name+'»?'))return
 if(idx===-1)idx=bank.length
 bank[idx]={name,values:{...p},quick:[val('low'),val('mid'),val('high'),val('gain'),fx,val('mix')]}
 writeBank(idx)
})
click('recall',()=>{const x=bank[val('saved')];if(x)usePatch(x.values,x.name,x.quick);else alert('Сначала сохрани настройки.')})
click('removePatch',()=>{const idx=val('saved');if(bank[idx]&&confirm('Удалить «'+bank[idx].name+'»?')){bank.splice(idx,1);writeBank(0)}})
const samples=new Float32Array(1024)
function meter(){
 cancelAnimationFrame(meterFrame)
 if(el('pro').hidden||page===1)return
 let peak=0
 if(analysis&&!player.paused){analysis.getFloatTimeDomainData(samples);for(let v of samples)peak=Math.max(peak,Math.abs(v))}
 const level=20*Math.log10(peak)
 el('reading').textContent=level>-85?level.toFixed(1)+' дБ':'— дБ'
 el('peak').style.width=Math.max(0,Math.min(100,(level+60)/.6))+'%'
 el('peak').style.background=level>=-1?'#ff657d':'#9ae6cd'
 el('proPlay').textContent=player.paused?'Слушать':'Пауза'
 if(!player.paused)meterFrame=requestAnimationFrame(meter)
}
player.addEventListener('play',meter);player.addEventListener('pause',meter)
function tailTime(){
 let reverb=p.room?p.decay:[0,0,0,.65,1.8,3.8,.22,0][fx]
 let echo=p.echo?p.delay*.001*Math.ceil(Math.log(.002)/Math.log(Math.max(.001,p.feedback/100))):0
 return Math.min(20,Math.max(reverb?reverb+p.predelay*.001:0,echo,p.double ? .08 : 0))
}
function normalizeBuffer(b){
 let peak=0
 for(let k=0;k<b.numberOfChannels;k++)for(const x of b.getChannelData(k))peak=Math.max(peak,Math.abs(x))
 if(peak<.0001)return
 const factor=.89125/peak
 for(let k=0;k<b.numberOfChannels;k++){let a=b.getChannelData(k);for(let j=0;j<a.length;j++)a[j]*=factor}
}
click('learnLevel',async()=>{
 if(!current)return pick()
 job=true;controls();tip('Измеряю громкость и фон…')
 try{
  const b=await unlock().decodeAudioData(await current.file.arrayBuffer())
  let a=b.getChannelData(0),win=Math.floor(b.sampleRate*.04),levels=[],peak=0
  for(let i=0;i<a.length;i+=win){
   let sum=0;for(let j=i;j<Math.min(i+win,a.length);j++){sum+=a[j]*a[j];peak=Math.max(peak,Math.abs(a[j]))}
   levels.push(10*Math.log10(sum/win+1e-10))
  }
  if(peak<.0001)throw Error('Запись слишком тихая для анализа.')
  levels.sort((a,b)=>a-b)
  let quiet=levels[Math.floor(levels.length*.12)],loud=levels[Math.floor(levels.length*.9)]
  const pre=Math.max(-18,Math.min(18,Math.round(-19-loud)))
  const gate=Math.round(Math.max(-68,Math.min(-33,quiet+pre+5)))
  usePatch({...patches['Чистая речь'],pre,gate,floor:loud-quiet>18?52:0,makeup:1},'Автонастройка речи')
  tip('Пик исходника '+(20*Math.log10(peak)).toFixed(1)+' дБ. Вход '+(pre>0?'+':'')+pre+' дБ. '+(peak>=.999?'Возможна перегрузка микрофона.':'Сравни с оригиналом.'))
 }catch(e){tip('Анализ не удался. '+e.message)}finally{job=false;controls()}
})
el('nr').oninput=()=>el('nrOut').textContent=val('nr')+'%'
click('denoise',async()=>{
 if(noiseWorker){noiseWorker.cancel();return}
 if(!current)return pick()
 const item=current,bar=el('noiseProgress'),msg=el('noiseMsg')
 job=true;controls();player.pause();bar.hidden=false;bar.value=0;msg.textContent='Подготовка записи…'
 try{
  const converter=new OfflineAudioContext(1,1,48000)
  let b=await converter.decodeAudioData(await item.file.arrayBuffer())
  const channels=Array.from({length:Math.min(2,b.numberOfChannels)},(_,i)=>b.getChannelData(i).slice())
  b=null
  msg.textContent='Убираю фон…';el('denoise').disabled=false;el('denoise').textContent='Отменить очистку'
  const cleaned=await new Promise((ok,no)=>{
   const w=noiseWorker=new Worker('./clean.js',{type:'module'})
   w.cancel=()=>no(Error('Очистка отменена.'))
   w.onerror=()=>no(Error('Не запустился модуль RNNoise. Обнови приложение с интернетом.'))
   w.onmessage=({data})=>{if(data.error)no(Error(data.error));else if(data.channels)ok(data.channels);else bar.value=data.progress}
   w.postMessage({channels,amount:val('nr')/100},channels.map(a=>a.buffer))
  })
  noiseWorker.terminate();noiseWorker=null;el('denoise').disabled=true;msg.textContent='Сохраняю чистую копию…'
  const blob=await encode({sampleRate:48000,numberOfChannels:cleaned.length,getChannelData:i=>cleaned[i]},'wav',0)
  const file=new File([blob],item.name.replace(/\.[^.]*$/,'')+' — чистый.wav',{type:'audio/wav'})
  await add([file]);result(file);el('keep').hidden=true
  msg.textContent='Чистая копия выбрана в плеере. Оригинал остался в списке.'
 }catch(e){msg.textContent=e.message}
 finally{noiseWorker?.terminate();noiseWorker=null;job=false;controls();bar.hidden=true;el('denoise').textContent='Создать чистую копию'}
})
function update(){
 el('amt').textContent=val('mix')+'%';el('original').classList.toggle('on',raw)
 ;[...el('presets').children].forEach((b,i)=>b.classList.toggle('on',!raw&&i===fx))
 for(let k of ['low','mid','high','gain'])el(k+'V').textContent=val(k)+' дБ'
 chain?.();refreshPro()
}
el('mix').oninput=()=>{raw=false;update()}
click('original',()=>{raw=!raw;update()})
click('reset',()=>{p={...defaults};preset='';raw=false;fx=0;for(let k of ['low','mid','high','gain'])el(k).value=0;el('mix').value=65;update()})
function unlock(){
 if(!ctx){ctx=new AudioContext();input=ctx.createMediaElementSource(player);analysis=ctx.createAnalyser();analysis.fftSize=1024;analysis.connect(ctx.destination);chain=toneGraph(ctx,input,analysis)}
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
 try{for(let track of added)await disk('put',track);return true}catch{say('Не хватило хранилища. Новые файлы могут исчезнуть после закрытия.')}
}
function select(t,start=false){
 stream.pause()
 player.pause();stopAt=0;peaks=[];current=t
 if(trackURL)URL.revokeObjectURL(trackURL)
 el('name').textContent=t?.name||'Добавь аудиофайл'
 el('info').textContent=t?(t.file.size/1048576).toFixed(2)+' МБ · '+t.name.split('.').pop().toUpperCase():'M4A · MP3 · WAV'
 if(t){trackURL=URL.createObjectURL(t.file);player.src=trackURL;player.load();if(start)play()}
 else{player.removeAttribute('src');player.load();say('Плейлист пуст.')}
 list();draw()
}
const restored=disk('getAll').then(items=>{tracks.push(...items.sort((a,b)=>a.date-b.date));if(!current&&tracks.length)select(tracks[0]);else list()}).catch(()=>say('Плейлист работает до закрытия страницы.'))
// Streams use a separate media element so servers that allow playback but not
// cross-origin reads can still play without a silent Web Audio source.
const stream=el('stream'),address=el('remoteURL'),info=t=>el('linkInfo').textContent=t
let linkJob=null,remoteCopy=null,remoteBlob='',pasting=false
const initialInfo=el('linkInfo').textContent
stream.addEventListener('pause',()=>{el('streamBtn').innerHTML=icon('play')+'Слушать'})
const audioExt=/\.(mp3|m4a|wav|flac|aac|ogg|opus|oga|webm|aiff?|caf|m4b|mp4|weba)$/i
function importing(){return job||busyMic||!!rec||!!linkJob}
function showLink(open=true){
 el('urlBox').hidden=!open;el('byURL').classList.toggle('on',open)
 el('byURL').setAttribute('aria-expanded',open)
 if(!open)stream.pause()
}
function clearRemote(){
 stream.pause()
 if(stream.hasAttribute('src')){stream.removeAttribute('src');stream.load()}
 stream.hidden=el('localCopy').hidden=el('external').hidden=true
 el('external').removeAttribute('href')
 if(remoteBlob)URL.revokeObjectURL(remoteBlob)
 remoteCopy=null;remoteBlob='';el('saveOriginal').removeAttribute('href');info(initialInfo)
}
function setAddress(text){
 if(page===1)pageTo(0)
 showLink();clearRemote();address.value=text.trim()
 info('Ссылка вставлена. Нажми «Слушать» или «Скачать».')
}
function urlValue(){
 let u
 try{u=new URL(address.value.trim())}catch{}
 if(!u||!['https:','http:'].includes(u.protocol)||u.username||u.password){
  info('Вставь полную прямую ссылку на аудиофайл, начинающуюся с https://');return
 }
 el('external').href=u.href
 if(location.protocol==='https:'&&u.protocol==='http:'){
  info('Нужна защищённая ссылка HTTPS. Можно открыть источник отдельно.');el('external').hidden=false;return
 }
 return u
}
click('byURL',()=>{showLink(el('urlBox').hidden);if(!el('urlBox').hidden&&!address.value)address.focus()})
address.oninput=clearRemote
address.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el('streamBtn').click()}}
click('clearURL',()=>{clearRemote();address.value='';address.focus()})
player.addEventListener('play',()=>stream.pause())
stream.onplay=()=>{
 if(busyMic||job||rec){stream.pause();return}
 player.pause();info('Онлайн-прослушивание. Для обработки и работы без сети нажми «Скачать».')
}
stream.onerror=()=>{
 if(!stream.hasAttribute('src'))return
 info('Браузер не смог открыть поток. Проверь адрес и формат. Нужна ссылка на сам звук, а не на страницу сайта.')
 el('external').hidden=false
}
click('streamBtn',()=>{
 const u=urlValue();if(!u)return
 if(stream.src!==u.href){stream.src=u.href;stream.hidden=false}
 if(!stream.paused){stream.pause();return}
 player.pause();info('Подключаюсь к источнику…')
 stream.play().catch(e=>{if(e.name==='NotAllowedError')info('Нажми ▶ на встроенном плеере.');else if(e.name!=='AbortError')stream.onerror()})
})
stream.onplaying=()=>{el('streamBtn').innerHTML=icon('pause')+'Пауза'}
stream.onpause=stream.onended=()=>{el('streamBtn').innerHTML=icon('play')+'Слушать'}
function audioName(original,type){
 let name=(original||'').split(/[\\/]/).pop()
 try{name=decodeURIComponent(name)}catch{}
 name=name.replace(/[\x00-\x1f\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/g,'_').trim().slice(0,160)
 if(!name||name==='.'||name==='..')name='Аудио '+new Date().toLocaleDateString('ru-RU')
 const ext={'audio/mpeg':'mp3','audio/mp3':'mp3','audio/mp4':'m4a','audio/x-m4a':'m4a','audio/aac':'aac','audio/wav':'wav','audio/x-wav':'wav','audio/ogg':'ogg','audio/webm':'webm','audio/flac':'flac','audio/opus':'opus','video/mp4':'mp4'}[type]
 return audioExt.test(name)?name:name+'.'+(ext||'audio')
}
function validateSound(file){
 return new Promise((ok,no)=>{
  const probe=new Audio(),url=URL.createObjectURL(file)
  const finish=valid=>{
   clearTimeout(timer);probe.onloadedmetadata=probe.onerror=null
   probe.removeAttribute('src');probe.load();URL.revokeObjectURL(url)
   valid?ok():no(Error('Не удалось прочитать аудио. Проверь формат и прямую ссылку.'))
  }
  const timer=setTimeout(()=>finish(false),20000)
  probe.preload='metadata';probe.onloadedmetadata=()=>finish(true);probe.onerror=()=>finish(false);probe.src=url;probe.load()
 })
}
async function getSound(u,signal){
 const res=await fetch(u,{signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'})
 if(!res.ok)throw Error('Источник ответил кодом '+res.status+'. Проверь срок действия ссылки и доступ.')
 const mime=(res.headers.get('Content-Type')||'').split(';')[0].toLowerCase().trim()
 if(/^(text\/|image\/|application\/(json|xml|pdf|xhtml|javascript|.*mpegurl))/.test(mime)||mime.includes('mpegurl'))throw Error('Это страница или плейлист. Для скачивания нужна прямая ссылка на файл.')
 const total=Number(res.headers.get('Content-Length')),bar=el('received')
 const reader=res.body?.getReader()
 let blob
 if(reader){
  let bytes=0,last=0,parts=[]
  while(true){
   const {done,value}=await reader.read();if(done)break
   parts.push(value);bytes+=value.length
   if(bytes-last>131072||bytes===total){last=bytes;if(total)bar.value=bytes/total;info('Загружено '+(bytes/1048576).toFixed(1)+' МБ'+(total?' из '+(total/1048576).toFixed(1)+' МБ':''))}
  }
  blob=new Blob(parts)
 }else blob=await res.blob()
 if(!blob.size)throw Error('Источник вернул пустой файл.')
 const header=res.headers.get('Content-Disposition')||''
 const name=header.match(/filename\*=UTF-8''([^;]+)/i)?.[1]||header.match(/filename="?([^";]+)/i)?.[1]||new URL(res.url||u.href).pathname.split('/').pop()
 const type=/^audio\/[a-z\d.+-]+$/.test(mime)?mime:''
 const filename=audioName(name,type||mime)
 const guess={mp3:'audio/mpeg',m4a:'audio/mp4',wav:'audio/wav',ogg:'audio/ogg',flac:'audio/flac',aac:'audio/aac',webm:'audio/webm',mp4:'audio/mp4'}
 const file=new File([blob],filename,{type:type||guess[filename.split('.').pop().toLowerCase()]||'application/octet-stream'})
 info('Проверяю файл…');await validateSound(file)
 return file
}
function importLock(){
 el('transfer').hidden=!linkJob
 for(const x of el('imports').querySelectorAll('button,input'))x.disabled=!!linkJob||busyMic||job
 if(linkJob)el('cancelLink').disabled=false
}
click('cancelLink',()=>linkJob?.abort())
click('fetchBtn',async()=>{
 if(importing())return
 const u=urlValue();if(!u)return
 const ctrl=linkJob=new AbortController()
 stream.pause();el('received').removeAttribute('value');importLock();controls()
 info('Скачиваю аудио…');el('external').hidden=true
 try{
  const file=await getSound(u,ctrl.signal);await restored
  if(ctrl.signal.aborted)return info('Загрузка отменена.')
  player.pause();pageTo(0)
  const stored=await add([file])
  if(remoteBlob)URL.revokeObjectURL(remoteBlob)
  remoteCopy=file;remoteBlob=URL.createObjectURL(file)
  const a=el('saveOriginal');a.href=remoteBlob;a.download=file.name
  el('shareOriginal').hidden=!navigator.canShare?.({files:[file]})
  el('localCopy').hidden=false
  info(file.name+' · '+(file.size/1048576).toFixed(2)+' МБ. '+(stored?'Сохранено в плейлисте офлайн. Нажми ▶ в основном плеере.':'В браузере нет места. Сохрани файл на устройство.'))
 }catch(e){
  if(ctrl.signal.aborted)return info('Загрузка отменена.')
  el('external').hidden=false
  info(e instanceof TypeError?'Нет связи или сайт не разрешает скачивание из плеера. Попробуй «Слушать» или открой источник.':e.message)
 }finally{linkJob=null;controls()}
})
click('shareOriginal',async()=>{try{await navigator.share({files:[remoteCopy]})}catch(e){if(e.name!=='AbortError')info('Используй «Сохранить в Файлы».')}})
function clipText(t){el('clipInfo').textContent=t}
function pasteHelp(){
 showLink();address.focus();address.select()
 clipText('Удерживай поле и выбери «Вставить». Если iPhone не передаёт аудиофайл, нажми «Добавить» и выбери его в «Файлах».')
}
async function pasted(files,text=''){
 if(importing())return
 const valid=files.filter(f=>f.size&&(f.type.startsWith('audio/')||audioExt.test(f.name)))
 clipText('')
 if(valid.length){
  interacted=true;stream.pause();showLink(false);await restored
  if(page===1)pageTo(0)
  const stored=await add(valid.map(f=>new File([f],audioName(f.name,f.type),{type:f.type})))
  clipText(stored?'Добавлено в плейлист · '+valid.length:'Добавлено временно. Не удалось сохранить в браузере.')
 }else if(/^https?:\/\//i.test(text.trim()))setAddress(text)
 else pasteHelp()
}
document.addEventListener('paste',e=>{
 if(document.querySelector("dialog[open]")||importing()||!e.clipboardData)return
 let files=[...e.clipboardData.files]
 if(!files.length&&e.target===address)return
 const text=e.clipboardData.getData('text/plain')||e.clipboardData.getData('text/uri-list')
 if(!files.length&&!/^https?:\/\//i.test(text.trim()))return
 e.preventDefault();pasted(files,text)
})
click('pasteAudio',async()=>{
 if(pasting||importing())return
 pasting=true
 try{
  if(navigator.clipboard?.read){
   const items=await navigator.clipboard.read(),files=[]
   let text=''
   for(const item of items){
    const type=item.types.find(t=>t.startsWith('audio/'))
    if(type){const blob=await item.getType(type);files.push(new File([blob],blob.name||'',{type}))}
    else if(item.types.includes('text/plain'))text=await (await item.getType('text/plain')).text()
   }
   await pasted(files,text)
  }else if(navigator.clipboard?.readText)await pasted([],await navigator.clipboard.readText())
  else pasteHelp()
 }catch{pasteHelp()}finally{pasting=false}
})
document.addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('dragging')})
document.addEventListener('dragleave',()=>document.body.classList.remove('dragging'))
document.addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('dragging');if(!importing())pasted([...e.dataTransfer.files],e.dataTransfer.getData('text/plain'))})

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
 for(let x=3;x<w;x+=4){let u=x/w,p=page===2&&peaks.length?peaks[Math.floor(u*peaks.length)]*1.6:!player.paused?spectrum[Math.floor(2+u*u*380)]/255:current ? .015 :(.22+.78*Math.sin(u*19+.6)**2)*(.23+.77*Math.abs(Math.sin(x*345.15)*Math.cos(x*7.9)));let r=Math.max(1.3,Math.min(1,p)*h*.43);g.fillRect(x,h/2-r,2.6,r*2)}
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
click('keep',async()=>{await add([output]);raw=true;update();pageTo(0);say('Копия добавлена в плейлист.')})
let meterTimer
click('rec',async()=>{
 if(rec){el('rec').disabled=true;if(rec.state==='recording')rec.stop();return}
 let stream
 try{
  player.pause();el('stream').pause();busyMic=true;controls();el('timer').textContent='00:00'
  const context=unlock()
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Нужен современный браузер с доступом к микрофону по HTTPS.')
  const speak=el('micMode').value==='voice';stream=await navigator.mediaDevices.getUserMedia({audio:{autoGainControl:speak,echoCancellation:speak,noiseSuppression:speak}})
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
async function exportAudio(trim,master=false){
 if(!current)return pick()
 const item=current,fmt=master?(el('masterFormat').value==='wav'?'wav':'mp3'):trim?el('format').value:'mp3',rate=master?val("masterFormat"):trim?192:val('rate'),process=!raw&&(master||trim||el('bake').checked)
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
   const extra=master&&el('tail').checked?tailTime():0
   const latency=process?Math.floor(sr*.006)*(p.ratio>1?2:1):0
   const stereo=process&&(p.pan||p.room||[3,4,5,6].includes(fx))
   const o=new OfflineAudioContext(stereo?2:Math.min(b.numberOfChannels,2),Math.ceil((len+extra)*sr)+latency,sr)
   const source=o.createBufferSource(),edge=o.createGain();source.buffer=b
   if(process)toneGraph(o,source,edge);else source.connect(edge)
   if(trim&&el('fade').checked){const r=Math.min(.1,len/2);edge.gain.setValueAtTime(0,latency/sr);edge.gain.linearRampToValueAtTime(1,r+latency/sr);edge.gain.setValueAtTime(1,len-r+latency/sr);edge.gain.linearRampToValueAtTime(0,len+latency/sr)}
   edge.connect(o.destination);source.start(0,start,len);b=await o.startRendering()
   if(latency){
    const rendered=b
    b={sampleRate:sr,numberOfChannels:rendered.numberOfChannels,getChannelData:i=>rendered.getChannelData(i).subarray(latency)}
   }
  }
  if(master&&el('normalize').checked)normalizeBuffer(b)
  el('job').textContent='Сохраняю '+fmt.toUpperCase();const blob=await encode(b,fmt,rate)
  const name=item.name.replace(/\.[^.]*$/,'')+(master?' — мастер':trim?' — фрагмент':' — '+rate)+'.'+fmt
  result(new File([blob],name,{type:blob.type}))
 }catch(e){el('progress').hidden=true;el('job').textContent='Не удалось сохранить';el('message').textContent='Проверь формат и свободную память. '+e.message}
 finally{job=false;controls()}
}
click('convert',()=>exportAudio(false));click('saveTrim',()=>exportAudio(true))
// A waiting build can take over only when the editor is idle or the user requests it.
const VERSION='4.4.0',updateText=message=>el('updateStatus').textContent=message
const sw=navigator.serviceWorker,auto=el('autoUpdate')
let reg,checking=false,interacted=false,requested=false,readyVersion='',switching=false,lastAttempt=0
const readPref=k=>{try{return localStorage.getItem('mz:'+k)}catch{return null}}
const writePref=(k,v)=>{try{localStorage.setItem('mz:'+k,v)}catch{}}
auto.checked=readPref('auto')!=='off'
function checkDate(){
 const date=Number(readPref('lastUpdate'))
 el('lastCheck').textContent=date?'Последняя проверка · '+new Date(date).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'}):''
}
checkDate()
function panel(){
 const opening=el('settingsBox').hidden
 el('settingsBox').hidden=!opening
 el('settingsBtn').classList.toggle('on',opening)
 el('settingsBtn').setAttribute('aria-expanded',opening)
}
click('settingsBtn',panel)
function blocked(){return !!document.querySelector("dialog[open]")||!!linkJob||pasting||!stream.paused||busyMic||rec||job||!player.paused||!!noiseWorker}
function safe(){return !blocked()&&!output&&!interacted&&document.visibilityState==='visible'}
function banner(version){
 readyVersion=version
 el('updateInfo').textContent='Версия '+version+' загружена. Сохрани текущую работу перед обновлением.'
 el('updatePanel').hidden=false
 updateText('Новая версия готова к установке.')
}
function versionOf(worker){
 if(!worker)return Promise.resolve('')
 return new Promise(resolve=>{
  const channel=new MessageChannel()
  const finish=v=>{clearTimeout(timer);channel.port1.close();resolve(v)}
  const timer=setTimeout(()=>finish(''),1800)
  channel.port1.onmessage=e=>finish(e.data?.version||'')
  try{worker.postMessage({type:'VERSION'},[channel.port2])}catch{finish('')}
 })
}
function switchToNew(manual=false){
 if(blocked())return updateText('Останови воспроизведение и дождись завершения обработки.')
 if(manual&&(interacted||output)&&!confirm('Перезапустить приложение? Несохранённые изменения и результаты исчезнут. Плейлист и сохранённые профили останутся.'))return
 if(!manual&&(!safe()||!auto.checked))return
 if(reg?.waiting&&reg.waiting.state==='installed'){
  requested=manual
  reg.waiting.postMessage({type:'ACTIVATE'})
 }else if(!switching){
  switching=true
  location.reload()
 }
}
click('restart',()=>switchToNew(true))
async function discovered(worker){
 const v=await versionOf(worker)
 if(!v||v===VERSION)return
 banner(v)
 if(auto.checked&&safe()&&readPref('reload')!==v){
  writePref('reload',v)
  switchToNew()
 }
}
function observe(worker){
 if(!worker)return
 function state(){
  if(worker.state==='installing')updateText('Загружаю обновление…')
  if(worker.state==='installed'&&sw.controller)setTimeout(()=>discovered(reg.waiting||worker),50)
  if(worker.state==='redundant'&&!readyVersion)updateText('Не удалось загрузить обновление. Прежняя версия сохранена.')
 }
 worker.addEventListener('statechange',state);state()
}
async function check(manual=false){
 if(checking)return
 if(!navigator.onLine){updateText('Нет интернета. Установленная версия доступна офлайн.');return}
 if(!reg)return updateText('Подожди завершения установки. Открой приложение в Safari по HTTPS.')
 if(!manual&&(!auto.checked||Date.now()-lastAttempt<60000))return
 if(reg.waiting){await discovered(reg.waiting);return}
 if(reg.installing){updateText('Загружаю файлы…');return}
 checking=true;lastAttempt=Date.now();updateText('Проверяю обновления…')
 try{
  await reg.update()
  writePref('lastUpdate',Date.now());checkDate()
  if(reg.waiting)await discovered(reg.waiting)
  else if(reg.installing)updateText('Сохраняю новую версию для работы офлайн…')
  else if(readyVersion)banner(readyVersion)
  else updateText('Установлена последняя версия · '+VERSION)
 }catch{updateText('Сервер недоступен. Повтори проверку позже.')}
 finally{checking=false}
}
click('checkUpdate',()=>check(true))
auto.onchange=()=>{writePref('auto',auto.checked?'on':'off');if(auto.checked){lastAttempt=0;check()}else updateText('Автопроверка отключена. Браузер может обновить кеш при следующем запуске.')}
for(const event of ['pointerdown','keydown','input'])document.addEventListener(event,e=>{if(!e.target.closest?.('#settingsBox,#settingsBtn,#updatePanel'))interacted=true},true)
if(sw){
 sw.addEventListener('controllerchange',async()=>{
  const v=await versionOf(sw.controller)
  if(!v||v===VERSION||switching)return
  if(!blocked()&&(requested||auto.checked&&safe())){
   switching=true;location.reload()
  }else banner(v)
 })
 sw.register('./sw.js',{updateViaCache:'none'}).then(async r=>{
  reg=r
  r.addEventListener('updatefound',()=>observe(r.installing))
  if(r.installing)observe(r.installing)
  if(r.waiting)await discovered(r.waiting)
  await sw.ready
  el('offline').textContent='● Готово офлайн · '+VERSION
  el('offline').style.color='#98ebc7'
  const v=await versionOf(sw.controller)
  if(v===VERSION)writePref('reload','')
  if(v&&v!==VERSION)await discovered(sw.controller)
  else if(auto.checked)check()
  else updateText('Автопроверка отключена.')
 }).catch(()=>{el('offline').textContent='Офлайн-копия недоступна.';updateText('Не удалось подключиться к обновлениям. Проверь интернет и открой сайт в Safari.')})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()})
 window.addEventListener('online',()=>{lastAttempt=0;check()})
 window.addEventListener('offline',()=>updateText('Нет интернета. Повтори проверку при подключении.'))
 setInterval(()=>{if(!document.hidden)check()},3600000)
}else{el('offline').textContent='Для установки открой ссылку в Safari.';updateText('Обновления доступны по HTTPS.')}
