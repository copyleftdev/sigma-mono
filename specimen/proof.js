const $=id=>document.getElementById(id);
const root=document.documentElement;
const editor=document.querySelector('.editor');
const code=$('code'), colored=$('colored'), gutter=$('gutter');
const downloads=[...document.querySelectorAll('.download')];
const markBytes=Uint8Array.from(project.match(/../g),s=>parseInt(s,16));
let layout=[],mark=markBytes, selected='g', current='TypeScript', glyphs=[], activeFace=null;
for (const f of faces) {
  f.bytes=Uint8Array.from(atob(f.data),c=>c.charCodeAt(0));
  const face=new FontFace('Sigma',f.bytes,{weight:String(f.weight),style:f.italic?'italic':'normal'});
  document.fonts.add(face);
  face.load().catch(()=>{$('feedback').textContent='This browser could not load a font. Open the file in a current desktop browser.';});
}
const examples={
  TypeScript:[
    '// Inspect a glyph in Sigma Mono',
    'const font = await loadFont("Sigma Mono");',
    'const glyph = font.get("g");',
    '',
    'function inspect(g: Glyph) {',
    '  const paths = g.contours.length;',
    '  const width = g.advanceWidth;',
    '  return { paths, width };',
    '}',
    '',
    'console.log(inspect(glyph));'
  ],
  Python:[
    '# Compare the first and last columns.',
    'def bounds(rows: list[str]) -> tuple[int, int]:',
    '    widths = [len(row) for row in rows if row]',
    '    if not widths:',
    '        return (0, 0)',
    '    return min(widths), max(widths)',
    '',
    'assert bounds(["1lI", "0Oo"]) == (3, 3)'
  ],
  Rust:[
    '// A cell in the terminal grid',
    '#[derive(Clone, Copy)]',
    'struct Cell { glyph: char, x: u16 }',
    '',
    'fn columns(row: &[Cell]) -> usize {',
    '    row.iter().filter(|c| c.glyph != \' \').count()',
    '}'
  ],
  Symbols:[
    '0O o0  1Il|  rn m  2Z  5S  8B  6G  9g',
    '() [] {} <>  ! : ; , . ?  / | \\   _ - + =',
    ...[0,7,14,21].map(i=>operatorList.slice(i,i+7).join('   ')),
    'Σ ∑ σ λ Δ π Ω ∞  √ ∫ ∂ ≠ ≈ ⊕  ← ↑ → ↓',
    '░▒▓█  ▁▂▃▄▅▆▇█  ⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏  ╭─┬─╮'
  ]
};
if(matchMedia('(max-width:660px) and (max-height:567px) and (orientation:portrait)').matches) {
  examples.TypeScript=[
    '// Inspect a glyph',
    'const g = font.get("g");',
    'const paths = g.contours.length;',
    'console.log(paths);'
  ];
} else if(matchMedia('(max-width:660px) and (max-height:795px) and (orientation:portrait), (max-width:980px) and (max-height:540px)').matches) {
  examples.TypeScript=[
    'const g = font.get("g");',
    'function inspect(g: Glyph) {',
    '  return g.contours.length;',
    '}',
    'console.log(inspect(g));'
  ];
} else if(matchMedia('(max-width:710px)').matches) {
  examples.TypeScript=[
    '// Inspect a glyph',
    'const glyph = font.get("g");',
    '',
    'function inspect(g: Glyph) {',
    '  const n = g.contours.length;',
    '  const width = g.advanceWidth;',
    '  return { paths: n, width };',
    '}',
    'console.log(inspect(glyph));'
  ];
}
const edits={};
const keywords=new Set('const return type for in let fn def if not assert struct pub impl true false None and or await async function import export from class new interface'.split(' '));
function highlight(){
  const tokens=/(\/\/[^\n]*|#(?!\[)[^\n]*)|("[^"\n]*"|'[^'\n]*'|\b\d+\b)|([A-Za-z_]\w*)|([!&*/=<>+?.:|\-]+)/g;
  const source=code.value;
  const result=document.createDocumentFragment();
  let pos=0;
  if(current!=='Symbols' && source.length<50000) {
    for(const match of source.matchAll(tokens)){
      const [token,comment,literal,word,op]=match;
      result.append(source.slice(pos,match.index));
      pos=match.index+token.length;
      const kind=comment?'note':literal?'lit':op?'op':keywords.has(word)?'key':
        (/^[A-Z]/.test(word)||source[pos]==='('||['number','int','str','char','usize','u16'].includes(word))?'fun':'';
      if(kind) {
        const span=document.createElement('span');
        span.className=kind;span.textContent=token;result.append(span);
      } else result.append(token);
    }
  }
  result.append(source.slice(pos)+'\u200b');
  colored.replaceChildren(result);
  gutter.textContent=Array.from({length:source.split('\n').length},(_,i)=>i+1).join('\n');
  edits[current]=source;
  syncScroll();position();
}
function position(){
  const lines=code.value.slice(0,code.selectionStart).split('\n');
  $('location').textContent='Ln '+lines.length+'   Col '+(lines[lines.length-1].length+1);
}
function syncScroll(){
  colored.scrollTop=code.scrollTop;colored.scrollLeft=code.scrollLeft;gutter.scrollTop=code.scrollTop;
}
function loadSample(key){
  current=key;
  for(const b of $('examples').children) b.setAttribute('aria-pressed',b.textContent===key);
  code.value=edits[key]??examples[key].join('\n');
  code.setSelectionRange(0,0);code.scrollTop=0;code.scrollLeft=0;highlight();
}
for(const key of Object.keys(examples)){
  const b=document.createElement('button');b.textContent=key;
  b.onclick=()=>loadSample(key);$('examples').append(b);
}
code.oninput=highlight;code.onscroll=syncScroll;
document.addEventListener('selectionchange',position);
$('reset').onclick=()=>{delete edits[current];loadSample(current);};
loadSample(current);
function initialSize(){
  if(innerWidth<=480||innerHeight<=540)return 14;
  if(innerWidth<=860)return 15;
  return Math.max(14,Math.min(24,Math.floor((innerWidth*.6-12)/28),Math.floor((innerHeight-365)/18.2)));
}
$('size').value=initialSize();
const pressed=id=>$(id).getAttribute('aria-pressed')==='true';
function update(){
  const size=$('size').value, weight=$('weight').value, italic=pressed('italic');
  root.style.setProperty('--size',(size/16)+'rem');
  root.style.setProperty('--weight',weight);
  root.style.setProperty('--style',italic?'italic':'normal');
  root.style.setProperty('--lh',$('spacing').value);
  for (const field of document.querySelectorAll('.range input')){
    field.style.setProperty('--pos',100*(field.value-field.min)/(field.max-field.min)+'%');
    field.nextElementSibling.value=field=== $('size')?size+' px':Number(field.value).toFixed(2);
  }
  const flags={calt:$('calt').checked,zero:$('zero').value==='slash',ss04:$('zero').value==='plain'};
  for(const feat of ['ss01','ss02','ss03']) flags[feat]=$(feat).checked;
  root.style.setProperty('--features',Object.entries(flags).map(([k,v])=>'"'+k+'" '+Number(v)).join(','));
  const face=faces.find(f=>f.weight===Number(weight)&&f.italic===italic);
  if(activeFace!==face){activeFace=face;glyphs=unpack(face.bytes).glyphs;layout=makeLayout(glyphs);}
  syncScroll();draw();
}
for(const id of ['weight','size','spacing','zero','calt','ss01','ss02','ss03']) $(id).oninput=update;
for(const id of ['italic','invert']) $(id).onclick=()=>{
  $(id).setAttribute('aria-pressed',!pressed(id));
  editor.classList.toggle('light',pressed('invert'));
  $('invert').querySelector('use').setAttribute('href',pressed('invert')?'#i-moon':'#i-light');
  update();
};
const groups={'Basic Latin':[32,126],'Extended Latin':[160,0x2ff],'Greek & math':[0x300,0x1dff,0x2200,0x22ff],
  'More Latin':[0x1e00,0x1eff],'Symbols & arrows':[0x2000,0x21ff,0x2300,0x24ff,0x25a0,0x27ff],
  'Box drawing':[0x2500,0x257f],'Blocks':[0x2580,0x259f],'Braille':[0x2800,0x28ff],'Powerline':[0xe000,0xf8ff]};
function charsIn(ranges){
  return Object.keys(cmap).filter(c=>ranges.some((lo,i)=>i%2===0 && c.codePointAt(0)>=lo && c.codePointAt(0)<=ranges[i+1]))
    .sort((a,b)=>a.codePointAt(0)-b.codePointAt(0));
}
function unicode(c){return 'U+'+c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0');}
for(const group of Object.keys(groups)) $('category').add(new Option(group,group));
const mapped=charsIn([0,0x10ffff]);
const groupOf=new Map(Object.entries(groups).flatMap(([key,ranges])=>charsIn(ranges).map(c=>[c,key])));
const ungrouped=mapped.filter(c=>!groupOf.has(c));
if(ungrouped.length){
  groups.Other=ungrouped.flatMap(c=>[c.codePointAt(0),c.codePointAt(0)]);
  for(const c of ungrouped)groupOf.set(c,'Other');
  $('category').add(new Option('Other','Other'));
}
function matrix(){
  const query=$('search').value.trim();
  const chars=query ? mapped.filter(ch=>query.length===1?ch===query:
    unicode(ch).includes(query.toUpperCase())||glyphNames[cmap[ch]].toLowerCase().includes(query.toLowerCase()))
    : charsIn(groups[$('category').value]);
  $('glyphCount').textContent=chars.length+' character'+(chars.length===1?'':'s');
  if(!chars.length){
    const empty=document.createElement('p');empty.textContent='No match. Try a character or a Unicode value such as U+0067.';
    $('matrix').replaceChildren(empty);return;
  }
  if(!chars.includes(selected)) selected=chars[0];
  $('matrix').replaceChildren(...chars.map(c=>{
    const b=document.createElement('button');
    b.textContent=c;b.title=unicode(c);b.setAttribute('aria-label',unicode(c)+' '+c);
    b.onclick=()=>{selected=c;draw();};return b;
  }));
  $('matrix').scrollTop=0;draw();
}
function shapePath(points){
  const xy=([x,y])=>x+' '+(-y);
  let path='M'+xy(points[0]);
  for(let i=1;i<points.length;i++){
    const p=points[i],next=points[(i+1)%points.length];
    if(p[2]) path+='L'+xy(p);
    else if(next[2]){path+='Q'+xy(p)+' '+xy(next);i++;}
    else path+='Q'+xy(p)+' '+xy([(p[0]+next[0])/2,(p[1]+next[1])/2]);
  }
  return path+'Z';
}
function renderGlyph(streams){
  for(const b of $('matrix').children) b.setAttribute('aria-pressed',b.textContent===selected);
  let id=cmap[selected];
  const alt={'a':'ss01','l':'ss02','i':'ss03'}[selected];
  if(alt && $(alt).checked) id=glyphNames.indexOf(selected+'.alt');
  if(selected==='0' && $('zero').value!=='dot') id=glyphNames.indexOf($('zero').value==='slash'?'zero.slash':'zero.empty');
  const parts=positionGlyph(glyphs[id],layout[id],streams);
  displayGlyph(parts,id,streams);
}
let session=null,hasBackup=false,keyPromise=null,busy=false,change=0,redraw=0,sourceOK=false;
function draw(){
  const ticket=++redraw,face=activeFace;
  const owner=$('label').value.trim()?session:null;
  const value=hex(mark);
  $('fingerprint').textContent=value;
  $('barcodeText').textContent=value.slice(0,8)+'…'+value.slice(-8);
  $('bars').innerHTML=[...bitString(mark).slice(0,128)].map((b,i)=>'<rect x="'+i*3+'" y="0" width="'+(b==='1'?2.7:1)+'" height="'+(b==='1'?64:47)+'"/>').join('');
  $('signerLabel').textContent=(owner?'Your':'Project')+' public key · Ed25519';
  $('signer').textContent=owner?owner.id:projectSigner;
  $('keyAction').textContent=session?'Save signing key':'Restore a signing key';
  $('keyHelp').textContent=session
    ? 'Keep the encrypted file separate from your fonts. To restore a different key, open a fresh copy of the studio and unlock it before entering your mark.'
    : 'Only unlock a backup in a trusted copy of this studio. To start with a new key, enter a public mark above.';
  $('saveForm').hidden=!session;
  $('loadForm').hidden=!!session;
  $('keyState').textContent=session && !hasBackup
    ? 'New key in this tab only. Save an encrypted backup to sign future releases.'
    : owner?'Signing with your local key.':session?'Key loaded. Enter your public mark to sign.':'Enter a public handle to sign your own copy. Avoid secrets and genetic data.';
  makeStreams(face,mark,owner).then(streams=>{
    if(ticket===redraw) renderGlyph(streams);
  });
}
$('category').onchange=()=>{$('search').value='';matrix()};
$('search').oninput=matrix;

$('counts').textContent=Object.keys(cmap).length+' characters / '+glyphNames.length+' glyphs per style';
function syncControls(){
  for(const b of downloads) b.disabled=busy||!sourceOK;
  for(const id of ['label','saveKey','loadKey','password','confirm','keyFile']) $(id).disabled=busy||!sourceOK;
}
syncControls();
async function checkAll(){
  try {
    for (const f of faces) await checkSource(f);
    sourceOK=true;
    $('health').querySelector('span').textContent='10 styles verified';
    $('checkState').textContent='10 of 10 embedded fonts verified against the project key.';
  } catch(error) {
    $('health').classList.add('bad');
    $('health').querySelector('span').textContent='Verification unavailable';
    $('checkState').textContent='Verification unavailable. Open a trusted local copy in a browser with Ed25519 support.';
    console.error(error);
  }
  syncControls();
}
checkAll();

async function ensureSession(){
  if(!session){
    if(!keyPromise) keyPromise=generate().then(async pair=>({...pair,id:hex(await rawPublic(pair))}));
    session=await keyPromise;
  }
  return session;
}
async function refreshMark(){
  const current=++change,label=$('label').value.trim();
  try {
    const value=label?await labelMark(label):markBytes;
    if(label) await ensureSession();
    if(change!==current) return;
    mark=value;
    $('feedback').textContent=label?'The fingerprint applies to all ten styles.':'';
    draw();
  } catch {
    $('feedback').textContent='Could not initialize a signing key in this browser.';
  }
}
$('label').oninput=refreshMark;

function saveFile(bytes,name,type='application/octet-stream'){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([bytes],{type}));a.download=name;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
async function keysAction(saving) {
  const pass=$('password').value;
  const file=$('keyFile').files[0];
  const say=s=>$('keyNotice').textContent=s;
  if(saving && [...pass.trim()].length<14) return say('Choose at least 14 characters.');
  if(saving && pass!==$('confirm').value) return say('Passphrases do not match.');
  if(!saving && (!file || file.size!==133 || !pass)) return say('Choose a .sigmakey file and enter its passphrase.');
  busy=true;syncControls();say(saving?'Encrypting…':'Unlocking…');
  try {
    if(saving) {
      const encrypted=await backup(session,pass);
      saveFile(encrypted,'SigmaMono-'+session.id.slice(0,12)+'.sigmakey');
      say('Backup prepared. Keep the file and passphrase separate from your fonts.');
    } else {
      const pair=await restore(new Uint8Array(await file.arrayBuffer()),pass);
      session={...pair,id:hex(await rawPublic(pair))};
      say('Key unlocked. Enter your public mark to sign with it.');
    }
    hasBackup=true;
    draw();
  } catch {
    say(saving?'Backup failed. Keep this tab open and retry.':'Could not unlock. Check the file and passphrase.');
  } finally {
    $('password').value='';$('confirm').value='';$('keyFile').value='';
    busy=false;syncControls();
  }
}
$('saveKey').onclick=()=>keysAction(true);
$('loadKey').onclick=()=>keysAction(false);
async function download(){
  const label=$('label').value.trim();
  busy=true;syncControls();
  downloads.forEach(b=>b.querySelector('span').textContent='Checking…');
  try {
    const owner=label?await ensureSession():null;
    const stamp=label?await labelMark(label):markBytes;
    const files=await releaseFiles(stamp,owner);
    const id=(owner?owner.id:projectSigner).slice(0,12);
    saveFile(archive(files),'SigmaMono-'+id+'.zip','application/zip');
    $('feedback').textContent='Prepared ten signed fonts, the public key and a signed file list.';
    notify('Ten signed styles ready');
  } catch(error) {
    $('feedback').textContent='Signing or verification failed. No archive was created.';
    notify($('feedback').textContent);
    console.error(error);
  } finally {
    busy=false;syncControls();
    downloads.forEach(b=>b.querySelector('span').innerHTML='Download<small> family</small>');
  }
}
downloads.forEach(b=>{b.onclick=download;b.setAttribute('aria-label','Download all ten desktop fonts');});

// Inspector. Geometry stays in the native 1,000-unit coordinate system.
// Only the display transform changes when the pane is resized or panned.
const inspector=$('stage'), art=$('art'), outline=$('outline'), canvas=$('particles');
let model,zoom=1,panX=0,panY=0,grab,artFrame;
function displayGlyph(parts,id,streams){
  const path=parts.map(shapePath).join('');
  const {band,at}=layout[id];
  const stream=streams[band];
  let bit=at;
  const fields=parts.map(p=>{
    const n=Math.floor(Math.log2(p.filter(q=>q[2]).length));
    return Array.from({length:n},()=>stream[bit++%stream.length]).join('');
  });
  const signature=activeFace.file+'#'+id+'#'+fields.join('.');
  $('glyphName').textContent=unicode(selected)+'  '+glyphNames[id];
  $('contours').textContent=parts.length+' contour'+(parts.length===1?'':'s');
  $('capacity').textContent=parts.length?(bit-at)+' bit'+(bit-at===1?'':'s'):'Metrics only';
  $('bits').innerHTML=fields.map(bits=>'<span>'+bits+'</span>').join('');
  $('bits').title=fields.join(' ');
  $('empty').hidden=!!path;
  if(!path)$('empty').textContent=glyphNames[id]+' · empty glyph';
  $('mini').innerHTML=path?'<path fill="#eef2ee" d="'+path+'"/>'+parts.map(p=>
     '<circle cx="'+p[0][0]+'" cy="'+(-p[0][1])+'" r="52" stroke="#111" stroke-width="13" fill="currentColor"/>').join(''):'';
  if(model?.signature===signature)return;
  const points=parts.flat(),xs=points.map(p=>p[0]),ys=points.map(p=>-p[1]);
  const bounds=path?[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]:[0,-700,600,0];
  const [left,top,right,bottom]=bounds;
  if(model?.char!==selected){panX=panY=0;zoom=1}
  model={signature,char:selected,id,path,parts,fields,bounds,midX:(left+right)/2,midY:(top+bottom)/2};
  outline.setAttribute('aria-label',glyphNames[id]+', '+$('contours').textContent+', '+$('capacity').textContent);
  drawStage(true);
}
function rng(seed){
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}
// Render the silver face once per glyph. A bitmap mask from the true quadratic
// curves selects which points land on the face. The counter remains transparent.
function silver(){
  if(model.texture)return model.texture;
  const [l,t,r,b]=model.bounds,rand=rng(model.id+572),pad=75;
  const x0=l-pad,y0=t-pad,W=r-l+pad*2,H=b-t+pad*2;
  const img=document.createElement('canvas');
  img.width=W*1.5;img.height=H*1.5;
  const a=img.getContext('2d',{willReadFrequently:true});
  a.fillStyle='white';a.translate(-x0,-y0);a.fill(new Path2D(model.path));
  const data=a.getImageData(0,0,W,H).data;
  a.resetTransform();a.clearRect(0,0,img.width,img.height);a.scale(1.5,1.5);
  const on=(x,y)=>data[(Math.round(y)*W+Math.round(x))*4+3]>0;
  const white='#f1f5f2',lime='#b9ff42';
  const dot=(x,y,w,h,v,color)=>{a.globalAlpha=v;a.fillStyle=color;a.fillRect(x,y,w,h)};
  a.font='13px Sigma';a.textAlign='center';
  for(let y=pad-1;y<H-pad+1;y+=3.3){
    const offset=rand()*3;
    for(let x=pad+offset;x<W-pad;x+=3.2){
      if(!on(x,y))continue;
      const rim=!on(x+4,y)||!on(x-5,y)||!on(x,y+5)||!on(x,y-5);
      const grain=.81+.1*Math.sin(x*.045+y*.02)+.1*Math.sin(y*.058-x*.007);
      const v=rim?.95:grain*(.22+rand()*.84);
      const w=1.4+rand()*1.95;
      dot(x+rand()-.5,y+rand()-.5,w,w,v,rand()<.012?lime:white);
      if(rim){
        for(let i=0;i<4;i++){
          const k=rand()**2*100;
          dot(x+k*(rand()-.4),y+k*(rand()-.5),rand()*2.7+.6,2.1,rand()*.82,rand()<.12?lime:white);
        }
      }
    }
  }
  for(let y=pad+4;y<H-pad;y+=15){
    for(let x=pad+rand()*8;x<W-pad;x+=9){
      if(!on(x,y)||rand()<.09)continue;
      dot(x-4,y-6,8,12,.29,'#080a0a');
      a.fillStyle=rand()<.04?lime:white;a.globalAlpha=.45+rand()*.55;
      a.fillText('00110{}<>01#abcdef'[Math.floor(rand()*18)],x,y+4);
    }
  }
  return model.texture={img,x0,y0,W,H};
}
function scheduleArt(){
  cancelAnimationFrame(artFrame);artFrame=requestAnimationFrame(()=>drawStage(false));
}
function drawStage(enter){
  const w=art.clientWidth,h=art.clientHeight;
  if(!model||!w||!h)return;
  const {parts,fields,bounds,path,midX,midY}=model,[l,t,r,b]=bounds;
  const mode=inspector.dataset.mode;
  const base=Math.min((w-72)/Math.max(r-l,650),(h-114)/Math.max(b-t,742));
  const k=Math.max(.01,base*zoom),cx=w/2+panX,cy=h/2-3+panY;
  const tx=cx-midX*k,ty=cy-midY*k;
  outline.setAttribute('viewBox',[-tx/k,-ty/k,w/k,h/k].join(' '));
  const inkLayer=$('ink');
  const fallback=()=>{inkLayer.innerHTML=path?'<path d="'+path+'" fill="url(#silverDots)" stroke="#e4ece7" stroke-width="'+1/k+'"/>':''};
  const dpr=Math.min(devicePixelRatio||1,2.5);
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  const a=canvas.getContext('2d');
  if(!a)return fallback();
  a.setTransform(dpr,0,0,dpr,0,0);
  a.fillStyle='#343a38';
  const pitch=25;
  for(let x=w/2%pitch;x<w;x+=pitch)for(let y=h/2%pitch;y<h;y+=pitch)a.fillRect(x,y,1.15,1.15);
  a.lineWidth=1;
  const line=(x,y,u,v,col)=>{
    a.strokeStyle=col;a.beginPath();a.moveTo(x,y);a.lineTo(u,v);a.stroke();
  };
  // Advance and baseline, with exact font-unit alignment.
  a.setLineDash([4,5]);
  for(const x of [tx,tx+600*k])line(x,0,x,h,'#323836');
  for(const unit of [0,522,700]){
    const y=ty-unit*k;
    if(y<5||y>h-6)continue;
    line(0,y,w,y,unit===0?'#4b5651':'#303734');
    if(y>73&&y<h-24){
      a.font='12px Sigma';a.textAlign='right';a.fillStyle='#919b95';a.fillText(String(unit),w-16,y-7);
    }
  }
  a.setLineDash([]);
  for(const x of [tx,tx+600*k])for(const y of [ty,ty-522*k]){
    line(x-4,y,x+4,y,'#606960');line(x,y-4,x,y+4,'#606960');
  }
  let textured=false;
  if(mode==='particles'&&path){
    // Some mobile browsers block pixel reads. Keep the same live outline in SVG.
    try{
      const {img,x0,y0,W,H}=silver();
      a.drawImage(img,tx+x0*k,ty+y0*k,W*k,H*k);
      textured=true;
    }catch(error){
      if(!(error instanceof DOMException || error instanceof TypeError))throw error;
    }
  }
  let ink='';
  if(path){
    const fill=mode==='solid'?'#f2f5f2':mode==='outline'?'#b9ff4212':textured?'#f6fff609':'url(#silverDots)';
    ink='<path d="'+path+'" fill="'+fill+'" stroke="#e4ece7" stroke-width="'+(mode==='particles'?.95:1.45)/k+'"/>';
    if(mode==='outline'){
      for(const p of parts){
        for(let i=0;i<p.length;i++){
          const [x,y,on]=p[i],next=p[(i+1)%p.length];
          if(!on||!next[2])ink+='<path d="M'+x+' '+(-y)+'L'+next[0]+' '+(-next[1])+'" fill="none" stroke="#78817d" stroke-width="'+1/k+'"/>';
          const s=(on?5.5:3.7)/k;
          ink+='<rect x="'+(x-s/2)+'" y="'+(-y-s/2)+'" width="'+s+'" height="'+s+'" fill="'+(on?'#121413':'#acb7b0')+'" stroke="#e5eee9" stroke-width="'+1/k+'"/>';
        }
      }
    }
    for(let i=0;i<parts.length;i++){
      const [x,y]=parts[i][0];
      const radius=(mode==='solid'?0:parts.length>16?2.6:4.7)/k;
      ink+='<circle cx="'+x+'" cy="'+(-y)+'" r="'+radius+'" fill="#b9ff42" stroke="#101500" stroke-width="'+1.4/k+'"/>';
      if(mode==='solid'||!fields[i]||parts.length>4||zoom>1.6)continue;
      const u=tx+x*k,v=ty-y*k;
      if(u<0||u>w||v<0||v>h)continue;
      // Send adjacent origins to opposite margins when they share an edge.
      const right=x>midX;
      const dx=right?1:-1;
      const anchor=right?Math.min(w-16,Math.max(u+53,tx+r*k+54)):Math.max(12,Math.min(u-52,tx+l*k-54));
      const dy=v<cy||v>cy+h*.15?-1:1;
      const top=Math.max(78,Math.min(h-36,v+dy*27));
      const label=fields[i],len=label.length*8.1+10;
      if(Math.abs(anchor-u)<len+10)continue;
      const elbow=u+dx*Math.min(25,Math.abs(anchor-u)-len);
      const edge=anchor-dx*(len-6);
      line(u,v,elbow,top,'#b9ff42');line(elbow,top,edge,top,'#b9ff42');
      a.fillStyle='#080b09';a.fillRect(right?edge:anchor-3,top-10,len,20);
      a.font='13px Sigma';a.fillStyle='#c4ff65';a.textAlign=right?'right':'left';a.fillText(label,anchor,top+4);
      a.strokeStyle='#b9ff42';a.beginPath();a.arc(u,v,8.2,0,2*Math.PI);a.stroke();
    }
  }
  inkLayer.innerHTML=ink;
  art.classList.toggle('zoomed',zoom>1);
  $('scale').textContent=Math.round(zoom*100)+'%';
  $('smaller').disabled=zoom<=.5;$('larger').disabled=zoom>=4;
  if(enter&&mode==='particles'&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
    canvas.getAnimations().forEach(m=>m.cancel());
    canvas.animate([{clipPath:'inset(0 0 52% 0)',opacity:.55},{clipPath:'inset(0)',opacity:1}],{duration:270,easing:'cubic-bezier(.17,.8,.27,1)'});
  }
}
for(const button of document.querySelectorAll('.view button')){
  if(!button.dataset.mode)continue;
  button.onclick=()=>{
    for(const b of document.querySelectorAll('.view button'))b.setAttribute('aria-pressed',b===button);
    inspector.dataset.mode=button.dataset.mode;drawStage(true);
  };
}
new ResizeObserver(scheduleArt).observe(art);
function setZoom(z){
  zoom=Math.max(.5,Math.min(4,z));if(zoom<=1){panX=0;panY=0}scheduleArt();
}
$('smaller').onclick=()=>setZoom(zoom-.25);
$('larger').onclick=()=>setZoom(zoom+.25);
$('scale').onclick=()=>setZoom(1);
art.ondblclick=()=>setZoom(zoom===1?2:1);
art.onpointerdown=e=>{
  if(zoom<=1)return;
  art.setPointerCapture(e.pointerId);grab=[e.clientX-panX,e.clientY-panY];
};
art.onpointermove=e=>{
  if(!grab)return;
  const limit=(v,m)=>Math.max(-m,Math.min(m,v));
  panX=limit(e.clientX-grab[0],art.clientWidth*zoom*.38);
  panY=limit(e.clientY-grab[1],art.clientHeight*zoom*.38);scheduleArt();
};
art.onlostpointercapture=()=>{grab=null};

// All three workspaces share the selection and the active font.
function reveal(c){
  if(!Object.prototype.hasOwnProperty.call(cmap,c)||selected===c)return;
  selected=c;
  const group=groupOf.get(c);
  if(group&&($('category').value!==group||$('search').value)){
    $('category').value=group;$('search').value='';matrix();
  }else draw();
}
function followCursor(){
  if(document.activeElement!==code||!code.value)return;
  const i=code.selectionStart,j=code.selectionEnd;
  const c=i===j?code.value[i]||code.value[i-1]:code.value.slice(i,j);
  if(c?.length===1&&!/\s/.test(c))reveal(c);
}
code.addEventListener('input',()=>{
  const ch=code.value[code.selectionStart-1];if(ch&&!/\s/.test(ch))reveal(ch);
});
code.addEventListener('pointerup',followCursor);
code.addEventListener('keyup',e=>{
  if(e.key.startsWith('Arrow')||e.key==='Home'||e.key==='End')followCursor();
});
function step(delta){
  const inGrid=!$('glyphs').hidden;
  const chars=inGrid?[...$('matrix').querySelectorAll('button')].map(b=>b.textContent):mapped;
  if(!chars.length)return;
  const next=chars[(chars.indexOf(selected)+delta+chars.length)%chars.length];
  if(inGrid){
    selected=next;draw();
    const button=$('matrix').querySelector('[title="'+unicode(next)+'"]');
    if(button)button.scrollIntoView({block:'nearest'});
  }else reveal(next);
}
$('prev').onclick=()=>step(-1);
$('next').onclick=()=>step(1);
$('matrix').onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return;
  e.preventDefault();
  const col=getComputedStyle($('matrix')).gridTemplateColumns.split(' ').length;
  step({ArrowUp:-col,ArrowDown:col,ArrowRight:1,ArrowLeft:-1}[e.key]);
  $('matrix').querySelector('[title="'+unicode(selected)+'"]')?.focus({preventScroll:true});
};
let noticeTimer;
function notify(text){
  $('notice').textContent=text;clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>{$('notice').textContent=''},2500);
}
async function copy(value,label){
  try{
    await navigator.clipboard.writeText(value);
    notify(label+' copied');
  }catch{notify('Clipboard unavailable. Select and copy the text manually.')}
}
$('copyCode').onclick=()=>copy(code.value,'Code');
$('copyGlyph').onclick=()=>copy(selected,'Character');
for(const b of document.querySelectorAll('[data-copy]'))b.onclick=()=>copy($(b.dataset.copy).textContent,b.getAttribute('aria-label').slice(5));
$('defaults').onclick=()=>{
  $('size').value=initialSize();$('spacing').value=1.65;$('weight').value=400;
  $('italic').setAttribute('aria-pressed',false);$('zero').value='dot';
  for(const name of ['ss01','ss02','ss03','calt'])$(name).checked=name==='calt';
  update();notify('Type controls reset');
};
$('typePanel').onclick=()=>{
  const show=document.body.classList.toggle('adjusting');
  $('typePanel').setAttribute('aria-pressed',show);
};
function focusMode(expand){
  document.body.classList.toggle('expanded',expand);
  $('expand').setAttribute('aria-pressed',expand);
  $('expand').title=expand?'Restore split view':'Expand editor';
  $('expand').setAttribute('aria-label',$('expand').title);
  $('expand').querySelector('use').setAttribute('href',expand?'#i-collapse':'#i-expand');
}
$('expand').onclick=()=>focusMode(!pressed('expand'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')focusMode(false)});
matchMedia('(max-width:860px)').addEventListener('change',()=>focusMode(false));
const split=$('split');
function splitAt(value){
  const min=innerWidth<1150?55:45;
  split.setAttribute('aria-valuemin',min);
  value=Math.max(min,Math.min(70,Math.round(value)));
  $('workspace').style.setProperty('--left',value+'%');
  split.setAttribute('aria-valuenow',value);
}
matchMedia('(max-width:1149px)').addEventListener('change',()=>splitAt(Number(split.getAttribute('aria-valuenow'))));
splitAt(60);
split.onpointerdown=e=>{split.setPointerCapture(e.pointerId);document.body.classList.add('dragging')};
split.onpointermove=e=>{if(split.hasPointerCapture(e.pointerId))splitAt(e.clientX/innerWidth*100)};
split.onlostpointercapture=()=>document.body.classList.remove('dragging');
split.ondblclick=()=>splitAt(60);
split.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Home','End','Enter'].includes(e.key))return;
  e.preventDefault();
  const target={Home:45,End:70,Enter:60}[e.key];
  splitAt(target||Number(split.getAttribute('aria-valuenow'))+(e.key==='ArrowLeft'?-2:2));
};
function openTool(id){
  if(!['glyphs','mark','proof'].includes(id))id='proof';
  document.body.dataset.tool=id;
  document.body.classList.remove('adjusting');
  $('typePanel').setAttribute('aria-pressed',false);
  focusMode(false);
  for(const link of document.querySelectorAll('.tabs a')){
    const name=link.hash.slice(1);
    $(name).hidden=name!==id;
    if(name===id)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  }
  if(id==='glyphs'){
    const b=$('matrix').querySelector('[title="'+unicode(selected)+'"]');
    if(b)b.scrollIntoView({block:'nearest'});
  }
  if(id==='proof')syncScroll();
  window.scrollTo(0,0);scheduleArt();
}
for(const tab of document.querySelectorAll('a[href^="#"]')){
  tab.onclick=e=>{
    e.preventDefault();
    const id=tab.hash.slice(1);
    if(location.protocol!=='about:'&&location.hash!==tab.hash)history.pushState(null,'',tab.hash);
    openTool(id);
  };
}
window.addEventListener('popstate',()=>openTool(location.hash.slice(1)));
if((location.protocol==='file:'&&!location.pathname.endsWith('/studio.html'))||location.protocol==='blob:'){
  $('health').title='Check signature';
  const brand=document.querySelector('.brand');
  brand.removeAttribute('href');brand.setAttribute('aria-label','Sigma Mono');
  document.querySelector('.storyLink').hidden=true;
}
update();matrix();openTool(location.hash.slice(1));
document.fonts.ready.then(()=>{if(model)model.texture=null;scheduleArt()});
