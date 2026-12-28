(() => {
'use strict';
const $=q=>document.querySelector(q),all=q=>Array.from(document.querySelectorAll(q));
const stage=$('#story'),screen=$('.screen'),scenes=all('.scene'),seek=$('#seek'),timeline=$('.track'),clock=$('#clock'),transport=$('.transport-btn'),menu=$('#chapters'),chapters=$('.chapterbtn');
const sound=$('#sound'),audio=$('#score'),nav=$('nav'),hamburger=$('.menubtn');
const media=matchMedia('(prefers-reduced-motion:reduce)');
let t=0,running=false,startedAt=0,chapter=-1,previous=0,active=true,enabled=false,extent,dirty=true,anim=0;
const duration=72,startTimes=scenes.map(el=>+el.dataset.time),cuts=[0,4.36,13.5,22.2,31.6,41.65,52.8,62.85];
const fmt=s=>'0'+Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
function expand(toggle,box,isOpen){
 toggle.setAttribute('aria-expanded',String(isOpen));
 if(box===nav)nav.classList.toggle('show',isOpen);
 else box.hidden=!isOpen;
}
function dismiss(){expand(hamburger,nav,false);expand(chapters,menu,false)}
hamburger.onclick=()=>expand(hamburger,nav,!nav.classList.contains('show'));
chapters.onclick=()=>expand(chapters,menu,menu.hidden);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.chapters,nav,.menubtn'))dismiss()});
function updateControl(){
 const initial=t<.015&&!running,ended=t>=71.99;
 const action=running?'Pause':ended?'Replay':'Play';
 transport.querySelector('.mouse').toggleAttribute('hidden',!initial);
 transport.querySelector('.state-icon').toggleAttribute('hidden',initial);
 transport.querySelector('.state-icon use').setAttribute('href',running?'#pause':ended?'#back':'#play');
 transport.querySelector('span').textContent=initial?'Scroll to explore':action+' story';
 transport.setAttribute('aria-label',initial?'Next chapter':action+' story');
 const start=$('.start');
 start.innerHTML='<svg class="icon"><use href="'+(running?'#pause':'#play')+'"/></svg>'+action+' story';
}
function show(time){
 const prev=t;
 t=Math.max(0,Math.min(duration,time));
 if(Math.abs(t-72)<.008)t=72;
 let index=cuts.length-1;
 while(index>0&&t<cuts[index])index--;
 if(index!==chapter){
   for(const [i,s] of scenes.entries()){
     s.classList.toggle('current',i===index);
     if(i===index)menu.children[i].setAttribute('aria-current','step');
     else menu.children[i].removeAttribute('aria-current');
   }
   chapter=index;
 }
 const scene=scenes[index];
 const edge=Math.min(index===0?9:t-cuts[index],index===7?9:cuts[index+1]-t);
 const u=media.matches?1:Math.min(1,edge/.76);
 scene.style.opacity=.52+.48*u;
 scene.style.transform='translateY('+((1-u)**2*(t-cuts[index]<1?16:-16))+'px)';
 seek.value=t;
 seek.setAttribute('aria-valuetext',fmt(Math.round(t*100)/100)+' / '+scene.dataset.name);
 clock.value=fmt(Math.round(t*100)/100);
 timeline.style.setProperty('--seek',t*100/72+'%');
 for(let tick of $('.ticks').children)tick.classList.toggle('past',+tick.dataset.time<=t);
 if((prev<.015)!==(t<.015)||(prev>=71.99)!==(t>=71.99))updateControl();
 dirty=true;
}
function seekTo(s){
 const dest=Math.min(duration,Math.max(0,s));
 window.scrollTo({top:extent*dest/duration,behavior:'instant'});
 show(dest);
 if(enabled&&audio.readyState>0)audio.currentTime=Math.min(71.95,t);
}
function stop(){
 audio.pause();
 if(!running)return;
 running=false;updateControl();
}
function jump(i,focus=false){
 stop();dismiss();
 const node=scenes[Math.min(7,Math.max(0,i))];
 seekTo(+node.dataset.time);
 if(focus){node.tabIndex=-1;node.focus({preventScroll:true})}
}
for(const [i,el] of scenes.entries()){
 const btn=document.createElement('button');
 btn.innerHTML='<span>'+el.dataset.name+'</span><small>'+fmt(startTimes[i])+'</small>';
 btn.onclick=()=>{jump(i);chapters.focus({preventScroll:true})};
 menu.append(btn);
 if(i){
  const tick=document.createElement('i');tick.style.left=startTimes[i]*100/72+'%';tick.dataset.time=startTimes[i];$('.ticks').append(tick);
 }
}
async function playSound(){
 if(!enabled)return;
 try{audio.volume=.52;audio.currentTime=Math.min(t,71.95);await audio.play()}
 catch(err){
   if(err.name==='AbortError')return;
   enabled=false;updateSound();$('.announcement').textContent='Sound unavailable';
 }
}
function updateSound(){
 sound.setAttribute('aria-pressed',enabled);sound.setAttribute('aria-label',enabled?'Sound on':'Sound off');
 $('.sound-label').textContent=enabled?'Sound on':'Sound off';
}
sound.onclick=()=>{
 enabled=!enabled;updateSound();$('.announcement').textContent='';
 if(enabled&&t<71.99)playSound();else audio.pause();
};
function toggle(){
 if(running){stop();return}
 if(t>=71.99)seekTo(0);
 running=true;startedAt=performance.now()-1000*t;
 if(enabled)playSound();updateControl();
}
$('.start').onclick=()=>{toggle();transport.focus({preventScroll:true})};
transport.onclick=()=>t<.015&&!running?jump(1):toggle();
seek.addEventListener('pointerdown',stop);
seek.oninput=()=>{stop();seekTo(Number(seek.value))};
for(let a of all('a[href^="#"]'))a.onclick=e=>{
 stop();dismiss();
 if(a.hash==='#story'){e.preventDefault();jump(0);history.replaceState(null,'',location.pathname+location.search)}
};
function onScroll(){
 const section=scrollY+innerHeight*.35>=$('#attribution').offsetTop?'attribution':scrollY+innerHeight*.35>=$('#specimen').offsetTop?'specimen':'story';
 const prev=active;active=scrollY<=extent+innerHeight*.92;
 document.body.classList.toggle('below',scrollY>extent+4);
 for(let a of nav.children)if(a.hash==='#'+section)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
 if(!running)show(extent>0?scrollY/extent*72:0);
 if(!running&&t===72)audio.pause();
 if(!active&&prev)dismiss();
 if(active&&!prev)dirty=true;
}
function size(){
 extent=stage.offsetHeight-screen.offsetHeight;
 window.film?.resize?.();onScroll();dirty=true;
}
window.addEventListener('resize',size);
window.addEventListener('scroll',onScroll,{passive:true});
window.addEventListener('wheel',stop,{passive:true});
window.addEventListener('touchstart',e=>{if(!e.target.closest('button,a'))stop()},{passive:true});
window.addEventListener('pointerdown',e=>{if(e.clientX>=document.documentElement.clientWidth)stop()});
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if(!menu.hidden)chapters.focus();if(nav.classList.contains('show'))hamburger.focus();dismiss();stop();return}
 if(e.target.closest('input,textarea,select,[contenteditable]')||e.altKey||e.metaKey||e.ctrlKey)return;
 if(['PageDown','PageUp','Home','End','ArrowDown','ArrowUp'].includes(e.key))stop();
 if(scrollY>extent+4)return;
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
   e.preventDefault();jump(chapter+(e.key==='ArrowRight'?1:-1));
 }else if(e.code==='Space'&&!e.target.closest('button,a,summary')){
   e.preventDefault();toggle();
 }
});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)stop();
});
media.addEventListener('change',()=>{dirty=true});
function frame(now){
 if(running){
  const time=Math.min(duration,(now-startedAt)/1000);
  show(time);
  window.scrollTo(0,Math.round(t/72*extent));
  if(t===72)stop();
 }
 if(active&&(dirty||(!media.matches&&now-previous>=32))){
  anim=media.matches?0:now/1000;
  if(window.film)window.film.paint(t,anim,media.matches);
  else $('#hero-g').hidden=chapter!==0&&chapter!==7;
  previous=now;dirty=false;
 }
 requestAnimationFrame(frame);
}
size();updateControl();
document.fonts.ready.then(()=>{dirty=true});
requestAnimationFrame(frame);

