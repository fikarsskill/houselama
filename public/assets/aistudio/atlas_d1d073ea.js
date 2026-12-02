// ATLAS: satu tempat untuk semua atlas. Fungsi umum (Atlas.packShelf, manualLayout, compose) dipakai terrain, detail, dan objek template.
// Di dalamnya: layout atlas terrain (ukuran dan posisi blok tiap bahan) + Atlas Viewer.
// Dipindah dari editor_rumput.html tanpa mengubah fitur. C = penghubung ke variabel di HTML (getter, supaya selalu nilai terbaru).
// Dimuat SEBELUM skrip utama di editor_rumput.html.
// mkAtlas (HTML) dan buildAtlas (objtemplate.js) tinggal memanggil Atlas.compose dan Atlas.packShelf.
(function(){
// ===================== FUNGSI ATLAS UMUM =====================
// Murni (tanpa DOM, tanpa variabel editor). Dipakai atlas terrain, atlas detail, dan atlas objek template.
//  rsz           resize rata-rata kotak (RGBA)
//  packShelf     susun rak otomatis. sizes [[L,H],...] dalam meter (butuh ppm) atau piksel (ppm: null)
//  manualRects / manualResolve / manualLayout   susun manual: posisi dan ukuran diatur sendiri, kotak bentrok digeser, kotak terkunci tetap
//  compose       gambar semua entri ke satu atlas. Parameter: variants (blok berdampingan per entri), pad (tepi diperluas),
//                fit ('resize' = tile diubah ke ukuran entri, 'clamp' = disalin apa adanya), bg (warna isi dasar), Type (jenis array)
const jround=x=>Math.floor(x+0.5);
function rsz(im,W,H){
 if(im.w===W&&im.h===H)return im.data;
 const o=new Uint8ClampedArray(W*H*4),sx=im.w/W,sy=im.h/H;
 for(let y=0;y<H;y++){
  const y0=Math.floor(y*sy),y1=Math.max(y0+1,Math.min(im.h,Math.ceil((y+1)*sy)));
  for(let x=0;x<W;x++){
   const x0=Math.floor(x*sx),x1=Math.max(x0+1,Math.min(im.w,Math.ceil((x+1)*sx)));
   let r=0,g=0,b=0,a=0,n=0;
   for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){const k=(j*im.w+i)*4;r+=im.data[k];g+=im.data[k+1];b+=im.data[k+2];a+=im.data[k+3];n++;}
   const q=(y*W+x)*4;o[q]=r/n;o[q+1]=g/n;o[q+2]=b/n;o[q+3]=a/n;
  }
 }
 return o;
}
function packShelf(sizes,o){
 o=Object.assign({ppm:null,maxSize:2048,pad:0,shrink:.85,minPpm:.5,maxIter:60,minDim:2,widthFactor:1.1},o||{});
 const px=o.ppm==null;let ppm=o.ppm,it=0;
 for(;;){
  const dims=sizes.map(([L,H])=>px?[Math.max(o.minDim,jround(L)),Math.max(o.minDim,jround(H))]:[Math.max(o.minDim,jround(L*ppm)),Math.max(o.minDim,jround(H*ppm))]);
  const rects=dims.map(([wi,hi])=>[0,0,wi+2*o.pad,hi+2*o.pad,wi,hi]);
  const area=rects.reduce((s,r)=>s+r[2]*r[3],0);
  let AW=Math.max(1,...rects.map(r=>r[2]));AW=Math.max(AW,Math.ceil(Math.sqrt(area)*o.widthFactor));
  let x=0,y=0,sh=0;
  const order=rects.map((_,i)=>i).sort((a,b)=>-rects[a][3]- -rects[b][3]);
  for(const i of order){const r=rects[i];if(x+r[2]>AW){x=0;y+=sh;sh=0;}r[0]=x;r[1]=y;x+=r[2];sh=Math.max(sh,r[3]);}
  const AH=y+sh;
  if(AW<=o.maxSize&&AH<=o.maxSize)return {ppm,rects,AW,AH};
  it++;if(px||it>o.maxIter||ppm<o.minPpm)throw new Error('Tidak muat di atlas '+o.maxSize+'px; naikkan Ukuran Maks atau kurangi bagian.');
  ppm*=o.shrink;
 }
}
// entries [{id,w,h,x,y,lock}]; o: {over:{id:{w,h,x,y}}, defW, defH}
function manualRects(entries,o){
 o=o||{};const out=[];let bottom=0;
 entries.forEach(e=>{
  const ov=o.over&&o.over[e.id];
  const w=(ov&&ov.w)||e.w||o.defW,h=(ov&&ov.h)||e.h||o.defH;
  let x=(ov&&ov.x!=null)?ov.x:e.x,y=(ov&&ov.y!=null)?ov.y:e.y;
  if(x==null||y==null){x=0;y=bottom;}
  out.push({id:e.id,x,y,w,h,lock:!!e.lock});bottom=Math.max(bottom,y+h);
 });
 return out;
}
// kotak yang bertabrakan disingkirkan ke bawah; kotak terkunci tidak boleh digeser. true = gagal (bentrok atau keluar batas)
// o: {cols (lebar blok = cols x w), maxSize, maxIter}
function manualResolve(rs,anchor,o){
 o=Object.assign({cols:1,maxSize:4096,maxIter:500},o||{});const K=o.cols;
 let bad=false;
 const ov=(a,b)=>a.x<b.x+K*b.w&&b.x<a.x+K*a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
 for(let g=0;g<o.maxIter;g++){
  let ch=false;
  for(let i=0;i<rs.length;i++)for(let j=i+1;j<rs.length;j++){
   const a=rs[i],b=rs[j];if(!ov(a,b))continue;
   let mv=b,fx=a;
   if(b.id===anchor){mv=a;fx=b;}
   else if(a.id!==anchor&&a.y>b.y){mv=a;fx=b;}
   if(mv.lock&&!fx.lock&&fx.id!==anchor){const t=mv;mv=fx;fx=t;}
   if(mv.lock){bad=true;continue;}
   mv.y=fx.y+fx.h;ch=true;
  }
  if(!ch)break;
 }
 rs.forEach(r=>{if(r.x<0||r.y<0||r.x+K*r.w>o.maxSize||r.y+r.h>o.maxSize)bad=true;});
 return bad;
}
// o: {over, anchor, cols, maxSize, defW, defH}
function manualLayout(entries,o){
 o=Object.assign({cols:1},o||{});
 const rs=manualRects(entries,o),conflict=manualResolve(rs,o.anchor,o);
 let AW=1,AH=1;const r={};
 rs.forEach(q=>{r[q.id]=q;AW=Math.max(AW,q.x+o.cols*q.w);AH=Math.max(AH,q.y+q.h);});
 return {rs,r,AW,AH,conflict,sig:rs.map(q=>q.x+','+q.y+','+q.w+','+q.h).join(';')};
}
// items [{x,y,w,h, ow?, oh?}] (ow/oh = ukuran luar termasuk pad, default w+2pad). render(item, variant, index) -> {w,h,data} RGBA
function compose(items,AW,AH,o,render){
 o=Object.assign({variants:1,pad:0,fit:'clamp',bg:null,Type:Uint8ClampedArray,onItem:null},o||{});
 const px=new o.Type(AW*AH*4),pad=o.pad;
 if(o.bg)for(let i=0;i<AW*AH;i++)px.set(o.bg,i*4);
 items.forEach((it,k)=>{
  const ow=it.ow!=null?it.ow:it.w+2*pad,oh=it.oh!=null?it.oh:it.h+2*pad;
  for(let v=0;v<o.variants;v++){
   const im=render(it,v,k);if(!im)continue;
   let w=im.w,h=im.h,arr=im.data;
   if(o.fit==='resize'&&(w!==it.w||h!==it.h)){arr=rsz({w,h,data:arr},it.w,it.h);w=it.w;h=it.h;}
   it.rw=w;it.rh=h;
   const x0=it.x+v*ow;
   if(pad===0){
    const n=Math.min(ow,w);
    for(let y=0;y<Math.min(oh,h);y++)px.set(arr.subarray(y*w*4,(y*w+n)*4),((it.y+y)*AW+x0)*4);
   }else{
    const PW=w+2*pad,PH=h+2*pad;
    for(let y=0;y<oh;y++)for(let x=0;x<ow;x++){
     if(y>=PH||x>=PW)continue;
     const sx=Math.min(w-1,Math.max(0,x-pad)),sy=Math.min(h-1,Math.max(0,y-pad));
     const so=(sy*w+sx)*4,d=((it.y+y)*AW+x0+x)*4;
     px[d]=arr[so];px[d+1]=arr[so+1];px[d+2]=arr[so+2];px[d+3]=arr[so+3];
    }
   }
  }
  if(o.onItem)o.onItem(k,it);
 });
 return {AW,AH,pixels:px};
}

// ----- DETAIL PER BAHAN (DET): setelan atlas detail tiap bahan terrain, disimpan di browser -----
// DET = satu objek tetap (isinya yang berubah). detRefill diisi panel Detail di texpanel.js (UI-nya tetap di sana).
const DET_DEF={pen:'',nz:5,nsz:6,bs:5,bdir:0,dl:0,dc:0,dsz:6,cr:0,cc:0,cg:3,cm:0,cv:6,cb:6,cl:1,cx:0,ct:0,cs:0,gk:9,gr:0,gg:0,gb:0,k1:'',k2:'',k3:'',k4:'',ck:12};
const DET_KEY='chubby_mini_det';
function detail(C){
 const DET={};
 try{const o=JSON.parse(localStorage.getItem(DET_KEY)||'null');if(o&&typeof o==='object')Object.assign(DET,o);}catch(e){}
 const ensureDet=()=>{C.MID.forEach(id=>{DET[id]=Object.assign({},DET_DEF,{on:false},DET[id]||{},{stamps:[]});});};
 const detSave=()=>{try{localStorage.setItem(DET_KEY,JSON.stringify(DET));}catch(e){}};
 ensureDet();
 return {DET,DET_DEF,ensureDet,detSave,detRefill:()=>{}};
}

window.Atlas={
rsz,packShelf,manualRects,manualResolve,manualLayout,compose,detail,DET_DEF,
init(C){
const ATLK='chubby_atlas_layout',MAXT=Math.min(4096,(C.renderer.capabilities&&C.renderer.capabilities.maxTextureSize)||4096);
let ATL={},ATLC=null,ATLB=null,rrC={},rrCV=-1;
try{const o=JSON.parse(localStorage.getItem(ATLK)||'null');if(o&&typeof o==='object')ATL=o;}catch(e){}
const atlSave=()=>{try{localStorage.setItem(ATLK,JSON.stringify(ATL));}catch(e){}};
const atlEnt=id=>ATL[id]||(ATL[id]={w:0,h:0,x:null,y:null,lock:false});
// pembungkus tipis atas fungsi umum Atlas.* (lihat atas), memakai daftar bahan dan layout tersimpan
const bahan=()=>C.MID.map(id=>Object.assign({id},atlEnt(id)));
const atlRects=over=>manualRects(bahan(),{over,defW:C.RES,defH:C.RES});
const atlResolve=(rs,anchor)=>manualResolve(rs,anchor,{cols:4,maxSize:MAXT});
const atlLayout=(over,anchor)=>manualLayout(bahan(),{over,anchor,cols:4,maxSize:MAXT,defW:C.RES,defH:C.RES});
// renderer tile untuk ukuran lain (tile non-RES dirender di ukuran sisi terpanjang, lalu sumbu pendek dirata-ratakan)
const rrAt=s=>{if(s===C.RES)return C.rr;if(rrCV!==C.matVer){rrC={};rrCV=C.matVer;}return rrC[s]||(rrC[s]=C.sdm.makeRenderer(C.snapM,s));};
const atlRsz=rsz;

// ----- ATLAS VIEWER: panel atur ukuran dan posisi tile bahan, preview ketajaman. Dipanggil sekali oleh HTML. -----
const startViewer=()=>{
 const $a=id=>document.getElementById(id);
 const pn=$a('atl_panel'),cv=$a('atl_cv');if(!pn||!cv)return;
 const cx=cv.getContext('2d'),pa=$a('atl_pa'),pb=$a('atl_pb'),info=$a('atl_info');
 let sel=C.MID[0],Z=1,drag=null,view=null,off=null,offD=null,dv=false,pend=null,tmsg='';
 const q8=v=>Math.round(v/8)*8,fmt=v=>v>=10?String(Math.round(v)):v.toFixed(1);
 const cur=()=>(drag&&drag.trial)||pend||ATLC||atlLayout();
 ['pointerdown','pointermove','pointerup','pointercancel','wheel'].forEach(ev=>{pn.addEventListener(ev,e=>e.stopPropagation());$a('atl_open').addEventListener(ev,e=>e.stopPropagation());});
 function mkCv(t){
  if(!t||!ATLB)return null;
  const W=t.image.width,H=t.image.height,c=document.createElement('canvas');c.width=W;c.height=H;
  const d=new Uint8ClampedArray(t.image.data);for(let i=3;i<d.length;i+=4)d[i]=255;
  c.getContext('2d').putImageData(new ImageData(d,W,H),0,0);return c;
 }
 function mkOff(){off=mkCv(C.atlasTex);offD=(C.atlasDTex&&C.atlasDTex!==C.atlasTex)?mkCv(C.atlasDTex):null;}
 function setView(L){
  const VW=Math.max(L.AW*1.25,L.AW+128),VH=Math.max(L.AH*1.25,L.AH+128),S=Math.min(520/VW,340/VH);
  view={S};cv.width=520;cv.height=Math.max(120,Math.round(VH*S));
 }
 function draw(){
  const L=cur();if(!view)setView(L);
  const S=view.S;
  cx.clearRect(0,0,cv.width,cv.height);
  cx.fillStyle='rgba(128,128,128,.10)';cx.fillRect(0,0,cv.width,cv.height);
  cx.fillStyle='rgba(128,128,128,.22)';cx.fillRect(0,0,L.AW*S,L.AH*S);
  cx.setLineDash([4,3]);cx.strokeStyle='rgba(128,128,128,.9)';cx.lineWidth=1;cx.strokeRect(.5,.5,L.AW*S,L.AH*S);cx.setLineDash([]);
  cx.imageSmoothingEnabled=false;cx.font='11px system-ui,sans-serif';
  L.rs.forEach(q=>{
   const b=ATLB&&ATLB.r[q.id],X=q.x*S,Y=q.y*S,W=4*q.w*S,H=q.h*S;
   const src=dv?offD:off;if(src&&b)cx.drawImage(src,b.x,b.y,4*b.w,b.h,X,Y,W,H);else{cx.fillStyle=C.hex(q.id);cx.fillRect(X,Y,W,H);}
   cx.strokeStyle='rgba(0,0,0,.35)';cx.lineWidth=1;
   for(let k=1;k<4;k++){const xx=X+W*k/4;cx.beginPath();cx.moveTo(xx,Y);cx.lineTo(xx,Y+H);cx.stroke();}
   const bad=drag&&drag.conflict&&q.id===drag.id,on=q.id===sel;
   cx.lineWidth=(on||bad)?3:1.5;cx.strokeStyle=bad?'#e53935':on?'#2563eb':'rgba(255,255,255,.85)';
   cx.strokeRect(X+.5,Y+.5,W-1,H-1);
   if(W>56){cx.save();cx.shadowColor='#000';cx.shadowBlur=3;cx.fillStyle='#fff';cx.fillText(q.id+' '+q.w+'x'+q.h+(q.lock?' (kunci)':'')+(dv&&!(C.DET[q.id]&&C.DET[q.id].on)?' (detail mati)':''),X+4,Y+13);cx.restore();}
   if(on){cx.fillStyle=bad?'#e53935':'#2563eb';cx.fillRect(X+W-7,Y+H-7,7,7);}
  });
  if(dv&&!offD){cx.save();cx.fillStyle='rgba(0,0,0,.55)';cx.fillRect(0,0,L.AW*S,L.AH*S);cx.fillStyle='#fff';cx.font='12px system-ui,sans-serif';cx.textAlign='center';cx.fillText('Belum ada bahan dengan detail aktif',L.AW*S/2,L.AH*S/2);cx.restore();}
 }
 function prev(){
  const t=dv?C.atlasDTex:C.atlasTex,b=ATLB&&ATLB.r[sel],ca=pa.getContext('2d'),cb=pb.getContext('2d');
  if(!t||!b){ca.clearRect(0,0,150,150);cb.clearRect(0,0,150,150);return null;}
  const AWd=t.image.width,D=t.image.data,zm=C.gen.zoom[sel]||1;
  const ck=$a('exp_texauto'),ts=(ck&&ck.checked&&window.__atlNeedPx)?window.__atlNeedPx().px:((+($a('exp_texres')||{value:1024}).value)||1024),E=ts/C.N,Bw=Math.max(1,Math.round(E*zm));
  const S=150,ia=ca.createImageData(S,S),ib=cb.createImageData(S,S);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
   const u=(x+.5)/S/Z,v=(y+.5)/S/Z,o=(y*S+x)*4;
   let tx=Math.min(b.w-1,Math.floor(u*b.w)),ty=Math.min(b.h-1,Math.floor(v*b.h)),k=((b.y+ty)*AWd+b.x+tx)*4;
   ia.data[o]=D[k];ia.data[o+1]=D[k+1];ia.data[o+2]=D[k+2];ia.data[o+3]=255;
   const bi=Math.min(Bw-1,Math.floor(u*Bw)),bj=Math.min(Bw-1,Math.floor(v*Bw));
   tx=Math.min(b.w-1,Math.floor((bi+.5)/Bw*b.w));ty=Math.min(b.h-1,Math.floor((bj+.5)/Bw*b.h));k=((b.y+ty)*AWd+b.x+tx)*4;
   ib.data[o]=D[k];ib.data[o+1]=D[k+1];ib.data[o+2]=D[k+2];ib.data[o+3]=255;
  }
  ca.putImageData(ia,0,0);cb.putImageData(ib,0,0);
  $a('atl_la').textContent=(dv?'Detail, di atlas: ':'Di atlas: ')+b.w+'x'+b.h+' px per tile ('+zm+' m)';
  $a('atl_lb').textContent='Hasil export '+ts+' px: '+Bw+'x'+Bw+' px per tile';
  return {b,zm,ts,E};
 }
 function syncUI(){
  if(!C.MATS[sel])sel=C.MID[0];
  const L=cur(),q=L.r[sel];if(!q)return;
  $a('atl_sz').textContent='Atlas '+L.AW+'x'+L.AH+' px, '+(L.AW*L.AH*4/1048576).toFixed(1)+' MB';
  $a('atl_name').textContent=sel;$a('atl_w').value=q.w;$a('atl_h').value=q.h;$a('atl_lock').checked=!!atlEnt(sel).lock;
  $a('atl_det').checked=!!(C.DET[sel]&&C.DET[sel].on);$a('atl_vm').style.outline=dv?'':'2px solid var(--acc)';$a('atl_vd').style.outline=dv?'2px solid var(--acc)':'';
  pn.querySelectorAll('[data-z]').forEach(bt=>{bt.style.outline=(+bt.dataset.z===Z)?'2px solid var(--acc)':'';});
  const r=prev();let h='';
  if(r){
   const dx=r.b.w/r.zm,dy=r.b.h/r.zm,dm=Math.max(dx,dy),ratio=r.E/dm,need=dm*C.N,sug=[512,1024,2048,4096,8192].find(o=>o>=need)||8192;
   h+='Atlas bahan ini: '+fmt(dx)+' x '+fmt(dy)+' px per meter.<br>Export: '+r.ts+' px / '+C.N+' m = '+fmt(r.E)+' px per meter.<br>';
   if(ratio>=1)h+='<span class="atl_g">Tajam: export cukup untuk detail atlas.</span>';
   else{
    h+='<span class="'+(ratio>=.5?'atl_y':'atl_r')+'">'+(ratio>=.5?'Agak turun':'Buram')+': export membuang detail atlas.</span> Disarankan export minimal '+sug+' px.';
    if(need>8192)h+=' (kebutuhan melebihi 8192 px, kecilkan ukuran tile atau perbesar zoom bahan)';
    else if(sug!==r.ts)h+=' <button id="atl_use">Pakai '+sug+' px</button>';
   }
  }else h=(dv&&!C.atlasDTex)?'Belum ada bahan dengan detail aktif. Centang "detail aktif" pada bahan yang mau dilihat.':'Atlas belum dibangun.';
  if(tmsg)h+='<br><span class="atl_r">'+tmsg+'</span>';
  info.innerHTML=h;
  const u=$a('atl_use');if(u)u.onclick=()=>{const sl=$a('exp_texres');if(sl){sl.value=String(sug_());sl.dispatchEvent(new Event('change'));syncUI();}};
  function sug_(){const dm=Math.max(r.b.w,r.b.h)/r.zm*C.N;return [512,1024,2048,4096,8192].find(o=>o>=dm)||8192;}
 }
 function commit(id){
  atlSave();tmsg='';pend=atlLayout();setView(pend);C.later();syncUI();draw();
 }
 function setSize(w,h){
  const e0=atlEnt(sel);if(e0.lock){tmsg='Kotak ini dikunci.';syncUI();return;}
  w=Math.min(512,Math.max(8,Math.round(w)||8));h=Math.min(512,Math.max(8,Math.round(h)||8));
  const ov={};ov[sel]={w,h};const L=atlLayout(ov,sel);
  if(L.conflict){tmsg='Tidak muat di atlas (maks '+MAXT+' px) atau menabrak kotak terkunci.';syncUI();return;}
  L.rs.forEach(q=>{const e=atlEnt(q.id);e.x=q.x;e.y=q.y;});
  e0.w=w;e0.h=h;commit(sel);
 }
 const toA=e=>{const r=cv.getBoundingClientRect(),k=cv.width/r.width/view.S;return {x:(e.clientX-r.left)*k,y:(e.clientY-r.top)*k,k};};
 function hit(p){
  const L=pend||ATLC||atlLayout();
  for(let i=L.rs.length-1;i>=0;i--){
   const q=L.rs[i],W=4*q.w,H=q.h;
   if(p.x>=q.x&&p.x<=q.x+W&&p.y>=q.y&&p.y<=q.y+H){
    const tw=Math.min(10*p.k,W/3),th=Math.min(10*p.k,H/3),nr=p.x>q.x+W-tw,nb=p.y>q.y+H-th;
    return {q,mode:nr&&nb?'rb':nr?'rw':nb?'rh':'mv'};
   }
  }
  return null;
 }
 cv.onpointerdown=e=>{
  if(!view)return;const p=toA(e),h=hit(p);if(!h)return;
  sel=h.q.id;
  if(atlEnt(sel).lock){tmsg='Kotak ini dikunci.';syncUI();draw();return;}
  tmsg='';drag={id:sel,mode:h.mode,dx:p.x-h.q.x,dy:p.y-h.q.y,q:{x:h.q.x,y:h.q.y,w:h.q.w,h:h.q.h},trial:null,conflict:false,moved:false};
  cv.setPointerCapture(e.pointerId);syncUI();draw();
 };
 cv.onpointermove=e=>{
  if(!view)return;const p=toA(e);
  if(!drag){const h=hit(p);cv.style.cursor=!h?'default':h.mode==='mv'?'move':h.mode==='rw'?'ew-resize':h.mode==='rh'?'ns-resize':'nwse-resize';return;}
  const q=drag.q,o={};
  if(drag.mode==='mv'){o.x=Math.max(0,q8(p.x-drag.dx));o.y=Math.max(0,q8(p.y-drag.dy));}
  else{
   if(drag.mode!=='rh')o.w=Math.min(512,Math.max(8,q8((p.x-q.x)/4)));
   if(drag.mode!=='rw')o.h=Math.min(512,Math.max(8,q8(p.y-q.y)));
  }
  const ov={};ov[drag.id]=o;
  drag.trial=atlLayout(ov,drag.id);drag.conflict=drag.trial.conflict;drag.moved=true;draw();
 };
 cv.onpointerup=cv.onpointercancel=()=>{
  if(!drag)return;const d=drag;drag=null;
  if(d.moved&&d.trial){
   if(d.conflict)tmsg='Tidak muat atau bentrok dengan kotak terkunci. Dikembalikan.';
   else{
    d.trial.rs.forEach(q=>{const e=atlEnt(q.id);e.x=q.x;e.y=q.y;if(q.id===d.id){e.w=q.w;e.h=q.h;}});
    commit(d.id);return;
   }
  }
  setView(pend||ATLC||atlLayout());syncUI();draw();
 };
 $a('atl_w').onchange=()=>setSize(+$a('atl_w').value,+$a('atl_h').value);
 $a('atl_h').onchange=()=>setSize(+$a('atl_w').value,+$a('atl_h').value);
 $a('atl_sq').onclick=()=>{const q=cur().r[sel],m=Math.max(q.w,q.h);setSize(m,m);};
 $a('atl_wd').onclick=()=>{const q=cur().r[sel],m=Math.max(q.w,q.h);setSize(m,Math.max(8,m/2));};
 $a('atl_tl').onclick=()=>{const q=cur().r[sel],m=Math.max(q.w,q.h);setSize(Math.max(8,m/2),m);};
 $a('atl_vm').onclick=()=>{dv=false;syncUI();draw();};
 $a('atl_vd').onclick=()=>{dv=true;syncUI();draw();};
 $a('atl_det').onchange=()=>{if(!C.DET[sel])return;C.DET[sel].on=$a('atl_det').checked;C.detSave();try{C.detRefill();}catch(e){}C.later();};
 $a('atl_lock').onchange=()=>{atlEnt(sel).lock=$a('atl_lock').checked;atlSave();draw();};
 $a('atl_auto').onclick=()=>{
  const rs=atlRects().map(q=>({id:q.id,x:q.x,y:q.y,w:q.w,h:q.h,lock:q.lock}));
  const free=rs.filter(q=>!q.lock).sort((a,b)=>b.h-a.h||b.w-a.w),rowW=Math.max(1024,...rs.map(q=>4*q.w));
  let x=0,y=0,rh=0;
  free.forEach(q=>{const bw=4*q.w;if(x>0&&x+bw>rowW){x=0;y+=rh;rh=0;}q.x=x;q.y=y;x+=bw;rh=Math.max(rh,q.h);});
  if(atlResolve(rs,null)){tmsg='Auto susun gagal: terlalu besar untuk atlas.';syncUI();return;}
  rs.forEach(q=>{const e=atlEnt(q.id);e.x=q.x;e.y=q.y;});commit(sel);
 };
 $a('atl_rst').onclick=()=>{ATL={};commit(sel);};
 pn.querySelectorAll('[data-z]').forEach(bt=>{bt.onclick=()=>{Z=+bt.dataset.z;syncUI();};});
 $a('atl_x').onclick=()=>{pn.hidden=true;};
 $a('atl_open').onclick=()=>{
  pn.hidden=!pn.hidden;
  if(!pn.hidden){ATLB=ATLC;mkOff();if(!C.MATS[sel])sel=C.MID[0];setView(pend||ATLC||atlLayout());syncUI();draw();}
 };
 document.addEventListener('change',e=>{const id=e.target&&e.target.id;if(!pn.hidden&&(id==='exp_texres'||id==='sn'||id==='exp_texauto'))syncUI();});
 window.__atlNeedPx=()=>{
  const L=ATLC||atlLayout(),used=new Set([C.gen.top]);
  for(let q=0;q<C.paintD.length;q+=4){if(C.paintD[q]>0&&C.paintD[q+1]>0&&C.MID[C.paintD[q]-1])used.add(C.MID[C.paintD[q]-1]);if(C.paintD[q]>0&&C.paintD[q+3]>0&&C.MID[C.paintD[q+3]-1])used.add(C.MID[C.paintD[q+3]-1]);}
  [...used].forEach(id=>{const sd=C.gen.sideOf[id];if(sd)used.add(sd);});
  let m=0;used.forEach(id=>{const q=L.r[id];if(q)m=Math.max(m,Math.max(q.w,q.h)/(C.gen.zoom[id]||1));});
  const need=m*C.N,px=[512,1024,2048,4096].find(o=>o>=need)||4096;
  return {need,px,capped:need>4096};
 };
 window.__atlRefresh=()=>{pend=null;if(pn.hidden)return;ATLB=ATLC;mkOff();if(!C.MATS[sel])sel=C.MID[0];setView(ATLC);syncUI();draw();};
};

return {startViewer,atlLayout,atlRsz,rrAt,atlSave,
 get ATLC(){return ATLC;},set ATLC(v){ATLC=v;},
 get ATL(){return ATL;},set ATL(v){ATL=v;}};
}
};
})();

