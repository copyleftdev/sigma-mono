// Offline TrueType personalization for the simple, unhinted glyphs in this family.
// This reads only the bundled fonts. The Python verifier is independent.
const utf = s => new TextEncoder().encode(s);
const view = a => new DataView(a.buffer, a.byteOffset, a.length);
function concat(parts) {
  const result = new Uint8Array(parts.reduce((sum,p) => sum + p.length,0));
  let at=0;
  for (const part of parts) { result.set(part,at); at+=part.length; }
  return result;
}
const hash = async bytes => new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
const labelMark = label => hash(utf('SigmaID2'+label.trim().normalize('NFC')));
const hex = bytes => Array.from(bytes, b=>b.toString(16).padStart(2,'0')).join('');
const bitString = bytes => Array.from(bytes,b=>b.toString(2).padStart(8,'0')).join('');

function unpack(bytes) {
  const source = view(bytes), tables = {};
  for (let i=0;i<source.getUint16(4);i++) {
    const k=12+16*i, start=source.getUint32(k+8), size=source.getUint32(k+12);
    tables[String.fromCharCode(...bytes.slice(k,k+4))]=bytes.slice(start,start+size);
  }
  const loca=view(tables.loca), long=view(tables.head).getInt16(50);
  const offset=i=>long ? loca.getUint32(4*i) : loca.getUint16(2*i)*2;
  const glyphs = glyphNames.map((name,i) => {
    const data = tables.glyf.subarray(offset(i),offset(i+1));
    if (!data.length) return {name, contours:[], bounds:[]};
    const d=view(data), n=d.getInt16(0);
    if(n<=0) throw Error('Unexpected glyph type');
    const ends = Array.from({length:n},(_,j)=>d.getUint16(10+2*j));
    let cursor=10+2*n;
    cursor+=2+d.getUint16(cursor);
    const flags=[];
    while (flags.length<=ends[n-1]) {
      const f=data[cursor++], repeat=f&8 ? data[cursor++] : 0;
      for(let j=0;j<=repeat;j++) flags.push(f);
    }
    function axis(short,same) {
      let v=0;
      return flags.map(f=>{
        if(f&short) v+=(f&same ? 1 : -1)*data[cursor++];
        else if(!(f&same)) {v+=d.getInt16(cursor);cursor+=2;}
        return v;
      });
    }
    const x=axis(2,16), y=axis(4,32);
    const points=flags.map((f,j)=>[x[j],y[j],f&1]);
    const contours=ends.map((end,j)=>points.slice(j?ends[j-1]+1:0,end+1));
    return {name,contours,bounds:data.slice(2,10)};
  });
  return {glyphs,tables};
}

function rotateContour(points,reader) {
  const keys=points.map((_,i)=>i).filter(i=>points[i][2]);
  keys.sort((a,b)=>{
    for(let j=0;j<points.length;j++) {
      const p=points[(a+j)%points.length],q=points[(b+j)%points.length];
      const order=p[0]-q[0] || p[1]-q[1] || p[2]-q[2];
      if(order) return order;
    }
    return 0;
  });
  const width=Math.floor(Math.log2(keys.length));
  let rank=0;
  for(let i=0;i<width;i++) rank=2*rank+Number(reader.bits[reader.at++%reader.bits.length]);
  const first=keys[rank];
  return points.slice(first).concat(points.slice(0,first));
}

function glyphData(bounds, contours) {
  if(!contours.length) return new Uint8Array();
  const points=contours.flat(), n=points.length;
  const start=12+2*contours.length;
  const data=new Uint8Array(start+5*n+(n%2)), d=view(data);
  d.setUint16(0,contours.length);
  data.set(bounds,2);
  let end=-1;
  contours.forEach((p,j)=>{end+=p.length;d.setUint16(10+2*j,end);});
  let prevX=0,prevY=0;
  points.forEach(([x,y,on],i)=>{
    data[start+i]=on;
    d.setInt16(start+n+2*i,x-prevX);
    d.setInt16(start+3*n+2*i,y-prevY);
    prevX=x;prevY=y;
  });
  return data;
}

function checksum(a) {
  let sum=0;
  for(let i=0;i<a.length;i+=4) sum=(sum+((a[i]<<24)|(a[i+1]<<16)|(a[i+2]<<8)|a[i+3]))>>>0;
  return sum;
}