// Live specimen
const sample=$('#sample'),weight=$('#weight'),it=$('#italic'),sizes=$('#sizes');
function sampleStyle(){
 sample.style.fontWeight=weight.value;sample.style.fontSize=sizes.value+'px';
 sample.style.fontStyle=it.getAttribute('aria-pressed')==='true'?'italic':'normal';
 $('.size output').value=sizes.value+'px';
}
it.onclick=()=>{it.setAttribute('aria-pressed',it.getAttribute('aria-pressed')!=='true');sampleStyle()};
weight.onchange=sizes.oninput=sampleStyle;
function reset(){
 sample.value=sample.defaultValue;sample.style.height='';sizes.value=Math.min(42,Math.floor(innerWidth/19));
 weight.value='400';it.setAttribute('aria-pressed','false');sampleStyle();
}
$('#restore').onclick=reset;reset();

// Check the embedded record, never a fabricated success state or a claim about the whole file.
const result=$('#result'),change=$('#change'),S=window.SIGMA;
const bytes=Uint8Array.from(S.record.match(/../g),v=>parseInt(v,16));
const rawKey=bytes.slice(68,100),sig=bytes.slice(0,64),domain=new TextEncoder().encode(S.domain);
let altered=false,run=0;
$('#key').textContent=S.record.slice(136,200);
async function verify(){
 const index=++run,b=bytes.slice();
 if(altered)b[132]^=1;
 const digest=S.record.slice(264);
 $('#digest').innerHTML=altered?'<mark>'+b[132].toString(16).padStart(2,'0')+'</mark>'+digest.slice(2):digest;
 change.textContent=altered?'Restore byte':'Change one byte';
 try{
   const key=await crypto.subtle.importKey('raw',rawKey,'Ed25519',false,['verify']);
   const ok=await crypto.subtle.verify('Ed25519',key,sig,new Uint8Array([...domain,...b.slice(64)]));
   if(index!==run)return;
   result.value=ok?'Signature valid':'Signature invalid';
   result.classList.toggle('invalid',!ok);
 }catch{
   result.value='Ed25519 unavailable in this browser';
   change.disabled=true;
 }
}
change.onclick=()=>{altered=!altered;verify()};
verify();
})();