// ----- ATLAS OBJEK TEMPLATE: modul bank.js (atlas BERSAMA semua model template). Didaftarkan objtemplate.js lewat R.d['./bank.js']=Atlas.bankModule -----
window.Atlas.bankModule=function(module,exports,require){
// bank.js - atlas BERSAMA untuk semua model template. Tekstur yang sama (preset+warna+detail+ukuran px) = satu entri, dipakai ulang.
'use strict';
const core = require('./core.js');
const { jround } = require('./pyutil.js');
const SKIP = ['ppm', 'max_size', 'pad', '_name', '_spec'];
const strip = P => { const o = {}; for (const k of Object.keys(P)) if (!SKIP.includes(k)) o[k] = P[k]; return o; };
const sortKeys = (k, v) => (v && typeof v === 'object' && !Array.isArray(v)) ? Object.keys(v).sort().reduce((o, kk) => (o[kk] = v[kk], o), {}) : v;
const keyOf = P => JSON.stringify(strip(P), sortKeys);
function describe(P) {
  const n = Math.max(1, Math.trunc(P.ncolors || 1)), cols = [P.c1, P.c2, P.c3].slice(0, n).map(core.hexc);
  const out = ['warna ' + cols.join('/')];
  if (+P.cell_w > 0 || +P.cell_h > 0) out.push('sel ' + (+P.cell_w || 'auto') + 'x' + (+P.cell_h || 'auto') + ' m');
  if (P.bentuk && P.bentuk !== 'off') out.push('bentuk ' + P.bentuk);
  if (P.jerami) out.push(P.jerami === 2 ? 'jerami tembus' : 'jerami');
  if (P.base_image) out.push('gambar ' + String(P.base_image).split(/[\\/]/).pop());
  if (P.use_bercak) out.push('bercak'); if (P.use_bulat) out.push('bulat'); if (P.use_kotor) out.push('kotor'); if (+P.stoch) out.push('stochastic'); if (P.bevel_shade) out.push('sisi gelap ' + core.hexc(P.bevel_shade)); if (P.bevel_color) out.push('tepi bevel ' + core.hexc(P.bevel_color)); if (P.bevel_dark != null && +P.bevel_dark < 1) out.push('gelap bevel ' + (+P.bevel_dark).toFixed(2));
  return out.join(', ');
}
// stochastic (anti-ulang), di-bake ke piksel: pola dipecah per sel acak lalu dicampur halus. Tiap sel mengambil potongan acak
// dari dalam bidang itu sendiri (dipantulkan supaya tanpa sambungan). Hasilnya masuk atlas, jadi ikut ter-export.
function stochBake(src, w, h, cellPx, sharp, seed) {
  const out = new Uint8ClampedArray(src.length), cx = Math.max(1, w / cellPx), cy = Math.max(1, h / cellPx);
  const nx = Math.ceil(cx) + 3, ny = Math.ceil(cy) + 3, H = new Float32Array(nx * ny * 4);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (let k = 0; k < 4; k++) {
    const s = Math.sin((i - 1 + seed * 17.13) * (37 + k * 11.7) + (j - 1 + seed * 7.31) * (17 + k * 13.3) + k * 5.1) * 43758.5453;
    H[(j * nx + i) * 4 + k] = s - Math.floor(s);
  }
  const mir = q => { q -= 2 * Math.floor(q / 2); return 1 - Math.abs(1 - q); };
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h, gy = v * cy, py = Math.floor(gy), fy = gy - py;
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w, gx = u * cx, px = Math.floor(gx), fx = gx - px;
      let r = 0, g = 0, b = 0, a = 0, wt = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const o = ((py + j + 1) * nx + (px + i + 1)) * 4, rx = i - fx + H[o], ry = j - fy + H[o + 1];
        const wg = Math.exp(-sharp * (rx * rx + ry * ry));
        const sx = Math.min(w - 1, Math.floor(mir(u + H[o + 2] * 2) * w)), sy = Math.min(h - 1, Math.floor(mir(v + H[o + 3] * 2) * h)), k = (sy * w + sx) * 4;
        r += wg * src[k]; g += wg * src[k + 1]; b += wg * src[k + 2]; a += wg * src[k + 3]; wt += wg;
      }
      const d = (y * w + x) * 4;
      out[d] = r / wt; out[d + 1] = g / wt; out[d + 2] = b / wt; out[d + 3] = a / wt;
    }
  }
  return out;
}
class Bank {
  constructor() { this.T = null; this.styler = null; this.ppm = 32; this.pad = 2; this.maxSize = 2048; this.clear(); }
  clear() { this.textures = new Map(); this.byName = new Map(); this.entries = new Map(); this.byId = new Map(); this._id = 0; this.AW = 0; this.AH = 0; this.pixels = null; this.hasAlpha = false; this._newE = []; this._newT = []; }
  setTexturer(t) { this.T = t; }
  uniqueName(base) { let n = base, i = 1; while (this.byName.has(n)) n = base + '_' + (++i); return n; }
  get(name) { const t = this.byName.get(name); return t ? Object.assign({}, JSON.parse(JSON.stringify(t.base)), { _name: t.name }) : null; }
  names() { return [...this.byName.keys()]; }
  library() { return [...this.textures.values()].map(t => ({ name: t.name, desc: t.desc, tex: t })); }
  ensure(P, pw, ph) {
    if (pw > this.maxSize || ph > this.maxSize) throw new Error(`Satu bidang berukuran ${pw}x${ph}px, melebihi atlas ${this.maxSize}px. Turunkan ppm atau perkecil bagian itu.`);
    const sp = JSON.parse(JSON.stringify(strip(P))), tk = keyOf(P);
    let tex = this.textures.get(tk);
    if (tex && !tex.src && P._spec) tex.src = JSON.parse(JSON.stringify(P._spec));
    if (!tex) {
      const name = this.uniqueName(String(P._name || 'tekstur').replace(/[^A-Za-z0-9_\-]/g, '_'));
      // base = parameter asli dari JSON (identitas tekstur), P = yang benar-benar digambar
      tex = { key: tk, name, base: sp, P: sp, desc: '', entries: new Set(), src: P._spec ? JSON.parse(JSON.stringify(P._spec)) : null };
      if (this.styler) tex.P = this.styler(tex);
      tex.desc = describe(tex.P);
      this.textures.set(tk, tex); this.byName.set(name, tex); this._newT.push(tex);
    }
    const ek = tk + '|' + pw + 'x' + ph;
    let e = this.entries.get(ek);
    if (!e) {
      e = this._draw(tex, pw, ph); e.pw = pw; e.ph = ph; e.ppm = this.ppm; e.id = ++this._id; e.key = ek; e.tex = tex;
      this.entries.set(ek, e); this.byId.set(e.id, e); tex.entries.add(e.id); this._newE.push(e);
    }
    return e;
  }
  _draw(tex, pw, ph) {
    const ppm = this.ppm, L = pw / ppm, H = ph / ppm, Pi = Object.assign(core.clone(core.DEFAULTS), core.clone(tex.P));
    let arr, w, h;
    if (core.isSolid(Pi)) { w = pw; h = ph; arr = new Uint8ClampedArray(w * h * 4); const c = Pi.c1.slice(0, 3).map(v => Math.round(v * 255)).concat([255]); for (let i = 0; i < w * h; i++) arr.set(c, i * 4); }
    else { const im = this.T.texturer(core.buildTileSpec(Pi, L, H, ppm, 0)).image; w = im.w; h = im.h; arr = new Uint8ClampedArray(im.data); }
    core.applyStains(arr, Pi, L, H, Math.trunc(Pi.seed), w, h);
    if (+Pi.stoch && !core.isSolid(Pi)) arr = stochBake(arr, w, h, Math.max(4, (+Pi.stoch_cell || 0.5) * ppm), +Pi.stoch_sharp || 5, Math.trunc(Pi.seed) || 1);
    const alpha = core.isAlphaTex(Pi);
    if (Math.trunc(Pi.jerami || 0) !== 2) for (let i = 0; i < w * h; i++) arr[i * 4 + 3] = 255;
    core.applyBentuk(arr, w, h, Pi);
    return { w, h, arr, alpha };
  }
  // gambar ulang tekstur yang setelannya berubah. id entri tetap, jadi model di scene tidak perlu dibangun ulang.
  restyle(force) {
    const same = (a, b) => JSON.stringify(a, sortKeys) === JSON.stringify(b, sortKeys);
    const todo = [];
    for (const t of this.textures.values()) { const P = this.styler ? this.styler(t) : t.base; if (force ? !!P.base_image : !same(P, t.P)) todo.push([t, P]); }
    if (!todo.length) return 0;
    const oldT = todo.map(([t]) => [t, t.P, t.desc]), oldE = [...this.entries.values()].map(e => [e, e.w, e.h, e.arr, e.alpha]), ppm = this.ppm;
    try {
      for (const [t, P] of todo) {
        t.P = P; t.desc = describe(P);
        for (const id of t.entries) { const e = this.byId.get(id); this.ppm = e.ppm; Object.assign(e, this._draw(t, e.pw, e.ph)); }
      }
      this.repack();
    } catch (err) {
      for (const [t, P, desc] of oldT) { t.P = P; t.desc = desc; }
      for (const [e, w, h, arr, alpha] of oldE) Object.assign(e, { w, h, arr, alpha });
      throw err;
    } finally { this.ppm = ppm; }
    return todo.length;
  }
  rollback() {
    for (const e of this._newE) { this.entries.delete(e.key); this.byId.delete(e.id); if (e.tex) e.tex.entries.delete(e.id); }
    for (const t of this._newT) { this.textures.delete(t.key); this.byName.delete(t.name); }
    this._newE = []; this._newT = [];
  }
  commit() {
    if (!this._newE.length) { this._newT = []; return false; }
    try { this.repack(); } catch (e) { this.rollback(); throw e; }
    this._newE = []; this._newT = []; return true;
  }
  repack() {
    const ents = [...this.entries.values()], pad = this.pad, max = this.maxSize;
    if (!ents.length) { this.AW = this.AH = 0; this.pixels = null; this.hasAlpha = false; return; }
    const rects = ents.map(e => [0, 0, e.w + 2 * pad, e.h + 2 * pad]);
    const area = rects.reduce((s, r) => s + r[2] * r[3], 0);
    let AW = Math.max(...rects.map(r => r[2])); AW = Math.max(AW, Math.ceil(Math.sqrt(area) * 1.1));
    const fail = (aw, ah) => new Error(`Atlas bersama tidak muat di ${max}px (butuh sekitar ${aw}x${ah}). Turunkan ppm atau buang tekstur yang tak terpakai (Atlas > Object).`);
    if (AW > max) throw fail(AW, '?');
    const order = rects.map((_, i) => i).sort((a, b) => rects[b][3] - rects[a][3]);
    let AH;
    for (;;) {
      let x = 0, y = 0, sh = 0;
      for (const i of order) { const r = rects[i]; if (x + r[2] > AW) { x = 0; y += sh; sh = 0; } r[0] = x; r[1] = y; x += r[2]; sh = Math.max(sh, r[3]); }
      AH = y + sh;
      if (AH <= max) break;
      if (AW >= max) throw fail(AW, AH);
      AW = Math.min(max, Math.ceil(AW * 1.2));
    }
    const px = new Uint8ClampedArray(AW * AH * 4);
    for (let i = 0; i < AW * AH; i++) { px[i * 4] = 128; px[i * 4 + 1] = 128; px[i * 4 + 2] = 128; px[i * 4 + 3] = 255; }
    ents.forEach((e, k) => {
      const r = rects[k];
      for (let y = 0; y < r[3]; y++) for (let x = 0; x < r[2]; x++) {
        const sx = Math.min(e.w - 1, Math.max(0, x - pad)), sy = Math.min(e.h - 1, Math.max(0, y - pad));
        const so = (sy * e.w + sx) * 4, d = ((r[1] + y) * AW + r[0] + x) * 4;
        px[d] = e.arr[so]; px[d + 1] = e.arr[so + 1]; px[d + 2] = e.arr[so + 2]; px[d + 3] = e.arr[so + 3];
      }
      e.cx = r[0] + pad; e.cy = r[1] + pad;
    });
    this.AW = AW; this.AH = AH; this.pixels = px; this.hasAlpha = ents.some(e => e.alpha);
  }
  uv(id, u, v) { const e = this.byId.get(id); return [(e.cx + u * e.w) / this.AW, 1 - (e.cy + (1 - v) * e.h) / this.AH]; }
  // buang entri yang id-nya tidak ada di `usedIds`; return jumlah entri dibuang (atlas di-repack kalau ada)
  prune(usedIds) {
    let n = 0;
    for (const e of [...this.entries.values()]) if (!usedIds.has(e.id)) { this.entries.delete(e.key); this.byId.delete(e.id); e.tex.entries.delete(e.id); n++; }
    for (const t of [...this.textures.values()]) if (!t.entries.size) { this.textures.delete(t.key); this.byName.delete(t.name); }
    if (n) this.repack();
    return n;
  }
}
// pecah mesh hasil template.build jadi bidang UV, daftarkan ke bank, kembalikan sudut per muka [id, u, v]
function mapResult(bank, res, makeIslands) {
  bank.ppm = Math.max(4, +res.base_P.ppm || 32);
  const n = res.mesh.f.length, ids = Array.from({ length: n }, (_, i) => i), cosLim = Math.cos(res.island_angle * Math.PI / 180);
  const { islands, pts } = makeIslands(res.mesh, ids, res.face_group, cosLim);
  const corners = new Array(n), used = new Set();
  for (const isl of islands) {
    const nsum = [0, 0, 0], all = [];
    for (const fi of isl) { const nf = core.newell(pts.get(fi)); for (let k = 0; k < 3; k++) nsum[k] += nf[k]; for (const p of pts.get(fi)) all.push(p); }
    const fr = core.makeFrame(nsum, all), P = res.groups[res.face_group[isl[0]]];
    const e = bank.ensure(P, Math.max(2, jround(fr.L * bank.ppm)), Math.max(2, jround(fr.H * bank.ppm)));
    used.add(e.id);
    for (const fi of isl) corners[fi] = pts.get(fi).map(p => { const [u, v] = core.frameUV(fr, p); return [e.id, u, v]; });
  }
  return { corners, used: [...used], islands: islands.length };
}
module.exports = { Bank, mapResult };

};