function assemble(original,tables) {
  const keys=Object.keys(tables).sort();
  const padded=n=>(n+3)&~3;
  let start=12+16*keys.length,head=0;
  const out=new Uint8Array(start+keys.reduce((n,k)=>n+padded(tables[k].length),0)), d=view(out);
  out.set(original.subarray(0,12));
  view(tables.head).setUint32(8,0);
  keys.forEach((key,i)=>{
    const p=12+i*16,data=tables[key];
    if(key==='head') head=start;
    out.set(utf(key),p);
    d.setUint32(p+4,checksum(data));d.setUint32(p+8,start);d.setUint32(p+12,data.length);
    out.set(data,start);start+=padded(data.length);
  });
  d.setUint32(head+8,(0xb1b0afba-checksum(out))>>>0);
  return out;
}

// RS parity uses the same generator coefficients as the Python reedsolo codec.
// Only this error correction layer uses field arithmetic. Signing uses Web Crypto.
function parity(data, generator) {
  const out=new Uint8Array(data.length+generator.length-1);
  out.set(data);
  for(let i=0;i<data.length;i++) {
    const scale=out[i];
    for(let j=1;j<generator.length;j++) {
      let a=scale,b=generator[j],term=0;
      while(b) {
        if(b&1) term^=a;
        a=(a<<1)^((a&128)?0x11d:0); b>>=1;
      }
      out[i+j]^=term;
    }
  }
  out.set(data);return out;
}

const unhex=s=>Uint8Array.from(s.match(/../g),b=>parseInt(b,16));
const domain=utf('Sigma Mono/outline/v2\0');
const packDomain=utf('Sigma Mono/archive/v2\0');
const sign=async (pair,message)=>new Uint8Array(await crypto.subtle.sign('Ed25519',pair.privateKey,message));
const verifyData=(pub,signature,message)=>crypto.subtle.verify('Ed25519',pub,signature,message);
const readPublic=raw=>crypto.subtle.importKey('raw',raw,'Ed25519',true,['verify']);
const rawPublic=async pair=>new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey));
const generate=()=>crypto.subtle.generateKey({name:'Ed25519'},true,['sign','verify']);
const keyHeader=utf('SigmaKey2');

async function protection(pass,salt) {
  const base=await crypto.subtle.importKey('raw',utf(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:rounds},
      base,{name:'AES-GCM',length:256},false,['wrapKey','unwrapKey']);
}
async function backup(pair,pass) {
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const header=concat([keyHeader,salt,iv,await rawPublic(pair)]);
  const key=await protection(pass,salt);
  const sealed=await crypto.subtle.wrapKey('pkcs8',pair.privateKey,key,{name:'AES-GCM',iv,additionalData:header});
  return concat([header,new Uint8Array(sealed)]);
}
async function restore(data,pass) {
  if(data.length!==133 || hex(data.slice(0,9))!==hex(keyHeader)) throw Error('Invalid backup');
  const key=await protection(pass,data.slice(9,25));
  const privateKey=await crypto.subtle.unwrapKey('pkcs8',data.slice(69),key,
    {name:'AES-GCM',iv:data.slice(25,37),additionalData:data.slice(0,69)},'Ed25519',true,['sign']);
  const publicKey=await readPublic(data.slice(37,69)),pair={publicKey,privateKey};
  if(!await verifyData(publicKey,await sign(pair,keyHeader),keyHeader)) throw Error('Key mismatch');
  return pair;
}

