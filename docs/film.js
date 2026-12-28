/* The film is sampled in seconds. Every frame can be reconstructed in either direction. */
(() => {
'use strict';
const canvas=document.querySelector('#film'), c=canvas.getContext('2d',{alpha:false});
const S=window.SIGMA, outline=new Path2D(S.path), lime='#b9ff42', paper='#f1f4ef', black='#050606';
const clamp=v=>Math.max(0,Math.min(1,v)), mix=(a,b,u)=>a+(b-a)*u, smooth=u=>u*u*(3-2*u);
const phase=(a,b,t)=>smooth(clamp((t-a)/(b-a)));
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const svg=document.createElementNS('http://www.w3.org/2000/svg','path');
svg.setAttribute('d',S.path);
const length=svg.getTotalLength(), edge=[];
for(let i=0;i<length;i+=1.8){
 const p=svg.getPointAtLength(i);
 edge.push([p.x-295,158.5-p.y]);
}
function layer(w,h){
 const el=document.createElement('canvas');
 el.width=w;el.height=h;return el.getContext('2d');
}
function point(x,y,z=0){
 const d=1/(1+.00042*z-.00019*x+.00007*y);
 return [(x*.954+y*.117-z*.445+26)*d,(y*.982-x*.145+z*.24-12)*d];
}
// Project densely sampled contour walls and a face of individually set microtype.
// Cache the engraving at high resolution. Dust and scan light move in real time.
function engraving(){
 const a=layer(2160,2400), r=random(40812);
 a.scale(2.4,2.4);a.translate(450,500);
 const dot=(x,y,w,h,color,alpha)=>{a.globalAlpha=alpha;a.fillStyle=color;a.fillRect(x,y,w,h)};
 const letters='00011001ag{};[]|XY@*+%#?0123456789';
 const type=()=>letters[Math.floor(r()*letters.length)];
 const draw=(x,y,z,w,col,v,letter=false)=>{
   const [u,b]=point(x,y,z);
   if(letter){
    a.globalAlpha=v;a.font=Math.round(w)+'px Sigma';a.fillStyle=col;
    a.fillText(type(),u-w*.29,b+w*.33);
   }else dot(u,b,w,w,col,v);
 };
 for(let z=133;z>0;z-=2.6){
   for(let i=0;i<edge.length;i++){
     let [x,y]=edge[i], [nx,ny]=edge[(i+1)%edge.length];
     const side=Math.abs((ny-y)*.62+(nx-x)*.3);
     let v=clamp(.12+side*.33+r()*.24)*(.55+.45*(z%12<3));
     if(i%4===0&&z%10<2.6)draw(x,y,z,6,'#c9d2d1',v,true);
     if(r()<.08)continue;
     draw(x,y,z,1+r()*.88,r()<.008?lime:'#c9d1d0',v);
   }
 }
 const rim=(z,fill,stroke)=>{
   a.beginPath();
   let x0=-999,y0=-999;
   for(const [x,y] of edge){
     const [u,b]=point(x,y,z);
     if(Math.hypot(x-x0,y-y0)>10){if(x0!==-999)a.closePath();a.moveTo(u,b)}
     else a.lineTo(u,b);
     x0=x;y0=y;
   }
   a.closePath();a.globalAlpha=1;
   if(fill){a.fillStyle=fill;a.fill('evenodd')}
   a.strokeStyle=stroke;a.lineWidth=1;a.stroke();
 };
 rim(0,'#151819','#e8f1ef');
 const mask=layer(600,800);
 mask.translate(0,550);mask.scale(1,-1);mask.fill(outline);
 const px=mask.getImageData(0,0,600,800).data;
 const on=(x,y)=>px[(Math.round(y+391.5)*600+Math.round(x+295))*4+3]>128;
 for(let y=-374;y<375;y+=2.3){
   const shift=r()*2, dropout=r()<.04;
   for(let x=-226+shift;x<226;x+=2.26){
     if(!on(x,y)||r()<.03)continue;
     const light=.85+.12*Math.sin(x*.02+y*.032)+.18*Math.cos(.042*y-.011*x);
     let v=clamp((.23+r()*.91)*light)*(dropout?.47:1);
     let tone=r()<.015?lime:'#f3f7f5';
     const sz=1.12+1.16*r();
     draw(x+r(),y+r(),0,sz,tone,v);
   }
 }
 for(let y=-372;y<376;y+=10.3){
   const offset=r()*6;
   for(let x=-222+offset;x<228;x+=6.6){
    if(!on(x,y)||r()<.12)continue;
    const [u,b]=point(x,y);
    dot(u-3,b-4.6,6,9,black,r()*.48);
    draw(x,y,0,8+r()*4,r()<.043?lime:'#fff',.44+.56*r(),true);
   }
 }
 for(let i=0;i<13500;i++){
    const [x,y]=edge[Math.floor(r()*edge.length)],k=r()**3*10;
    draw(x+(r()-.5)*k,y+(r()-.5)*k,r()*3,.5+r()*1.9,'#fff',.35+r()*.65);
 }
 for(let i=0;i<2350;i++){
   let [x,y]=edge[Math.floor(r()*edge.length)],z=r()*135;
   if(x<0&&r()<.46)continue;
   const scatter=150*r()**3;
   const [u,b]=point(x,y,z);
   let xx=u+(r()-.34)*scatter,yy=b+(r()-.5)*scatter*.87;
   let color=r()<.18?lime:paper;
   if(r()<.84)dot(xx,yy,r()*2+.6,r()*2+.5,color,r()*.78);
   else {a.fillStyle=color;a.globalAlpha=r()*.76;a.font=Math.floor(5+r()*7)+'px Sigma';a.fillText(type(),xx,yy)}
 }
 return a.canvas;
}
let W,H,D,X,Y,scale,portrait,art,mouseX=0,mouseY=0,mx=0,my=0,still=false;
const dust=[], rng=random(8324);
for(let i=0;i<1350;i++){
 let [x,y]=edge[Math.floor(rng()*edge.length)];
 let [u,v]=point(x,y,rng()*135),k=40+(rng()**1.5)*490;
 dust.push([u+k*(rng()*1.8-.68),v+k*(rng()-.5)*1.7,rng(),rng(),rng(),rng()]);
}
function resize(){
 W=canvas.clientWidth;H=canvas.clientHeight;D=Math.min(2,window.devicePixelRatio||1);
 canvas.width=W*D;canvas.height=H*D;
 portrait=matchMedia('(max-width:740px) and (orientation:portrait),(max-aspect-ratio:4/5)').matches;
 X=W*(portrait?.5:.736);Y=H*(portrait?(H<710?.291:.31):.51);
 scale=portrait?Math.min(W/820,H/(H<710?2240:2060)):Math.min(W/1410,H/1190);
}
function line(x,y,u,v,col,w=1){
 c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function cross(x,y,size,color){
 line(x-size,y,x+size,y,color);line(x,y-size,x,y+size,color);
}
function text(s,x,y,size,col,align='left',weight=400){
 c.font=weight+' '+size+'px Sigma';c.fillStyle=col;c.textAlign=align;c.fillText(s,x,y);
}
function sparks(sec,density=1){
 c.save();
 for(let i=0;i<dust.length*density;i++){
   const [x,y,f,h,r,b]=dust[i], k=sec*(.16+r*.34)+h*26;
   const u=X+(x+Math.sin(k)*18+mx*(r-.5)*60)*scale,v=Y+(y+Math.cos(k*.8)*12+my*(r-.5)*60)*scale;
   let alpha=clamp((u/W-.458)*8)*clamp((v/H-.074)*9)*clamp((.928-v/H)*9);
   if(portrait)alpha=clamp((v/H-.055)*18)*clamp((.55-v/H)*13);
   if(alpha<=0)continue;
   c.globalAlpha=alpha*(.34+.28*Math.sin(k*2))*(.3+b*.7);
   c.fillStyle=h<.27?lime:paper;
   const w=Math.max(.6,scale*(.7+2.4*r));
   if(f<.12)text('01001A34abc987f{}'[Math.floor(r*16)],u,v,Math.max(7,w*4.3),c.fillStyle);
   else if(f<.16)cross(u,v,w*1.9,c.fillStyle);
   else c.fillRect(u,v,f>.98?w*8:w,w);
 }
 c.restore();
}
function sculpture(sec,end=false){
 if(!art)art=engraving();
 let k=scale*(1+.009*Math.sin(sec*.7));
 c.save();
 c.translate(X+mx*scale*11,Y+Math.sin(sec*.81)*4+my*scale*8);
 c.rotate(Math.sin(sec*.42)*.018+mx*.023);c.transform(1,my*.018,mx*.024,1,0,0);
 c.scale(k,k);
 c.drawImage(art,-450,-500,900,1000);
 // A thin, moving read line. The scan exposes a strip of the original contour.
 const y=65+Math.sin(sec*.48)*254;
 c.save();
 c.beginPath();c.rect(-430,y-4,860,8);c.clip();
 c.globalCompositeOperation='source-atop';
 c.drawImage(art,-441,-500,900,1000);
 c.restore();
 const beam=c.createLinearGradient(-413,0,465,0);
 for(let [u,col] of [[0,'#b9ff4200'],[.31,'#b9ff42c0'],[.67,'#dcffab'],[1,'#b9ff4200']])beam.addColorStop(u,col);
 c.shadowColor=lime;c.shadowBlur=9;
 line(-413,y,465,y,beam,1.4/k);
 c.shadowBlur=0;
 for(let i=0;i<46;i++){
   const [,,f,h,r,b]=dust[i];
   c.globalAlpha=.38+r*.62;
   c.fillStyle=i%3?lime:paper;
   c.fillRect(-318+f*650+Math.sin(sec+h*16)*28,y+(h-.45)*38*b,1+r*r*44,1+r*2);
 }
 c.restore();
 const dx=Math.min(385*scale,W*(portrait?.425:.22)),dy=394*scale;
 const color='#767e79',ink='#9da59f';
 for(let a of [-1,1])for(let b of [-1,1])cross(X+a*dx,Y+b*dy,5,color);
 const fontSize=Math.max(12,Math.min(15,scale*16));
 text('U+0067',X-dx+15,Y-dy+4,fontSize,ink);
 text(end?'SM02':S.bits,X+dx-16,Y+dy+4,fontSize,lime,'right');
}
function press(t){
 const alphabet='abcdefghi01234567ABCDEFGHijklmnop89!?@#&%';
 const size=Math.min(portrait?W/7.9:W/16.5,portrait?H*.061:H*.123);
 const collapse=phase(11,14.9,t), first=phase(3,6,t);
 c.save();c.translate(X,Y);c.scale(size,size);
 c.transform(.91,-.16*(1-collapse),.28*(1-collapse),.88,0,0);
 for(let row=-2;row<=2;row++)for(let col=-3;col<=3;col++){
   const hero=col===0&&row===0;
   let dx=col*.832,dy=row*1.15;
   let depth=(hero?.18+phase(5.4,9,t)*.61:.12)+.05*Math.cos(t+col*1.8+row);
   c.save();c.translate(dx,dy+((row+col)%2?1:-1)*(1-first)*4);
   if(hero)c.translate(.05,-.24*phase(6,10,t));
   let strength=hero?1:Math.max(.1,1-(dx*dx+dy*dy)/10);
   c.globalAlpha*=strength*clamp(1-collapse*(1.5+.45*row));
   if(hero)c.globalAlpha=1;
   const ch=hero?'g':alphabet[(row+2)*7+col+3];
   for(let i=depth;i>0;i-=.014){
     c.fillStyle=i>.04?'#222724':'#505851';
     c.fillRect(-.39+i*.15,-.54+i*.88,.78,1.08);
   }
   c.fillStyle=hero?lime:'#171a18';c.fillRect(-.39,-.54,.78,1.08);
   c.strokeStyle=hero?lime:'#747c77';c.lineWidth=.009;c.strokeRect(-.39,-.54,.78,1.08);
   text(ch,0,.215,.9,hero?black:'#c2c6c0','center',500);
   c.restore();
 }
 c.restore();
}
function glyphPoint(x,y,s,pt){
 return [x+(pt[0]-295)*s,y+(158.5-pt[1])*s];
}
function path(x,y,s,col,stroke=0){
 c.save();c.translate(x-295*s,y+158.5*s);c.scale(s,-s);
 if(stroke){c.lineWidth=stroke/s;c.strokeStyle=col;c.stroke(outline)}
 else{c.fillStyle=col;c.fill(outline)}
 c.restore();
}
// The tracked g is the literal string argument on the editor's fourth line.
const codeRows=[
 [['import ',1],['{ Font } '],['from ',1],['"type"',2]],
 [],
 [['const ',1],['font = '],['await ',1],['load(src)']],
 [['const ',1],['key = '],['"g"',2],[';']],
 [['const ',1],['glyph = font.get(key)']],
 [],
 [['if ',1],['(glyph) {']],
 [['  draw(glyph.path)']],
 [['}']]
];
function editor(t){
 const z=phase(27.5,33,t),fade=1-phase(29.5,32.6,t),spot=phase(22,27,t);
 const fs=Math.min(portrait?W/18.8:W/39,portrait?H/42:H/25);
 const step=fs*.6,lineH=fs*1.68;
 const factor=scale*.826/(fs/1000),zoom=Math.exp(Math.log(factor)*z);
 const cx=X+mix(-step,0,spot),cy=Y-lineH*(1-spot);
 const x=cx-13.5*step,y=cy+fs*.1585;
 if(fade>0){
  c.save();c.globalAlpha*=fade;
  c.beginPath();
  if(portrait)c.rect(0,H*.077,W,H*(H<710?.4:.45));
  else c.rect(W*.5,H*.105,W*.5,H*.79);
  c.clip();
  c.translate(cx,cy);c.scale(zoom,zoom);c.translate(-cx,-cy);
  const colors=[paper,lime,'#bbd8cc'];
  for(let i=0;i<codeRows.length;i++){
   const y0=y+(i-3)*lineH;
   c.save();c.globalAlpha*=phase(12.6+i*.25,14.55+i*.25,t)*(1-.72*spot);
   text('0'+(i+1),x-step*1.7,y0,fs*.62,'#737b79','right');
   if(i===3){c.fillStyle='#c6ffc111';c.fillRect(x-step*.55,y0-fs*.98,27*step,lineH)}
   let pos=x;
   for(const [token,ink=0] of codeRows[i]){
    text(i===3?token.replace('g',' '):token,pos,y0,fs,colors[ink]);
    pos+=step*token.length;
   }
   c.restore();
  }
  if(spot>0){
   c.strokeStyle=lime;c.lineWidth=1.3/zoom;c.strokeRect(cx-step*.6,y-fs*.83,step*1.2,fs*1.16);
   if(z<.1)text('U+0067',cx,y-fs*1.22,Math.max(10,fs*.53),lime,'center');
  }
  c.restore();
 }
 path(cx,cy,zoom*fs/1000,spot>.02?lime:'#bbd8cc');
}
function construction(t){
 const punch=phase(38.9,43,t);
 const wire=phase(31.9,34,t),s=scale*.826*Math.exp(punch*2.54);
 const origin=S.contours[0][0],x=X-(origin[0]-295)*s*(1-Math.exp(-punch*2.54)), y=Y-(158.5-origin[1])*s*(1-Math.exp(-punch*2.54))-punch*215*scale;
 const base=c.globalAlpha;
 c.save();
 c.beginPath();c.rect(portrait?0:W*.5,portrait?H*.06:H*.1,portrait?W:W*.5,H*(portrait?.46:.8));c.clip();
 c.globalAlpha=base*(1-.91*wire);path(x,y,s,lime);
 c.globalAlpha=base*wire;
 if(wire>0){
  const grid=100*s;
  c.save();c.globalAlpha*=.38;
  for(let a=-7;a<=7;a++){
   const xx=x+a*grid,yy=y+a*grid;
   line(xx,Y-392*scale,xx,Y+392*scale,'#38403b');
   line(X-370*scale,yy,X+370*scale,yy,'#38403b');
  }
  c.restore();
  path(x,y,s,'#eff7f2',1.6);
  S.contours.forEach((points,j)=>{
    const positions=points.map(pt=>glyphPoint(x,y,s,pt));
    for(let i=0;i<points.length;i++){
     const [u,v]=positions[i];
     if(!points[i][2]){
      line(...positions[(i+points.length-1)%points.length],u,v,'#777f7b',.8);
      line(...positions[(i+1)%points.length],u,v,'#777f7b',.8);
      c.fillStyle='#9fa7a4';c.beginPath();c.arc(u,v,2,0,2*Math.PI);c.fill();
     }else{
      c.fillStyle=black;c.fillRect(u-3,v-3,6,6);c.strokeStyle=paper;c.lineWidth=1;c.strokeRect(u-3,v-3,6,6);
     }
    }
    const [u,v]=positions[0],label=j?S.bits.slice(4):S.bits.slice(0,4);
    c.fillStyle=lime;c.beginPath();c.arc(u,v,5,0,2*Math.PI);c.fill();
    c.strokeStyle=lime;c.beginPath();c.arc(u,v,9+2*Math.sin(t*3),0,2*Math.PI);c.stroke();
    const dx=Math.max(23,72*scale),dy=-(j?1:.66)*Math.max(30,85*scale);
    const a=u-dx,b=v+dy;
    line(u,v,a,b,lime);
    line(a,b,a-Math.max(64,scale*120),b,lime);
    const size=Math.max(16,29*scale+15*punch);
    c.fillStyle=black;c.fillRect(a-6-label.length*size*.6,b-size-8,label.length*size*.6+4,size+6);
    text(label,a-5,b-7,size,lime,'right',500);
   });
 }
 c.restore();
}
const fields=[
 ['Ed25519 signature',0,64],['Format · SM02',64,4],['Public key',68,32],['Creator fingerprint',100,32],['Font digest',132,32]
];
function packet(t){
 const st=Math.min(portrait?W*.84:W*.38,H*(portrait?.73:.75)),fs=Math.min(st/23,H*(portrait?.0195:.027));
 const focus=Math.floor(clamp((t-43)/10.2)*5),rowH=fs*3.45;
 let y=Y-rowH*2.1;
 for(let i=0;i<5;i++){
  const [label,off,len]=fields[i],reveal=phase(40.7+i*.33,42.8+i*.33,t);
  c.save();c.globalAlpha*=reveal;
  const left=X-st/2+(1-reveal)*st*.47, right=left+st, col=focus===i?lime:paper;
  text(label,left,y,Math.max(12,fs),col,'left',500);
  text(len+' B',right,y,Math.max(11,fs*.86),col,'right');
  const data=S.record.slice(off*2,off*2+len*2);
  const bytes=(fs*.564<12&&len>4)?[data.slice(0,14)+'…'+data.slice(-14)]:data.match(/.{1,32}/g);
  for(let j=0;j<bytes.length;j++){
    const a=bytes[j];
    const lineSize=Math.max(Math.min(st/17.5,13),fs*.564);
    const start=j%2?right: left;
    const align=j%2?'right':'left';
    text(a.slice(0,Math.round(a.length*phase(41+i*.33,43.5+i*.33,t))),start,y+fs*(1.32+Math.floor(j/2)*1.12),lineSize,focus===i?lime:'#929c97',align);
  }
  y+=rowH+(i===0?fs*.95:0);line(left,y-fs*1.22,right,y-fs*1.22,'#3a403c');c.restore();
 }
}
function copies(t){
 const w=Math.min(portrait?W*.84:W*.375,H*.91),fs=Math.min(w/19,H*(portrait?.029:.047)),lh=fs*4;
 const rows=[['Latin','aBçDéfghïJkŁmNøP'],['Symbols','→ ∆ ∑ ± × ≈ ≥ ∞'],['Braille','⠎⠊⠛⠍⠁⠉⠕⠙⠑⠞⠽⠏⠑⠎⠑⠞']];
 const merge=phase(57,60.5,t);
 rows.forEach(([name,chars],i)=>{
   const y=Y+(i-1)*lh+fs*.3+merge*lh;
   c.save();c.globalAlpha*=i>0?1-merge:1;
   text(name,X-w/2,y-fs*1.4,fs*.6,i===0?lime:paper);
   text('SM02',X+w/2,y-fs*1.4,fs*.6,lime,'right');
   const a=phase(51.8+i*.45,54.5+i*.45,t);
   for(let j=0;j<chars.length;j++){
     text(chars[j],X-w/2+w*(j+.5)/chars.length,y+fs*.42+(1-a)*fs*Math.sin(j)*3,fs*1.44,paper,'center');
   }
   line(X-w/2,y+fs*.94,X+w/2,y+fs*.94,'#3a403c');c.restore();
 });
 if(merge>0){c.save();c.globalAlpha*=merge;text('Signed record recovered',X,Y+lh*.88,fs*.74,lime,'center');c.restore()}
}
function paint(t,sec,reduced){
 if(!W)resize();
 still=reduced;
 mx=still?0:mix(mx,mouseX,.095);my=still?0:mix(my,mouseY,.095);
 if(still){sec=0;t=t<4?0:t<13?8:t<22?18:t<31?27:t<41?36:t<52?46:t<62?56:70}
 c.setTransform(D,0,0,D,0,0);c.fillStyle=black;c.fillRect(0,0,W,H);
 const scrim=phase(2,6,t)-phase(61.7,65.4,t);
 sparks(sec,1-.89*scrim);
 // Make chapter transitions readable at any scroll velocity.
 function shot(a,b,d,e,draw){
   const into=phase(a,b,t),out=phase(d,e,t);
   if(into-out<=0)return;
   c.save();c.globalAlpha=into-out;
   c.translate(X,Y);const zoom=1+(1-into)*.18-out*.08;
   c.scale(zoom,zoom);c.translate(-X,-Y);draw(t);c.restore();
 }
 shot(-2,-1,2.6,5.5,()=>sculpture(sec));
 shot(3.1,5.7,12.1,15.1,press);
 if(t>=12.5&&t<33)editor(t);
 shot(31,32.9,40.5,43,construction);
 shot(40.3,43.1,51.6,54,packet);
 shot(51.8,54.3,61.1,64.6,copies);
 shot(61.5,64.5,73,74,()=>sculpture(sec,true));
}
document.addEventListener('pointermove',e=>{
 mouseX=e.clientX/innerWidth-.5;mouseY=e.clientY/innerHeight-.5;
});
document.fonts.ready.then(()=>{art=null});
window.film={paint,resize};
})();