// ----- ATLAS OBJEK TEMPLATE: UI tab "Object" dan "Preset" di panel Atlas (daftar tekstur bersama + setelan preset) -----
// Dipindah dari objtemplate.js tanpa mengubah fitur. C = penghubung ke objek template (bank, OV, fungsi bantu); getter supaya selalu nilai terbaru.
// Mengembalikan {openObjTab, refreshBankUI, setNote}. objtemplate.js memanggil refreshBankUI() sesudah ini.
window.Atlas.objectTab=function(C){
  const $ = id => document.getElementById(id);
  const panel = $('atl_panel');
  let tab = 'mat', hl = null, objBox = null, matBox = null, preBox = null, prevCv = null;
  function setTab(t) {
    tab = t; if (!matBox) return;
    matBox.hidden = t !== 'mat'; objBox.hidden = t !== 'obj'; preBox.hidden = t !== 'pre';
    panel.querySelectorAll('.atl_tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    if (t !== 'mat') refreshBankUI();
  }
  function openObjTab() { if (!panel) return; if (panel.hidden) { const b = $('atl_open'); if (b) b.click(); } panel.hidden = false; setTab('obj'); }
  function setupAtlasTab() {
    const css = document.createElement('style');
    css.textContent = '.atl_tabs button.on{background:var(--text);color:var(--panel)}#atl_tab_mat[hidden],#atl_tab_obj[hidden],#atl_tab_pre[hidden]{display:none}' +
      '#atl_obj_prev{width:100%;height:auto;display:block;border:1px solid var(--line);border-radius:6px;image-rendering:pixelated;background:repeating-conic-gradient(#8884 0 25%,#0000 0 50%) 0 0/12px 12px}' +
      '.tb_row{display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line)}.tb_row canvas{width:44px;height:44px;flex:none;border:1px solid var(--line);border-radius:4px;image-rendering:pixelated;object-fit:contain;background:repeating-conic-gradient(#8884 0 25%,#0000 0 50%) 0 0/8px 8px}' +
      '.tb_row .tb_i{flex:1;min-width:0;line-height:1.35}.tb_row b{font:600 12px monospace;word-break:break-all}.tb_row small{display:block;opacity:.8}.tb_row .tb_u0{color:#c68a00}' +
      '.tb_row button{min-height:0;padding:4px 8px;font-size:11px}' +
      '#atl_tab_pre select{min-width:0}#atl_tab_pre details{border-bottom:1px solid var(--line);padding:4px 0}#atl_tab_pre summary{cursor:pointer;font-weight:600}' +
      '.tp_f{display:flex;gap:6px;align-items:center;margin:4px 0}.tp_f>input[type=checkbox]{flex:none;margin:0}.tp_f>span{width:150px;flex:none}' +
      '.tp_f.off>span,.tp_f.off>.tp_c{opacity:.6}.tp_f .tp_c{flex:1;min-width:0}.tp_f input[type=color].tp_c{flex:none;width:52px;height:26px;padding:0}' +
      '.tp_f small{flex:none;min-width:38px;opacity:.75}' +
      '.tp_th{display:flex;gap:8px;flex-wrap:wrap;max-height:150px;overflow:auto}.tp_th figure{margin:0;width:96px}.tp_th canvas{width:96px;height:72px;object-fit:contain;image-rendering:pixelated;border:1px solid var(--line);border-radius:4px}' +
      '.tp_th figcaption{font:10px monospace;word-break:break-all}';
    document.head.appendChild(css);
    const head = panel.querySelector('.atl_h');
    matBox = document.createElement('div'); matBox.id = 'atl_tab_mat';
    [...panel.children].filter(c => c !== head).forEach(c => matBox.appendChild(c));
    const tabs = document.createElement('div'); tabs.className = 'atl_row atl_tabs';
    tabs.innerHTML = '<button type="button" data-t="mat" class="on">Bahan</button><button type="button" data-t="obj" title="Daftar tekstur bersama untuk model Template (tab Object)">Object</button><button type="button" data-t="pre" title="Ubah tekstur model Template per preset atau per tekstur">Preset</button>';
    objBox = document.createElement('div'); objBox.id = 'atl_tab_obj'; objBox.hidden = true;
    preBox = document.createElement('div'); preBox.id = 'atl_tab_pre'; preBox.hidden = true;
    panel.append(tabs, matBox, objBox, preBox);
    tabs.onclick = e => { const b = e.target.closest('button[data-t]'); if (b) setTab(b.dataset.t); };
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel'].forEach(ev => [objBox, preBox].forEach(b => b.addEventListener(ev, e => e.stopPropagation())));
    const ob = $('atl_open'); if (ob) ob.addEventListener('click', () => setTimeout(() => { if (!panel.hidden && tab !== 'mat') refreshBankUI(); }, 0));
  }
  function thumbOf(t) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 44;
    const id = [...t.entries][0], e = id != null ? C.bank.byId.get(id) : null;
    if (e && C.atlasCv && e.cx != null) {
      const c = cv.getContext('2d'), k = Math.min(44 / e.w, 44 / e.h, 1), w = Math.max(1, Math.round(e.w * k)), h = Math.max(1, Math.round(e.h * k));
      c.imageSmoothingEnabled = false; c.drawImage(C.atlasCv, e.cx, e.cy, e.w, e.h, (44 - w) >> 1, (44 - h) >> 1, w, h);
    }
    return cv;
  }
  function drawPrev() {
    if (!prevCv) return;
    if (!C.atlasCv) { prevCv.width = 8; prevCv.height = 8; prevCv.style.display = 'none'; return; }
    prevCv.style.display = ''; prevCv.width = C.bank.AW; prevCv.height = C.bank.AH;
    const c = prevCv.getContext('2d'); c.clearRect(0, 0, C.bank.AW, C.bank.AH); c.drawImage(C.atlasCv, 0, 0);
    if (hl && C.bank.byName.has(hl)) {
      c.lineWidth = Math.max(2, C.bank.AW / 200); c.strokeStyle = '#ff2d7a';
      for (const id of C.bank.byName.get(hl).entries) { const e = C.bank.byId.get(id); if (e) c.strokeRect(e.cx - 1, e.cy - 1, e.w + 2, e.h + 2); }
    }
  }
  // ---------- tab "Preset" ----------
  const YN = [[false, 'Tidak'], [true, 'Ya']];
  const GROUPS = [
    ['Warna', [['ncolors', 'Jumlah warna', 'sel', [[1, '1'], [2, '2'], [3, '3']]], ['c1', 'Warna 1', 'col'], ['c2', 'Warna 2', 'col'], ['c3', 'Warna 3', 'col'], ['gap_color', 'Warna celah', 'col']]],
    ['Gambar', [['base_image', 'Gambar dasar', 'sel', C.IMGOPTS], ['base_scale', 'Ulang tiap (m)', 'rng', 0.05, 8, 0.05], ['base_blend', 'Campuran', 'sel', [['multiply', 'Kali warna sel'], ['mix', 'Ganti warna sel']]], ['base_amount', 'Kekuatan', 'rng', 0, 1, 0.01]]],
    ['Sel', [['rows', 'Baris', 'num', 1, 64, 1], ['cols', 'Kolom', 'num', 1, 64, 1], ['cell_w', 'Lebar sel m (0=Kolom)', 'num', 0, 200, 0.01], ['cell_h', 'Tinggi sel m (0=Baris)', 'num', 0, 200, 0.01],
      ['gap', 'Celah', 'rng', 0, 0.3, 0.001], ['mode', 'Mode', 'sel', [['acak', 'Acak'], ['catur', 'Catur'], ['baris', 'Baris'], ['kolom', 'Kolom']]], ['bevel', 'Bevel', 'rng', 0, 1, 0.01], ['bevel_lv', 'Level bevel', 'sel', [[1, '1'], [2, '2'], [3, '3']]], ['bevel_color', 'Warna tepi bevel', 'col'], ['bevel_dark', 'Gelap bevel', 'rng', 0, 1, 0.01], ['bevel_shade', 'Warna sisi gelap', 'col'],
      ['irregular', 'Tak beraturan', 'rng', 0, 0.9, 0.01], ['rusak', 'Rusak', 'rng', 0, 1, 0.01], ['tambal', 'Tambal', 'rng', 0, 1, 0.01], ['stagger', 'Selang-seling', 'sel', [[0, 'Tidak'], [1, 'Ya']]], ['seed', 'Seed', 'num', 0, 99999, 1]]],
    ['Bentuk', [['bentuk', 'Siluet kartu', 'sel', [['off', 'Mati'], ['bulat', 'Bulat'], ['daun', 'Daun'], ['tetes', 'Tetes'], ['kelopak', 'Kelopak'], ['bintang', 'Bintang']]]]],
    ['Kuas', [['brush', 'Gaya', 'sel', [['off', 'Mati'], ['halus', 'Halus'], ['kasar', 'Kasar']]], ['brush_strength', 'Kekuatan', 'rng', 0, 1.5, 0.01]]],
    ['Bercak', [['use_bercak', 'Aktif', 'sel', YN], ['bercak_color', 'Warna', 'col'], ['bercak_cover', 'Cakupan', 'rng', 0, 1, 0.01], ['bercak_scale', 'Ukuran', 'rng', 0.05, 4, 0.01], ['bercak_soft', 'Kelembutan', 'rng', 0, 1, 0.01], ['bercak_opacity', 'Opasitas', 'rng', 0, 1, 0.01], ['bercak_blend', 'Campuran', 'sel', [['multiply', 'Multiply'], ['mix', 'Mix']]]]],
    ['Bulat', [['use_bulat', 'Aktif', 'sel', YN], ['bulat_color', 'Warna', 'col'], ['bulat_count', 'Jumlah', 'rng', 0, 60, 1], ['bulat_size', 'Ukuran', 'rng', 0.005, 0.3, 0.001], ['bulat_soft', 'Kelembutan', 'rng', 0, 1, 0.01], ['bulat_opacity', 'Opasitas', 'rng', 0, 1, 0.01]]],
    ['Kotor bawah', [['use_kotor', 'Aktif', 'sel', YN], ['kotor_color', 'Warna', 'col'], ['kotor_height', 'Tinggi', 'rng', 0.02, 1, 0.01], ['kotor_opacity', 'Opasitas', 'rng', 0, 1, 0.01]]],
    ['Stochastic', [['stoch', 'Stochastic (anti-ulang)', 'sel', YN], ['stoch_cell', 'Ukuran sel (m)', 'rng', 0.05, 4, 0.05], ['stoch_sharp', 'Ketajaman campur', 'rng', 1, 15, 0.5]]]
  ];
  let pMode = 'preset', pPreset = 'genteng', pTex = '', pNote = '', pBad = false;
  const pOpen = new Set(['Warna', 'Gambar', 'Sel', 'Kuas', 'Stochastic']);
  const toHex = c => C.CORE.hexc(c);
  const toRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  // nilai awal sebuah preset (dipakai kalau belum ada tekstur yang memakainya)
  function presetDefaults(name) {
    const pre = C.PR.getPreset(name), pp = Object.assign({}, pre.p), vary = pp.vary || 0, shadeF = 'gap_shade' in pp ? pp.gap_shade : 0.45;
    delete pp.vary; delete pp.gap_shade;
    const P = Object.assign(C.CORE.clone(C.CORE.DEFAULTS), C.CORE.clone(pp));
    const slots = C.PR.expandColors(pre.colors.map(c => C.PR.hexToRgb(c)), vary);
    P.ncolors = slots.length;
    for (let i = 0; i < 3; i++) P['c' + (i + 1)] = slots[Math.min(i, slots.length - 1)];
    P.gap_color = C.PR.shade(slots[0], shadeF);
    return P;
  }
  function changeOV(fn) {
    const backup = JSON.stringify(C.OV);
    try {
      fn();
      for (const k of ['preset', 'tex']) for (const id of Object.keys(C.OV[k])) if (!Object.keys(C.OV[k][id]).length) delete C.OV[k][id];
      const n = C.bank.restyle();
      if (n) { C.syncAtlas(); C.refreshAll(); }
      pBad = !C.saveOV();
      pNote = n + ' tekstur digambar ulang.' + (pBad ? ' Browser menolak menyimpan, setelan hilang saat halaman dimuat ulang.' : '');
    } catch (e) { console.error(e); C.OV = JSON.parse(backup); pBad = true; pNote = 'Gagal, perubahan dibatalkan: ' + (e && e.message || e); }
    refreshBankUI();
  }
  function bigThumb(t) {
    const cv = document.createElement('canvas');
    let e = null; for (const id of t.entries) { const x = C.bank.byId.get(id); if (x && (!e || x.w * x.h > e.w * e.h)) e = x; }
    if (e && C.atlasCv && e.cx != null) { cv.width = e.w; cv.height = e.h; cv.getContext('2d').drawImage(C.atlasCv, e.cx, e.cy, e.w, e.h, 0, 0, e.w, e.h); }
    return cv;
  }
  function fieldRow(f, list, ref, ov, put) {
    const [key, label, type] = f, on = key in ov;
    const STD = { stoch: false, stoch_cell: 0.5, stoch_sharp: 5, bevel_dark: 1 };   // nilai bawaan field yang tidak ada di core.DEFAULTS
    const rv = o => (o[key] !== undefined ? o[key] : (key === 'bevel_color' ? o.gap_color : key === 'bevel_shade' ? C.PR.shade(o.c1, 0.6) : STD[key]));   // warna tepi bevel bawaan = warna celah
    const val = on ? ov[key] : rv(ref);
    const mixed = !on && list.some(t => JSON.stringify(rv(t.P)) !== JSON.stringify(rv(ref)));
    const row = document.createElement('div'); row.className = 'tp_f' + (on ? '' : ' off');
    const ck = document.createElement('input'); ck.type = 'checkbox'; ck.checked = on; ck.title = 'Centang = timpa nilai ini';
    const lb = document.createElement('span'); lb.textContent = label;
    let inp; const note = document.createElement('small');
    if (type === 'sel') {
      inp = document.createElement('select');
      f[3].forEach(([v, t], i) => { const o = document.createElement('option'); o.value = i; o.textContent = t; o.selected = v === val || (typeof v === 'boolean' && v === !!val); inp.appendChild(o); });
    } else {
      inp = document.createElement('input');
      if (type === 'col') { inp.type = 'color'; inp.value = toHex(val); }
      else { inp.type = type === 'rng' ? 'range' : 'number'; inp.min = f[3]; inp.max = f[4]; inp.step = f[5]; inp.value = val; }
    }
    inp.className = 'tp_c';
    const read = () => {
      if (type === 'sel') return f[3][+inp.value][0];
      if (type === 'col') return toRgb(inp.value);
      const n = parseFloat(inp.value); if (!Number.isFinite(n)) return null;
      return Math.min(f[4], Math.max(f[3], f[5] === 1 ? Math.round(n) : n));
    };
    const showVal = () => { note.textContent = mixed && inp.dataset.touched !== '1' ? 'beda-beda' : (type === 'rng' ? String(+(+inp.value).toFixed(3)) : ''); };
    inp.oninput = () => { inp.dataset.touched = '1'; showVal(); };
    inp.onchange = async () => { const v = read(); if (v === null) return; if (key === 'base_image' && v) await C.ensureImage(v); changeOV(() => put(key, v)); };
    ck.onchange = async () => { const v = ck.checked ? read() : undefined; if (v === null) return; if (key === 'base_image' && v) await C.ensureImage(v); changeOV(() => put(key, v)); };
    showVal(); row.append(ck, lb, inp, note);
    return row;
  }
  function renderPreset() {
    if (!preBox || preBox.hidden || !panel || panel.hidden) return;
    const keep = panel.scrollTop, all = [...C.bank.textures.values()];
    C.syncImgOpts();
    preBox.innerHTML = '';
    const top = document.createElement('div'); top.className = 'atl_row atl_tabs';
    [['preset', 'Per preset'], ['tex', 'Per tekstur']].forEach(([m, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; if (pMode === m) b.className = 'on'; b.onclick = () => { pMode = m; pNote = ''; renderPreset(); }; top.appendChild(b); });
    const pick = document.createElement('select'); pick.style.flex = '1'; top.appendChild(pick); preBox.appendChild(top);
    const addOpt = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; pick.appendChild(o); };
    let list, ref, id;
    if (pMode === 'preset') {
      const count = n => all.filter(t => C.presetOf(t) === n).length;
      C.PR.presetNames().sort((a, b) => (count(b) > 0) - (count(a) > 0)).forEach(n => addOpt(n, n + (count(n) ? ' (' + count(n) + ' tekstur)' : '') + (C.OV.preset[n] ? ' *' : '')));
      pick.value = pPreset; id = pPreset;
      list = all.filter(t => C.presetOf(t) === pPreset);
      ref = list.length ? list[0].P : presetDefaults(pPreset);
    } else {
      if (!C.bank.byName.has(pTex)) pTex = all.length ? all[0].name : '';
      all.forEach(t => addOpt(t.name, t.name + ' [' + C.presetOf(t) + ']' + (C.OV.tex[t.key] ? ' *' : '')));
      pick.value = pTex;
      const t = C.bank.byName.get(pTex);
      if (!t) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = 'Belum ada tekstur. Bangun model dari template dulu.'; preBox.appendChild(p); return; }
      id = t.key; list = [t]; ref = t.P;
    }
    pick.onchange = () => { if (pMode === 'preset') pPreset = pick.value; else pTex = pick.value; pNote = ''; renderPreset(); };

    const th = document.createElement('div'); th.className = 'tp_th atl_row';
    list.forEach(t => { const fg = document.createElement('figure'), cap = document.createElement('figcaption'); cap.textContent = t.name + (C.OV.tex[t.key] ? ' *' : ''); fg.append(bigThumb(t), cap); th.appendChild(fg); });
    preBox.appendChild(th);
    const info = document.createElement('p'); info.className = 'hint';
    const own = pMode === 'preset' ? list.filter(t => C.OV.tex[t.key]).length : 0;
    info.textContent = 'Centang field untuk menimpa nilai dari JSON; yang tidak dicentang tetap ikut JSON.' +
      (pMode === 'preset' && !list.length ? ' Belum ada model yang memakai preset ini; setelan berlaku saat dibangun.' : '') +
      (own ? ' ' + own + ' tekstur punya setelan sendiri (*), itu yang menang.' : '');
    preBox.appendChild(info);

    const store = C.OV[pMode], cur = store[id] || {};
    const put = (key, v) => { const o = Object.assign({}, C.OV[pMode][id]); if (v === undefined) delete o[key]; else o[key] = v; C.OV[pMode][id] = o; };
    for (const [title, fields] of GROUPS) {
      const d = document.createElement('details'), sm = document.createElement('summary'), n = fields.filter(f => f[0] in cur).length;
      sm.textContent = title + (n ? ' (' + n + ' diubah)' : ''); d.appendChild(sm); d.open = pOpen.has(title);
      sm.onclick = () => { if (d.open) pOpen.delete(title); else pOpen.add(title); };
      fields.forEach(f => d.appendChild(fieldRow(f, list, ref, cur, put)));
      preBox.appendChild(d);
    }
    const act = document.createElement('div'); act.className = 'atl_row';
    const r1 = document.createElement('button'); r1.type = 'button'; r1.textContent = pMode === 'preset' ? 'Reset preset ini' : 'Reset tekstur ini'; r1.disabled = !store[id];
    r1.onclick = () => changeOV(() => { delete C.OV[pMode][id]; });
    const r2 = document.createElement('button'); r2.type = 'button'; r2.textContent = 'Reset semua'; r2.disabled = !Object.keys(C.OV.preset).length && !Object.keys(C.OV.tex).length;
    r2.onclick = async () => { if (await C.yesNo('Hapus semua setelan preset dan tekstur?')) changeOV(() => { C.OV = { preset: {}, tex: {} }; }); };
    act.append(r1, r2); preBox.appendChild(act);
    const fsNote = document.createElement('p'); fsNote.className = 'hint'; fsNote.textContent = C.folderStatus(); preBox.appendChild(fsNote);
    const act2 = document.createElement('div'); act2.className = 'atl_row';
    const s1 = document.createElement('button'); s1.type = 'button'; s1.textContent = 'Pilih folder gambar…'; s1.title = 'Pilih folder sekali; Chrome mengingatnya antar sesi';
    s1.onclick = async () => { const r = await C.chooseFolder(); if (r === null) return; pNote = r.err ? r.err : 'Folder "' + C.FOLDER.handle.name + '": ' + r.n + ' gambar.'; pBad = !!r.err; refreshBankUI(); };
    const s2 = document.createElement('button'); s2.type = 'button'; s2.textContent = 'Izinkan folder'; s2.disabled = C.FOLDER.state !== 'prompt'; s2.title = 'Beri izin baca ke folder yang sudah dipilih';
    s2.onclick = async () => { const r = await C.allowFolder(); pNote = r.err ? r.err : 'Folder "' + C.FOLDER.handle.name + '": ' + r.n + ' gambar.'; pBad = !!r.err; if (!r.err) { const b = document.getElementById('tpl_folderbar'); if (b) b.remove(); } refreshBankUI(); };
    const s3 = document.createElement('button'); s3.type = 'button'; s3.textContent = 'Muat gambar…'; s3.title = 'Pilih file gambar satu per satu (tanpa folder)'; s3.onclick = () => { C.runLoadFiles(); };
    act2.append(s1, s2, s3); preBox.appendChild(act2);
    const st = document.createElement('div'); st.className = 'hint'; st.textContent = pNote; if (pBad) st.style.color = '#e5484d'; preBox.appendChild(st);
    panel.scrollTop = keep;
  }
  function refreshBankUI() {
    const n = C.bank.textures.size, st = $('tp_bank');
    if (st) st.textContent = n ? 'Atlas bersama ' + C.bank.AW + '×' + C.bank.AH + ' px, ' + n + ' tekstur' : 'Atlas bersama masih kosong';
    renderPreset();
    if (!objBox || objBox.hidden || !panel || panel.hidden) return;
    const u = C.usage(), lib = C.bank.library(), unused = lib.filter(t => !u.byTex.has(t.name));
    objBox.innerHTML = '';
    const sum = document.createElement('div'); sum.className = 'atl_row';
    sum.innerHTML = lib.length ? '<b>' + C.bank.AW + '×' + C.bank.AH + ' px</b> · ' + (C.bank.AW * C.bank.AH * 4 / 1048576).toFixed(1) + ' MB · ' + lib.length + ' tekstur · ' + C.bank.entries.size + ' entri · ' + u.models.size + ' model di scene' : 'Belum ada tekstur. Bangun model di tab Object &gt; Template.';
    objBox.appendChild(sum);
    prevCv = document.createElement('canvas'); prevCv.id = 'atl_obj_prev'; objBox.appendChild(prevCv); drawPrev();
    const act = document.createElement('div'); act.className = 'atl_row';
    const bp = document.createElement('button'); bp.type = 'button'; bp.textContent = 'Buang tak terpakai (' + unused.length + ')'; bp.disabled = !unused.length;
    bp.onclick = () => { const k = C.bank.entries.size; C.pruneUnused(); C.say('Dibuang: ' + (k - C.bank.entries.size) + ' entri.', false); };
    const bd = document.createElement('button'); bd.type = 'button'; bd.textContent = 'Unduh atlas PNG'; bd.disabled = !C.atlasCv;
    bd.onclick = () => { const a = document.createElement('a'); a.download = 'template_atlas.png'; a.href = C.atlasCv.toDataURL('image/png'); a.click(); };
    act.append(bp, bd); objBox.appendChild(act);
    for (const t of lib) {
      const row = document.createElement('div'); row.className = 'tb_row';
      const info = document.createElement('div'); info.className = 'tb_i';
      const um = u.byTex.get(t.name);
      info.innerHTML = '<b></b><small></small><small class="' + (um ? '' : 'tb_u0') + '"></small>';
      info.children[0].textContent = t.name; info.children[1].textContent = t.desc + ' · ' + t.tex.entries.size + ' ukuran';
      info.children[2].textContent = um ? 'dipakai: ' + [...um].join(', ') : 'tidak dipakai di scene';
      const b1 = document.createElement('button'); b1.type = 'button'; b1.textContent = 'Salin =nama'; b1.title = 'Salin "=' + t.name + '" untuk dipakai di JSON';
      b1.onclick = async () => { await C.copy('=' + t.name); b1.textContent = 'Tersalin'; setTimeout(() => { b1.textContent = 'Salin =nama'; }, 1200); };
      const b2 = document.createElement('button'); b2.type = 'button'; b2.textContent = 'Sorot'; b2.onclick = () => { hl = hl === t.name ? null : t.name; drawPrev(); };
      const b4 = document.createElement('button'); b4.type = 'button'; b4.textContent = 'Edit'; b4.onclick = () => { pMode = 'tex'; pTex = t.name; pNote = ''; setTab('pre'); };
      const bx = [b4, b1, b2];
      if (!um) { const b3 = document.createElement('button'); b3.type = 'button'; b3.textContent = 'Buang'; b3.onclick = () => C.dropTexture(t.name); bx.push(b3); }
      const col = document.createElement('div'); col.style.cssText = 'display:flex;flex-direction:column;gap:3px'; bx.forEach(b => col.appendChild(b));
      row.append(thumbOf(t.tex), info, col); objBox.appendChild(row);
    }
  }
  if (panel) setupAtlasTab();
  return { openObjTab, refreshBankUI, setNote: (t, bad) => { pNote = t; pBad = !!bad; } };
};