function bitsFor(packet) {
  return bands.map((band,i)=>{
    const n=shifts[i];
    const block=i===3 ? packet : parity(concat([packet.slice(n),packet.slice(0,n)]),rsGenerators[i]);
    return bitString(block.map((b,j)=>b^bandMasks[i][j%32]));
  });
}
function makeLayout(glyphs) {
  const layout=[];
  bands.forEach((ids,band)=>{
    let at=0;
    for(const id of ids){
      const capacity=glyphs[id].contours.reduce((n,p)=>n+Math.floor(Math.log2(p.filter(q=>q[2]).length)),0);
      layout[id]={band,at,capacity};
      at+=capacity;
    }
  });
  return layout;
}
function positionGlyph(glyph,layout,streams) {
  const reader={at:layout.at,bits:streams[layout.band]};
  return glyph.contours.map(p=>rotateContour(p,reader));
}
function signatureMessage(face,stamp,owner) {
  return concat([utf('SM02'),owner,stamp,unhex(face.digest)]);
}
async function makeStreams(face,stamp,pair) {
  const owner=pair?await rawPublic(pair):unhex(projectSigner);
  const msg=signatureMessage(face,stamp,owner);
  const signature=pair?await sign(pair,concat([domain,msg])):unhex(face.signature);
  return bitsFor(concat([signature,msg]));
}
function uint32(n) {
  const b=new Uint8Array(4);view(b).setUint32(0,n);return b;
}
function canonicalGlyph(glyph) {
  const parts=glyph.contours, length=parts.reduce((n,p)=>n+2+5*p.length,2+glyph.bounds.length);
  const b=new Uint8Array(length),d=view(b);
  d.setUint16(0,parts.length);
  b.set(glyph.bounds,2);
  let at=2+glyph.bounds.length;
  for(const points of parts){
    const seq=rotateContour(points,{at:0,bits:'0'});
    d.setUint16(at,seq.length);at+=2;
    for(const [x,y,on] of seq){d.setInt16(at,x);d.setInt16(at+2,y);b[at+4]=on;at+=5;}
  }
  return b;
}
async function checkSource(face) {
  const {tables,glyphs}=unpack(face.bytes);
  const parts=[utf('Sigma Mono/content/v2\0')];
  for(const tag of ['GSUB','OS/2','cmap','head','hhea','hmtx','maxp','name','post']){
    const data=tables[tag];
    if(tag==='head') {data.fill(0,8,12);data[16]&=247;data.fill(0,28,36);data.fill(0,50,52);}
    parts.push(utf(tag),uint32(data.length),data);
  }
  const digest=await hash(concat([...parts,...glyphs.map(canonicalGlyph)]));
  if(hex(digest)!==face.digest) throw Error('Source digest differs');
  const msg=signatureMessage(face,markBytes,unhex(projectSigner));
  const valid=await verifyData(await readPublic(unhex(projectSigner)),unhex(face.signature),concat([domain,msg]));
  if(!valid) throw Error('Source signature failed');
  const streams=await makeStreams(face,markBytes,null);
  const layout=makeLayout(glyphs);
  for(const [id,g] of glyphs.entries()){
    const positioned=positionGlyph(g,layout[id],streams);
    if(positioned.some((p,i)=>p[0]!==g.contours[i][0])) throw Error('Unexpected carrier position');
  }
}
async function personalize(face,stamp,pair) {
  const {glyphs,tables}=unpack(face.bytes);
  const streams=await makeStreams(face,stamp,pair);
  const layout=makeLayout(glyphs),glyphBytes=[];
  const loca=new Uint8Array(4*(glyphs.length+1)),locations=view(loca);
  let at=0;
  for(const [id,g] of glyphs.entries()){
    const bytes=glyphData(g.bounds,positionGlyph(g,layout[id],streams));
    glyphBytes.push(bytes);at+=bytes.length;locations.setUint32(4*(id+1),at);
  }
  view(tables.head).setInt16(50,1);
  tables.loca=loca;tables.glyf=concat(glyphBytes);
  return assemble(face.bytes,tables);
}
async function releaseFiles(stamp,pair) {
  const signer=pair?await rawPublic(pair):unhex(projectSigner);
  const files=[];
  for(const face of faces){
    await checkSource(face);
    files.push([face.file,pair ? await personalize(face,stamp,pair) : face.bytes]);
  }
  files.push(['SIGNER.pub',utf(hex(signer)+'\n')],['FINGERPRINT.txt',utf(hex(stamp)+'\n')]);
  const rows=[];
  for(const [name,data] of files.sort((a,b)=>a[0]<b[0]?-1:1)) rows.push(hex(await hash(data))+'  '+name+'\n');
  const manifest=utf(rows.join('')), msg=concat([packDomain,manifest]);
  const signature=pair?await sign(pair,msg):unhex(desktopSig);
  if(!await verifyData(await readPublic(signer),signature,msg)) throw Error('Manifest failed');
  files.push(['SHA256SUMS',manifest],['SHA256SUMS.sig',signature]);
  return files;
}

// A ZIP of uncompressed files keeps the proof portable without an external library.
function archive(files) {
  const local=[],central=[];
  let offset=0;
  for(const [name,data] of files) {
    let crc=-1;
    for(const b of data) {
      crc^=b;
      for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    const title=utf(name);
    const header=new Uint8Array(30), h=view(header);
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);
    h.setUint16(12,0x5c21,true);
    h.setUint32(14,~crc,true);h.setUint32(18,data.length,true);
    h.setUint32(22,data.length,true);h.setUint16(26,title.length,true);
    local.push(header,title,data);
    const record=new Uint8Array(46), v=view(record);
    v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);
    record.set(header.slice(4),6);v.setUint32(42,offset,true);
    central.push(record,title);
    offset+=header.length+title.length+data.length;
  }
  const index=concat(central), end=new Uint8Array(22), d=view(end);
  d.setUint32(0,0x06054b50,true);d.setUint16(8,files.length,true);
  d.setUint16(10,files.length,true);d.setUint32(12,index.length,true);
  d.setUint32(16,offset,true);
  return concat([...local,index,end]);
}
