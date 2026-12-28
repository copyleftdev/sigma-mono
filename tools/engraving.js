// Run with tools/render_glyph.py when the signed outline or its presentation changes.
const S=window.SIGMA, outline=new Path2D(S.path), lime='#b9ff42', paper='#f1f4ef', black='#050606';
const clamp=v=>Math.max(0,Math.min(1,v));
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
// Export a transparent still. The live page adds motion, dust and the scan light.
function engraving(pixelScale){
 const a=layer(900*pixelScale,1000*pixelScale), r=random(40812);
 a.scale(pixelScale,pixelScale);a.translate(450,500);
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
