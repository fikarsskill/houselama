// objects.js - pasang objek lewat magic wand: preset kotak, objek template/scene, bend, preview,
// tempel ke terrain, editor preset. Muat SEBELUM skrip utama.
// OD = penghubung ke skrip utama, ME = fungsi dari mesheditor.js. Objects.js memasang sendiri sambungannya ke magic wand (lihat blok 'sambungan ke magic wand').
window.ObjectPlacer=function(OD,ME){
const {$s,S,W,chamfer,fail,hAt,lb,on,wmsg}=ME;
const {MATS,MID}=OD;
 // ----- sambungan ke magic wand (mesheditor.js tidak tahu soal objek; semua dipasang dari sini) -----
 // 1) alat wand aktif juga di tab Object (mode wand)
 ME.gates.push(()=>{const d=document.body.dataset;return d.tab==='obj'&&d.om==='wand';});
 // 2) wandAct: jalankan versi dasar, lalu tambahan khusus objek
 function wandAct(){ME.wandAct();objAct();}
 function objAct(){const v=$s('w_act').value,o=v==='obj',f=v==='flat';
  $s('w_gf').hidden=!f;
  if(o||f){$s('w_gh').hidden=true;$s('w_gs').hidden=true;}
  if(o)$s('w_go').textContent='Pasang objek';
  if(f)$s('w_go').textContent='Ratakan area + landai';
  objSyncUI(o);}
 $s('w_act').addEventListener('change',objAct);
 // 3) tombol aksi: 'obj' -> pasang objek, 'flat' -> ratakan + landai, selain itu serahkan ke bawaan
 {const baseGo=$s('w_go').onclick;$s('w_go').onclick=()=>{const v=$s('w_act').value;if(v==='obj')wandPlace();else if(v==='flat')wandFlat();else if(baseGo)baseGo();};}
 // 4) ketuk di 3D: preview objek dulu; di tab Object, klik objek lain dilepas ke seleksi biasa
 {const baseTap=window.wandTap;window.wandTap=(e,o)=>{
  if(!on()||S.panel!=='wand')return false;
  if(objTap(e))return true;
  if(o&&o!==ME.grp&&document.body.dataset.tab==='obj')return false;
  return baseTap?baseTap(e,o):false;};}
 // ----- RATAKAN + LANDAI / GELOMBANG (dulu di mesheditor.js): ratakan tanah di area wand, landai ke sekitarnya, gelombang halus makin kuat menjauhi area -----
 // flatCtx(o): o.mask = mask lain selain area wand (Uint8Array N*PPT persegi); o.pad / o.tr (meter) menimpa slider
 function flatCtx(o){o=o||{};const Wp=OD.N*OD.PPT,M=o.mask||W.mask,has=!!(M&&M.length===Wp*Wp&&(o.mask?true:W.n>0)),dOut=new Float32Array(Wp*Wp),BIG=1e9;
  for(let i=0;i<dOut.length;i++)dOut[i]=(has&&M[i])?0:BIG;if(has)chamfer(dOut,Wp,Wp);
  const pad=(o.pad===undefined?+$s('f_pad').value:o.pad)*OD.PPT,tr=Math.max(1e-3,(o.tr===undefined?+$s('f_tr').value:o.tr)*OD.PPT);
  const wt=d=>{if(d<=pad)return 1;if(d>=pad+tr)return 0;const s=1-(d-pad)/tr;return s*s*(3-2*s);};
  const at=(x,z)=>{const px=Math.min(Wp-1,Math.max(0,Math.floor((x+OD.N/2)*OD.PPT))),pz=Math.min(Wp-1,Math.max(0,Math.floor((z+OD.N/2)*OD.PPT)));return pz*Wp+px;};
  return {Wp,has,dOut,wt,at};}
 // wandFlat(o): tanpa argumen = ratakan area wand pakai slider panel Ratakan. o = {mask, H, pad, tr, quiet, label} dipakai Auto rata
 function wandFlat(o){
  o=o||{};const c=flatCtx(o);if(!c.has){if(!o.quiet)wmsg('Pilih area dulu: ketuk bahan di terrain.');return false;}
  try{const t0=performance.now(),GX=OD.F.GX,GZ=OD.F.GZ,Wg=GX.length,Hg=GZ.length,Y=OD.F.Y;let n=0,ch=0,H=o.H;const rI=o.rec?[]:null,rO=o.rec?[]:null,rS=o.rec?[]:null;
   if(H===undefined){const lv=$s('f_lv').value;let sum=0,mn=1e9,mx=-1e9;
    for(let j=0;j<Hg;j++)for(let i=0;i<Wg;i++)if(c.dOut[c.at(GX[i],GZ[j])]===0){const y=Y[j*Wg+i];sum+=y;n++;if(y<mn)mn=y;if(y>mx)mx=y;}
    if(!n){const B=W.box;H=hAt((B.x0+B.x1+1)/2/OD.PPT-OD.N/2,(B.z0+B.z1+1)/2/OD.PPT-OD.N/2);}else H=lv==='min'?mn:lv==='max'?mx:sum/n;}
   for(let j=1;j<Hg-1;j++)for(let i=1;i<Wg-1;i++){const w=c.wt(c.dOut[c.at(GX[i],GZ[j])]);if(w<=0)continue;const k=j*Wg+i;if(rI){rI.push(k);rO.push(Y[k]);}Y[k]=Y[k]*(1-w)+H*w;if(rI)rS.push(Y[k]);ch++;}
   OD.F={...OD.F};OD.geoDirty=true;OD.sculptMs=performance.now()-t0;OD.later();
   wmsg((o.label?o.label+': tanah di sekeliling diratakan di tinggi ':'Diratakan di tinggi ')+H.toFixed(2)+' m: '+ch+' titik kisi diubah.'+(!o.label&&n<4?' Sedikit titik: coba Kisi halus (level lebih tinggi).':''));
   return rI&&rI.length?{idx:Int32Array.from(rI),orig:Float32Array.from(rO),set:Float32Array.from(rS),Wg,Hg,ob:null}:true;
  }catch(err){fail(o.label||'Ratakan + landai',err);return false;}
 }
 function wandWave(){
  const amp=+$s('f_amp').value,wl=+$s('f_wl').value;if(amp<=0){wmsg('Atur tinggi gelombang dulu.');return;}
  const c=flatCtx();
  try{const t0=performance.now(),GX=OD.F.GX,GZ=OD.F.GZ,Wg=GX.length,Hg=GZ.length,Y=OD.F.Y,k2=2*Math.PI/wl;let ch=0;
   for(let j=1;j<Hg-1;j++)for(let i=1;i<Wg-1;i++){const x=GX[i],z=GZ[j],f=1-(c.has?c.wt(c.dOut[c.at(x,z)]):0);if(f<=0)continue;
    const v=(Math.sin(x*k2+1.3)+Math.sin(z*k2/1.17+.4)+Math.sin((x*.7+z*.6)*k2/.83+2.2))/3;Y[j*Wg+i]+=amp*v*f;ch++;}
   OD.F={...OD.F};OD.geoDirty=true;OD.sculptMs=performance.now()-t0;OD.later();
   wmsg('Gelombang ditambah ('+amp.toFixed(2)+' m, lebar '+wl+' m): '+ch+' titik. '+(c.has?'Area terpilih dan sekitarnya tetap rata.':'Tidak ada area terpilih: seluruh terrain bergelombang.'));
  }catch(err){fail('Gelombang',err);}
 }
 // ----- PRESET RATAKAN + LANDAI buatan sendiri (disimpan di browser) + pilihan preset per objek -----
 const FKEY='chubby_flat_presets',FMKEY='chubby_flat_map';
 const FBUILT=[{id:'house',name:'Rumah',pad:.5,tr:3,amp:.25},{id:'tree',name:'Pohon / batu',pad:.2,tr:1.5,amp:.25},{id:'field',name:'Ladang / alun-alun',pad:.3,tr:2,amp:.15}];
 let FUSER=[],FM={},fBusy=false;   // FM: kunci objek -> id preset. Kunci = id preset objek (Bata, Pagar...) atau 'n:'+nama objek dari template / scene
 try{const a=JSON.parse(localStorage.getItem(FKEY)||'[]');if(Array.isArray(a))FUSER=a.filter(p=>p&&p.id&&p.name&&isFinite(p.pad)&&isFinite(p.tr));}catch(e){}
 try{const m=JSON.parse(localStorage.getItem(FMKEY)||'{}');if(m&&typeof m==='object')FM=m;}catch(e){}
 const fSave=()=>{try{localStorage.setItem(FKEY,JSON.stringify(FUSER));localStorage.setItem(FMKEY,JSON.stringify(FM));}catch(e){}};
 const allF=()=>FBUILT.concat(FUSER),getF=id=>allF().find(p=>p.id===id);
 const libRedraw=()=>{try{if(window.__tplLib&&window.__tplLib.redraw)window.__tplLib.redraw();}catch(e){}};
 // dipakai tab Library (objtemplate.js): dropdown preset ratakan per item. Kunci = 'l:'+namafile.json
 window.__flatAPI={list:()=>allF().map(p=>({id:p.id,name:p.name})),get:k=>{const v=FM[k];return v&&getF(v)?v:'';},
  set:(k,id)=>{if(id&&getF(id))FM[k]=id;else delete FM[k];fSave();}};
 const opt=(s,v,t)=>{const o=document.createElement('option');o.value=v;o.textContent=t;s.appendChild(o);};
 const fLab=()=>{$s('f_pl').textContent='Datar tambahan: '+(+$s('f_pad').value).toFixed(2)+' m';$s('f_tl').textContent='Landai: '+(+$s('f_tr').value).toFixed(2)+' m';$s('f_al').textContent='Tinggi gelombang: '+(+$s('f_amp').value).toFixed(2)+' m';$s('f_wll').textContent='Lebar gelombang: '+$s('f_wl').value+' m';};
 const fKeyOf=id=>{if(!id)return '';if(!id.startsWith('obj:'))return id;const q=srcObjs().find(x=>'obj:'+x.uuid===id),nm=q?q.name:(WP.obj&&WP.obj.id===id?WP.obj.name:'');return nm?'n:'+nm:'';};
 // dropdown di samping "Objek" (w_pre): pilih preset ratakan untuk objek yang sedang dipilih
 function syncPF(){const s=$s('w_pf'),k=fKeyOf($s('w_pre').value);s.innerHTML='';opt(s,'','Tanpa ratakan');allF().forEach(p=>opt(s,p.id,p.name));const v=FM[k];s.value=v&&getF(v)?v:'';s.disabled=!k;}
 function fillF(sel){const s=$s('f_pre');s.innerHTML='';allF().forEach(p=>opt(s,p.id,p.name));opt(s,'custom','Manual');s.value=sel&&(sel==='custom'||getF(sel))?sel:'house';syncPF();}
 $s('f_pre').onchange=()=>{const p=getF($s('f_pre').value);if(p){$s('f_pad').value=p.pad;$s('f_tr').value=p.tr;if(p.amp!==undefined)$s('f_amp').value=p.amp;}fLab();};
 ['f_pad','f_tr','f_amp','f_wl'].forEach(id=>$s(id).addEventListener('input',()=>{if(id!=='f_wl'&&id!=='f_amp')$s('f_pre').value='custom';fLab();}));
 $s('f_psave').onclick=()=>{const nm=(prompt('Nama preset ratakan + landai:','')||'').trim();if(!nm)return;
  if(FBUILT.some(p=>p.name.toLowerCase()===nm.toLowerCase())){wmsg('Nama itu dipakai preset bawaan. Pakai nama lain.');return;}
  const pad=+$s('f_pad').value,tr=+$s('f_tr').value,amp=+$s('f_amp').value;let p=FUSER.find(q=>q.name.toLowerCase()===nm.toLowerCase());
  if(p){p.pad=pad;p.tr=tr;p.amp=amp;}else{p={id:'u'+Date.now().toString(36),name:nm,pad,tr,amp};FUSER.push(p);}
  fSave();fillF(p.id);libRedraw();wmsg('Preset ratakan "'+nm+'" tersimpan (datar '+pad.toFixed(1)+' m, landai '+tr.toFixed(2)+' m).');};
 $s('f_pdel').onclick=()=>{const id=$s('f_pre').value,p=FUSER.find(q=>q.id===id);if(!p){wmsg('Pilih preset buatanmu dulu. Preset bawaan tidak bisa dihapus.');return;}
  if(!confirm('Hapus preset ratakan "'+p.name+'"?'))return;FUSER=FUSER.filter(q=>q.id!==id);Object.keys(FM).forEach(k=>{if(FM[k]===id)delete FM[k];});fSave();fillF('house');$s('f_pre').onchange();libRedraw();wmsg('Preset ratakan dihapus.');};
 $s('w_pf').onchange=()=>{const k=fKeyOf($s('w_pre').value);if(!k)return;const v=$s('w_pf').value;if(v)FM[k]=v;else delete FM[k];fSave();
  wmsg(v?'Objek "'+k.replace(/^n:/,'')+'" memakai preset ratakan "'+getF(v).name+'" saat dipasang / digeser.':'Objek ini tanpa ratakan.');};
 $s('f_wave').onclick=wandWave;fillF('house');$s('f_pre').onchange();
 // ----- RATAKAN OTOMATIS PER OBJEK: saat dipasang (Pasang objek) atau digeser / diputar / diskala, tanah di sekelilingnya diratakan sesuai preset yang dipilih untuk objek itu -----
 // bayangan (footprint) objek di grid terrain: semua segitiga diproyeksikan ke bidang XZ, lubang di dalam (mis. pagar melingkar) diisi. minY = titik terendah objek (dasar)
 function objFootprint(ob){
  const P=OD.PPT,Wp=OD.N*P,h=OD.N/2;ob.updateMatrixWorld(true);
  const M=new Uint8Array(Wp*Wp);let minY=1e9,n=0,bx0=1e9,bz0=1e9,bx1=-1,bz1=-1;
  const mark=(x,z)=>{if(x<0||z<0||x>=Wp||z>=Wp)return;const k=z*Wp+x;if(!M[k]){M[k]=1;n++;if(x<bx0)bx0=x;if(x>bx1)bx1=x;if(z<bz0)bz0=z;if(z>bz1)bz1=z;}};
  const edge=(p,q)=>{const L=Math.hypot(q[0]-p[0],q[1]-p[1]),st=Math.max(1,Math.ceil(L*2));for(let s=0;s<=st;s++){const t=s/st;mark(Math.floor(p[0]+(q[0]-p[0])*t),Math.floor(p[1]+(q[1]-p[1])*t));}};
  const tri=(a,b,c)=>{
   edge(a,b);edge(b,c);edge(c,a);
   const d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(d)<1e-9)return;
   const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(Wp-1,Math.floor(Math.max(a[0],b[0],c[0]))),z0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),z1=Math.min(Wp-1,Math.floor(Math.max(a[1],b[1],c[1])));
   for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){const px=x+.5,pz=z+.5,l1=((b[1]-c[1])*(px-c[0])+(c[0]-b[0])*(pz-c[1]))/d,l2=((c[1]-a[1])*(px-c[0])+(a[0]-c[0])*(pz-c[1]))/d;if(l1>=0&&l2>=0&&1-l1-l2>=0)mark(x,z);}};
  const v=new THREE.Vector3();
  ob.traverse(ch=>{
   if(!ch.isMesh||!ch.geometry||(ch.userData&&ch.userData.terrain))return;
   const pos=ch.geometry.attributes.position;if(!pos)return;
   const idx=ch.geometry.index,nT=Math.floor((idx?idx.count:pos.count)/3),st=Math.max(1,Math.ceil(nT/400000)),mw=ch.matrixWorld;
   for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(mw);if(v.y<minY)minY=v.y;}
   const gp=i=>{v.fromBufferAttribute(pos,i).applyMatrix4(mw);return [(v.x+h)*P,(v.z+h)*P];};
   for(let t=0;t<nT;t+=st){const i0=idx?idx.getX(t*3):t*3,i1=idx?idx.getX(t*3+1):t*3+1,i2=idx?idx.getX(t*3+2):t*3+2;tri(gp(i0),gp(i1),gp(i2));}
  });
  if(!n||!isFinite(minY))return null;
  // isi lubang: banjiri dari luar kotak, sisanya = bagian dalam
  const w=bx1-bx0+3,hh=bz1-bz0+3,out=new Uint8Array(w*hh),stack=new Int32Array(w*hh);let sp=0;
  const solid=(lx,lz)=>{const x=lx+bx0-1,z=lz+bz0-1;return x>=0&&z>=0&&x<Wp&&z<Wp&&M[z*Wp+x]===1;};
  const push=(lx,lz)=>{if(lx<0||lz<0||lx>=w||lz>=hh)return;const k=lz*w+lx;if(out[k]||solid(lx,lz))return;out[k]=1;stack[sp++]=k;};
  push(0,0);
  while(sp){const k=stack[--sp],lx=k%w,lz=(k/w)|0;push(lx+1,lz);push(lx-1,lz);push(lx,lz+1);push(lx,lz-1);}
  for(let lz=0;lz<hh;lz++)for(let lx=0;lx<w;lx++){if(out[lz*w+lx])continue;const x=lx+bx0-1,z=lz+bz0-1;if(x>=0&&z>=0&&x<Wp&&z<Wp)M[z*Wp+x]=1;}
  return {M,minY};}
 // ----- CATATAN TINGGI ASLI: tiap perataan objek mencatat titik kisi yang diubah (tinggi sebelum, tinggi sesudah). Objek dihapus / digeser = tanah lama dikembalikan -----
 const FREC=[];
 const bsr=(a,v)=>{let lo=0,hi=a.length-1;while(lo<=hi){const m=(lo+hi)>>1;if(a[m]===v)return m;if(a[m]<v)lo=m+1;else hi=m-1;}return -1;};
 function recRestore(rec){
  if(!rec)return 0;
  const i0=FREC.indexOf(rec);if(i0>=0)FREC.splice(i0,1);
  const after=i0>=0?FREC.slice(i0):[],F=OD.F;
  if(F.GX.length!==rec.Wg||F.GZ.length!==rec.Hg)return 0;   // ukuran kisi berubah (perbesar / kisi halus): catatan tidak berlaku lagi
  const Y=F.Y;let n=0;
  for(let k=0;k<rec.idx.length;k++){const i=rec.idx[k];let owned=false;
   for(const r2 of after){const p=bsr(r2.idx,i);if(p>=0){r2.orig[p]=rec.orig[k];owned=true;break;}}   // titik ini juga diratakan objek lain sesudahnya: serahkan tinggi aslinya ke dia
   if(owned)continue;
   if(Math.abs(Y[i]-rec.set[k])<1e-4){Y[i]=rec.orig[k];n++;}}   // sudah dipahat ulang oleh kamu = dibiarkan
  if(n){OD.F={...OD.F};OD.geoDirty=true;OD.later();}
  return n;}
 const dropRec=ob=>{const r=FREC.find(x=>x.ob===ob);return r?recRestore(r):0;};
 // ratakan tanah di sekeliling satu objek ke tinggi dasarnya, sesuai preset objek itu (userData.flatPre bila dipasang wand; selain itu cari lewat nama)
 const flatIdOfObj=ob=>{const nm=ob.name||'',lf=ob.userData&&ob.userData.libFile,id=(ob.userData&&ob.userData.flatPre)||(lf&&FM['l:'+lf])||FM['n:'+nm]||FM['n:'+nm.replace(/\s+\d+$/,'')];return id&&getF(id)?id:'';};
 function autoFlatObj(ob){
  if(fBusy||!ob||(ob.userData&&ob.userData.terrain))return;
  fBusy=true;
  try{
   dropRec(ob);   // geser / putar / skala: bekas perataan lama dikembalikan dulu ke bentuk awal
   const id=flatIdOfObj(ob);if(!id)return;const pv=getF(id);
   const fp=objFootprint(ob);if(!fp)return;
   const rec=wandFlat({mask:fp.M,H:fp.minY,pad:pv.pad,tr:pv.tr,quiet:true,rec:true,label:'Ratakan "'+pv.name+'"'});
   if(rec&&rec!==true){rec.ob=ob;FREC.push(rec);}
  }catch(e){fail('Ratakan objek',e);}finally{fBusy=false;}}
 // selesai menggeser / memutar / menskala dengan gizmo
 if(typeof tc!=='undefined'&&tc)tc.addEventListener('mouseUp',()=>{if(tc.object)autoFlatObj(tc.object);});
 // tiap 0,4 dtk: (1) objek baru muncul satu per satu (mis. dari tab Template / Library) dan namanya punya preset = ratakan; banyak sekaligus (buka file) diabaikan.
 // (2) objek yang tercatat sudah dihapus = tanah di bekas tempatnya dikembalikan
 {let lastN=objs.length;setInterval(()=>{
  const n=objs.length;if(n===lastN+1){const ob=objs[n-1];if(ob&&!WP.placed.includes(ob))autoFlatObj(ob);}lastN=n;
  for(const r of FREC.slice()){if(r.ob&&(r.ob.parent!==scene||objs.indexOf(r.ob)<0)){const k=recRestore(r);if(k)wmsg('Objek dihapus: tanah di bekas tempatnya dikembalikan seperti awal ('+k+' titik).');}}
 },400);}
 // bagian panel magic wand yang khusus pasang objek (dipanggil wandAct)
 function objSyncUI(o){const pm=$s('w_pm').value;if(pm==='bend')WP.pickMode=false;$s('w_ob').hidden=!o;$s('w_gl').hidden=pm==='bend';$s('w_gt').hidden=pm!=='mb';$s('w_bsg').hidden=pm!=='bend';$s('w_bso').hidden=!$s('w_bst').checked;$s('w_nbg').hidden=pm==='multiply';$s('w_pselg').hidden=pm==='bend';$s('w_odel').hidden=!o;$s('w_snap').hidden=!o;{const mid=o&&$s('w_src').value==='mid';$s('w_dg').hidden=mid;$s('w_mg').hidden=!mid;if(mid)$s('w_bsg').hidden=true;}}
 // ketuk preview di 3D = tandai potongan merah / biru (dipanggil magic wand)
 function objTap(e){
  if(WP.pickMode&&$s('w_act').value==='obj'&&$s('w_pm').value!=='bend'){
   if(WP.pvHitGrp&&WP.pvHitGrp.children.length){
    const r=renderer.domElement.getBoundingClientRect();
    mouse.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);
    ray.setFromCamera(mouse,cam);
    const hits=ray.intersectObjects(WP.pvHitGrp.children,false);
    if(hits.length){
     const uIdx=hits[0].object.userData.uIdx;
     if(uIdx!==undefined){
      if(WP.skip.has(uIdx))WP.skip.delete(uIdx);else WP.skip.add(uIdx);
      pvBuild();
      wmsg(WP.skip.size?('Ditandai merah (tidak dipasang): '+WP.skip.size+' potongan.'):'Semua potongan biru (ikut dipasang).');
      return true;
     }
    }
   }
   wmsg('Ketuk tepat di potongan preview biru/merah untuk memilih, atau matikan "Pilih preview".');
   return true;
  }
  return false;
 }
 // ----- PASANG OBJEK (tahap 1): preset kotak-kotak dipasang sepanjang outline magic wand (kedalaman = geser garis ke dalam/luar) -----
 const PRE_KEY='chubby_wand_presets',WP={sel:'bata',nb:new Set(),placed:[],user:[],cnt:0,skip:new Set(),pickMode:false};
 wandAct();
 const BUILTIN=[
  {id:'bata',name:'Bata',len:1,parts:[{n:'Bata',x:.5,y:.15,z:0,sx:1,sy:.3,sz:.4,col:'#b5543a'}]},
  {id:'pagar',name:'Pagar 3 bagian (tiang, tiang, palang)',len:2,parts:[
   {n:'Tiang kiri',x:.08,y:.55,z:0,sx:.16,sy:1.1,sz:.16,col:'#7a5230',nb:1},{n:'Tiang kanan',x:1.92,y:.55,z:0,sx:.16,sy:1.1,sz:.16,col:'#7a5230',nb:1},
   {n:'Palang',x:1,y:.77,z:0,sx:2,sy:.14,sz:.07,col:'#a87b4f'}]},
  {id:'batu',name:'Dinding batu',len:1.5,parts:[{n:'Blok batu',x:.75,y:.4,z:0,sx:1.5,sy:.8,sz:.5,col:'#8a8d91'}]},
  {id:'curb',name:'Pembatas jalan',len:2,parts:[{n:'Pembatas',x:1,y:.1,z:0,sx:2,sy:.2,sz:.3,col:'#b9b4aa'}]},
  {id:'garis',name:'Garis marka putih',len:1,parts:[{n:'Garis',x:.5,y:.01,z:0,sx:1,sy:.02,sz:1,col:'#f2f2ee'}]},
  {id:'garisk',name:'Garis marka kuning',len:1,parts:[{n:'Garis',x:.5,y:.01,z:0,sx:1,sy:.02,sz:1,col:'#e8b923'}]}];
 try{const a=JSON.parse(localStorage.getItem(PRE_KEY)||'[]');if(Array.isArray(a))WP.user=a;}catch(e){}
 const allPre=()=>BUILTIN.concat(WP.user,WP.obj?[WP.obj]:[]),curPre=()=>allPre().find(p=>p.id===WP.sel)||BUILTIN[0];
 // ----- OBJEK DARI TEMPLATE / SCENE sebagai preset magic wand: mesh aslinya yang dipasang, material dipakai bersama -----
 const srcObjs=()=>objs.filter(o=>{if(!o||o.parent!==scene||(o.userData&&(o.userData.terrain||o.userData.tplMat))||WP.placed.includes(o))return false;let ok=false;o.traverse(c=>{if(c.isMesh&&!c.isInstancedMesh&&c.geometry&&c.geometry.attributes.position)ok=true;});return ok;});
 // salin objek jadi modul lokal: x = sepanjang garis (0..len), y = ke atas (alas 0), z = melintang (tengah 0)
 function capTpl(o,axis){
  o.updateMatrixWorld(true);
  const meshes=[];o.traverse(c=>{if(c.isMesh&&!c.isInstancedMesh&&c.visible&&c.geometry&&c.geometry.attributes.position)meshes.push(c);});
  if(!meshes.length)return null;
  const sizes={};meshes.forEach(m=>{const A=m.geometry.attributes;for(const k in A)if(k!=='position'&&k!=='normal'&&k!=='skinIndex'&&k!=='skinWeight')sizes[k]=Math.max(sizes[k]||0,A[k].itemSize);});
  const P=[],Nr=[],att={},mats=[],idx=[],v=new THREE.Vector3(),GET=['getX','getY','getZ','getW'];
  for(const k in sizes)att[k]={size:sizes[k],a:[]};
  let base=0;
  for(const m of meshes){
   let g=m.geometry;if(!g.attributes.normal){g=g.clone();g.computeVertexNormals();}
   const A=g.attributes,pa=A.position,na=A.normal,n=pa.count,mw=m.matrixWorld,e=mw.elements,nm=new THREE.Matrix3().getNormalMatrix(mw),flip=mw.determinant()<0;
   const sc=(Math.hypot(e[0],e[1],e[2])+Math.hypot(e[4],e[5],e[6])+Math.hypot(e[8],e[9],e[10]))/3;
   for(let i=0;i<n;i++){
    v.set(pa.getX(i),pa.getY(i),pa.getZ(i)).applyMatrix4(mw);P.push(v.x,v.y,v.z);
    v.set(na.getX(i),na.getY(i),na.getZ(i)).applyMatrix3(nm).normalize();Nr.push(v.x,v.y,v.z);
    for(const k in att){const a=A[k],T=att[k];
     for(let c=0;c<T.size;c++){let val=k==='color'?1:0;
      if(a&&c<a.itemSize){val=a[GET[c]](i);if(a.normalized){const r=a.array;val/=r instanceof Uint8Array?255:r instanceof Uint16Array?65535:r instanceof Int8Array?127:r instanceof Int16Array?32767:1;}if(k==='tplSway')val*=sc;}
      T.a.push(val);}}
   }
   const I=g.index,total=I?I.count:n,ml=[].concat(m.material),groups=Array.isArray(m.material)&&g.groups.length?g.groups:[{start:0,count:total,materialIndex:0}];
   for(const gr of groups){const mat=ml[gr.materialIndex||0];if(!mat)continue;let mi=mats.indexOf(mat);if(mi<0){mi=mats.push(mat)-1;idx.push([]);}
    const end=Math.min(total,gr.start+gr.count);
    for(let k=gr.start;k+2<end;k+=3){const a=base+(I?I.getX(k):k),b=base+(I?I.getX(k+1):k+1),c=base+(I?I.getX(k+2):k+2);if(flip)idx[mi].push(a,c,b);else idx[mi].push(a,b,c);}}
   base+=n;
  }
  const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=0;i<P.length;i+=3)for(let c=0;c<3;c++){lo[c]=Math.min(lo[c],P[i+c]);hi[c]=Math.max(hi[c],P[i+c]);}
  const ex=hi[0]-lo[0],ey=hi[1]-lo[1],ez=hi[2]-lo[2],alongZ=axis==='z'||(axis!=='x'&&ez>ex*1.05),cx=(lo[0]+hi[0])/2,cz=(lo[2]+hi[2])/2;
  for(let i=0;i<P.length;i+=3){const x=P[i],y=P[i+1],z=P[i+2],nx=Nr[i],nz=Nr[i+2];
   if(alongZ){P[i]=z-lo[2];P[i+2]=-(x-cx);Nr[i]=nz;Nr[i+2]=-nx;}else{P[i]=x-lo[0];P[i+2]=z-cz;}
   P[i+1]=y-lo[1];}
  const len=Math.max(.05,alongZ?ez:ex),h=Math.max(.01,ey),wd=Math.max(.01,alongZ?ex:ez),first=meshes[0];
  const tpl={n:base,pos:P,nor:Nr,att,idx,mats,sub:{},cast:meshes.some(m=>m.castShadow),recv:meshes.some(m=>m.receiveShadow),depth:first.customDepthMaterial,dist:first.customDistanceMaterial,before:Object.prototype.hasOwnProperty.call(first,'onBeforeRender')?first.onBeforeRender:null};
  // parts = satu kotak pembatas, dipakai untuk preview garis biru dan hitungan tinggi
  return {id:'obj:'+o.uuid,name:o.name||'Objek',len,tpl,parts:[{n:'Objek',x:len/2,y:h/2,z:0,sx:len,sy:h,sz:wd,col:'#888888'}]};
 }
 // belah segitiga sampai lebar tiap sisi di sumbu x <= step, supaya bisa di-bend mengikuti garis
 function tplSub(T,step){
  const key=step.toFixed(3);if(T.sub[key])return T.sub[key];
  const pos=T.pos.slice(),nor=T.nor.slice(),att={},mid=new Map();let n=T.n;
  for(const k in T.att)att[k]={size:T.att[k].size,a:T.att[k].a.slice()};
  const avg=(arr,a,b,s)=>{for(let c=0;c<s;c++)arr.push((arr[a*s+c]+arr[b*s+c])/2);};
  const half=(a,b)=>{const k=a<b?a+'_'+b:b+'_'+a;let m=mid.get(k);if(m===undefined){if(n>200000)throw new Error('objek terlalu detail untuk di-bend: pakai Multiply');avg(pos,a,b,3);avg(nor,a,b,3);for(const q in att)avg(att[q].a,a,b,att[q].size);m=n++;mid.set(k,m);}return m;};
  const idx=T.idx.map(list=>{const out=[],st=[];
   for(let i=0;i<list.length;i+=3){st.push([list[i],list[i+1],list[i+2]]);
    while(st.length){const [a,b,c]=st.pop(),ab=Math.abs(pos[a*3]-pos[b*3]),bc=Math.abs(pos[b*3]-pos[c*3]),ca=Math.abs(pos[c*3]-pos[a*3]),mx=Math.max(ab,bc,ca);
     if(mx<=step+1e-6){out.push(a,b,c);continue;}
     if(mx===ab){const m=half(a,b);st.push([a,m,c],[m,b,c]);}else if(mx===bc){const m=half(b,c);st.push([a,b,m],[a,m,c]);}else{const m=half(c,a);st.push([a,b,m],[m,b,c]);}}}
   return out;});
  return T.sub[key]={n,pos,nor,att,idx};}
 // tempel satu modul ke hasil; map = fungsi yang sama dengan preset kotak (ikut tinggi terrain)
 function tplEmit(out,G,map,len,ky,yw,yo){
  const cy=Math.cos(yw),sy=Math.sin(yw),e=.01,base=out.n;
  const f=(x,y,z)=>{if(yw){const dx=x-len/2,nx=len/2+dx*cy-z*sy;z=dx*sy+z*cy;x=nx;}const r=map(x,y*ky,z*ky);return new THREE.Vector3(r[0],r[1]+yo,r[2]);};
  for(let i=0;i<G.n;i++){
   const x=G.pos[i*3],y=G.pos[i*3+1],z=G.pos[i*3+2],p=f(x,y,z),jx=f(x+e,y,z).sub(p),jy=f(x,y+e,z).sub(p),jz=f(x,y,z+e).sub(p);
   // normal ikut diputar / dibengkokkan (matriks kofaktor), jadi normal asli template tetap dipakai
   const nv=new THREE.Vector3().crossVectors(jy,jz).multiplyScalar(G.nor[i*3]).add(new THREE.Vector3().crossVectors(jz,jx).multiplyScalar(G.nor[i*3+1])).add(new THREE.Vector3().crossVectors(jx,jy).multiplyScalar(G.nor[i*3+2])).normalize();
   out.pos.push(p.x,p.y,p.z);out.nor.push(nv.x,nv.y,nv.z);
   for(const k in out.att){const s=out.att[k].size,m=k==='tplSway'?ky:1;for(let c=0;c<s;c++)out.att[k].a.push(G.att[k].a[i*s+c]*m);}
  }
  G.idx.forEach((list,mi)=>{for(let k=0;k<list.length;k++)out.idx[mi].push(list[k]+base);});
  out.n+=G.n;}
 const partMat=q=>new THREE.Matrix4().compose(new THREE.Vector3(q.x,q.y,q.z),new THREE.Quaternion().setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(q.rx||0),THREE.MathUtils.degToRad(q.ry||0),THREE.MathUtils.degToRad(q.rz||0),'XYZ')),new THREE.Vector3(1,1,1));
 const preH=p=>{let t=.05;p.parts.forEach(q=>{const m=partMat(q);for(let i=0;i<8;i++){const v=new THREE.Vector3((i&1?.5:-.5)*q.sx,(i&2?.5:-.5)*q.sy,(i&4?.5:-.5)*q.sz).applyMatrix4(m);if(v.y>t)t=v.y;}});return t;};
 // kotak ber-bevel (tepi membulat), berpusat di titik asal; sg = jumlah belahan per sumbu (untuk bend)
 function axisCoords(h,r,n,bs){const a=[-h];if(r>1e-5){if(bs===1)a.push(-h+r);else a.push(-h+r/2,-h+r);}const lo=-h+r,hi=h-r;if(Array.isArray(n)){for(const v of n)if(v>lo+1e-4&&v<hi-1e-4)a.push(v);}else for(let i=1;i<n;i++)a.push(lo+(hi-lo)*i/n);if(r>1e-5){if(bs===1)a.push(h-r);else a.push(h-r,h-r/2);}a.push(h);return a.filter((v,i)=>i===0||v-a[i-1]>1e-6);}
 // opsi bevel hemat (BVC): mode normal=2 segmen/sisi | hemat=1 segmen/sisi | off=tanpa bevel
 const BVKEY='chubby_bevel_cfg',BVC={mode:'normal',smooth:true,post:true,adapt:true,atol:.015};
 try{Object.assign(BVC,JSON.parse(localStorage.getItem(BVKEY)||'{}'));}catch(e){}
 const saveBV=()=>{try{localStorage.setItem(BVKEY,JSON.stringify(BVC));}catch(e){}};
 // radius efektif: dibatasi 45% sisi terpendek; bevel terlalu kecil (<8 mm) dibuang karena tak terlihat
 function bevR(q,mode){if(mode==='off')return 0;const m=Math.min(q.sx,q.sy,q.sz);let r=Math.min(q.bv||0,m*.5);if(mode==='hemat')r=Math.min(r,m*.45);return r<.008?0:r;}
 function partRaw(q,sg,mode){const hs=[q.sx/2,q.sy/2,q.sz/2],r=mode?bevR(q,mode):Math.max(0,Math.min(q.bv||0,Math.min(...hs))),bs=mode==='hemat'?1:2,cs=hs.map((h,k)=>axisCoords(h,r,sg?sg[k]:1,bs)),pos=[],nor=[],idx=[];
  for(let w=0;w<3;w++)for(const sgn of [1,-1]){const u=(w+1)%3,v=(w+2)%3,cu=cs[u],cv=cs[v],base=pos.length/3,Wd=cu.length;
   for(let j=0;j<cv.length;j++)for(let i=0;i<Wd;i++){const p=[0,0,0];p[w]=sgn*hs[w];p[u]=cu[i];p[v]=cv[j];
    const d=[0,0,0];for(let k=0;k<3;k++){const lim=hs[k]-r;d[k]=p[k]-Math.max(-lim,Math.min(lim,p[k]));}
    const l=Math.hypot(d[0],d[1],d[2]);let n;
    if(l>1e-9){n=[d[0]/l,d[1]/l,d[2]/l];for(let k=0;k<3;k++)p[k]=p[k]-d[k]+n[k]*r;}else{n=[0,0,0];n[w]=sgn;}
    pos.push(p[0],p[1],p[2]);nor.push(n[0],n[1],n[2]);}
   for(let j=0;j<cv.length-1;j++)for(let i=0;i<Wd-1;i++){const a=base+j*Wd+i,b=a+1,c=a+Wd,e=c+1;if(sgn>0)idx.push(a,b,e,a,e,c);else idx.push(a,e,b,a,c,e);}}
  return {pos,nor,idx};}

 const angDiff=(a,b)=>{let d=a-b;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return d;};
 function renderNB(){const pr=curPre(),box=$s('w_nb');box.innerHTML='';pr.parts.forEach((q,i)=>{const l=document.createElement('label'),c=document.createElement('input');l.style.cssText='display:block;width:auto;font-size:12px';c.type='checkbox';c.checked=WP.nb.has(i);c.onchange=()=>{c.checked?WP.nb.add(i):WP.nb.delete(i);};l.appendChild(c);l.appendChild(document.createTextNode(' '+q.n));box.appendChild(l);});}
 const tplBox=document.createElement('div');tplBox.id='w_tg';tplBox.hidden=true;
 tplBox.innerHTML='<div class="row"><label style="width:auto">Arah panjang</label><select id="w_axis"><option value="auto">Otomatis (sisi terpanjang)</option><option value="x">Sumbu X</option><option value="z">Sumbu Z</option></select></div><label class="chk"><input type="checkbox" id="w_keep"> Jaga bentuk (tegak, tidak dimelarkan): untuk pot, lampu, kandang</label>';
 $s('w_pnew').parentNode.after(tplBox);
 function applyPre(){WP.pvDirty=true;const pr=curPre();WP.sel=pr.id;{const t=!!pr.tpl,L=$s('w_len'),H=$s('w_ht');tplBox.hidden=!t;$s('w_pedit').disabled=t;$s('w_pdel').disabled=t;L.min=t?.05:.25;L.step=t?.01:.05;L.max=t?Math.max(8,Math.ceil(pr.len*2)):8;H.max=t?Math.max(6,Math.ceil(preH(pr)*2)):6;}$s('w_len').value=pr.len;$s('w_ll').textContent='Panjang: '+pr.len.toFixed(2)+' m';const h=preH(pr);$s('w_ht').value=h;$s('w_htl').textContent='Tinggi: '+h.toFixed(2)+' m';WP.nb=new Set();pr.parts.forEach((q,i)=>{if(q.nb)WP.nb.add(i);});renderNB();}
 function fillPre(){const s=$s('w_pre');s.innerHTML='';const add=(par,id,name)=>{const o=document.createElement('option');o.value=id;o.textContent=name;par.appendChild(o);};
  BUILTIN.concat(WP.user).forEach(p=>add(s,p.id,p.name));
  const list=srcObjs(),g=document.createElement('optgroup'),seen={};g.label='Dari template / objek di scene';
  list.forEach(o=>{const nm=o.name||'Objek';seen[nm]=(seen[nm]||0)+1;add(g,'obj:'+o.uuid,seen[nm]>1?nm+' ('+seen[nm]+')':nm);});
  // sumber yang sudah dihapus tetap bisa dipakai selama masih terpilih
  if(WP.obj&&!list.some(o=>'obj:'+o.uuid===WP.obj.id))add(g,WP.obj.id,WP.obj.name+' (salinan)');
  if(!g.children.length){add(g,'obj:','(taruh dulu objek dari tab Template)');g.children[0].disabled=true;}
  s.appendChild(g);s.value=WP.sel;syncPF();}
 function pickObj(id){const o=srcObjs().find(q=>'obj:'+q.uuid===id);if(!o)return !!(WP.obj&&WP.obj.id===id);const p=capTpl(o,$s('w_axis').value);if(!p)return false;WP.obj=p;return true;}
 fillPre();applyPre();
 $s('w_pre').addEventListener('change',syncPF);
 $s('w_pre').onchange=e=>{const v=e.target.value;if(v.startsWith('obj:')&&!pickObj(v)){wmsg('Objek itu tidak bisa dipakai.');fillPre();return;}WP.sel=v;applyPre();};
 $s('w_axis').onchange=()=>{if(WP.obj&&WP.sel===WP.obj.id){if(pickObj(WP.sel))applyPre();WP.skip.clear();}};
 $s('w_keep').onchange=()=>{WP.skip.clear();WP.pvDirty=true;};
 // daftar objek disegarkan kalau isi scene berubah
 let srcSig='';setInterval(()=>{const sig=srcObjs().map(o=>o.uuid+o.name).join('|');if(sig!==srcSig){srcSig=sig;fillPre();}},700);
 $s('w_pdel').onclick=()=>{const pr=curPre();if(!WP.user.some(p=>p.id===pr.id)){wmsg('Preset bawaan tidak bisa dihapus.');return;}if(!confirm('Hapus preset "'+pr.name+'"?'))return;WP.user=WP.user.filter(p=>p.id!==pr.id);try{localStorage.setItem(PRE_KEY,JSON.stringify(WP.user));}catch(e){}WP.sel=BUILTIN[0].id;fillPre();applyPre();wmsg('Preset dihapus.');};
 $s('w_pm').onchange=()=>wandAct();
 $s('w_src').onchange=()=>{const m=$s('w_src').value==='mid';
  if(m&&!curPre().tpl){if(!/^garis/.test(WP.sel)){WP.sel='garis';fillPre();applyPre();}$s('w_pm').value='bend';$s('w_len').value=2;$s('w_gap').value=2;$s('w_off').value=.03;['w_len','w_gap','w_off'].forEach(id=>$s(id).dispatchEvent(new Event('input')));}
  wandAct();pvDirtyReset();};
 $s('w_ms').addEventListener('input',e=>{const v=+e.target.value;$s('w_msl').textContent='Samping: '+(v>0?'+':'')+v.toFixed(2)+(v===0?' (tengah)':v<0?' (kiri)':' (kanan)');pvDirty();});
 $s('w_mp').addEventListener('input',e=>{$s('w_mpl').textContent='Geser sepanjang jalan: '+(+e.target.value).toFixed(2);pvDirtyReset();});
 $s('w_lw').addEventListener('input',e=>{$s('w_mwl').textContent='Lebar garis: '+(+e.target.value).toFixed(2)+' m';pvDirty();});
 $s('w_nl').addEventListener('input',e=>{$s('w_mnl').textContent='Jumlah garis: '+e.target.value;pvDirtyReset();});
 $s('w_lg').addEventListener('input',e=>{$s('w_mgl').textContent='Gap antar garis: '+(+e.target.value).toFixed(2)+' m';pvDirtyReset();});
 $s('w_et').addEventListener('input',e=>{$s('w_mtl').textContent='Potong ujung: '+(+e.target.value).toFixed(2)+' m';pvDirtyReset();});
 $s('w_mm').addEventListener('change',()=>pvDirtyReset());
 $s('w_d').oninput=e=>{const v=+e.target.value;$s('w_dl').textContent='Kedalaman: '+(v>0?'+':'')+v.toFixed(2)+' m '+(v>0?'(masuk area)':v<0?'(di luar area)':'(tepat di outline)');};
 $s('w_len').oninput=e=>{$s('w_ll').textContent='Panjang: '+(+e.target.value).toFixed(2)+' m';};
 $s('w_ht').oninput=e=>{$s('w_htl').textContent='Tinggi: '+(+e.target.value).toFixed(2)+' m';};
 $s('w_off').oninput=e=>{const v=+e.target.value;$s('w_offl').textContent='Ketinggian: '+(v>0?'+':'')+v.toFixed(2)+' m'+(v>0?' (di atas terrain)':v<0?' (terbenam)':' (menempel terrain)');};
 $s('w_gap').oninput=e=>{$s('w_gapl').textContent='Gap: '+(+e.target.value).toFixed(2)+' m';};
 $s('w_bt').oninput=e=>{$s('w_btl').textContent='Toleransi bend: '+e.target.value+'°';};
 $s('w_rt').oninput=e=>{$s('w_rtl').textContent='Toleransi rotate: '+e.target.value+'°';};
 // garis kontur pada jarak iso (m, + = ke dalam area) dari mask: marching squares di medan jarak bertanda
 function wandLoops(isoM){
  const Wp=OD.N*OD.PPT,M=W.mask,B=W.box,iso=isoM*OD.PPT,pad=Math.ceil(Math.abs(iso))+4,bx0=B.x0-pad,bz0=B.z0-pad,bw=B.x1-B.x0+1+2*pad,bh=B.z1-B.z0+1+2*pad,BIG=1e9;
  const dIn=new Float32Array(bw*bh),dOut=new Float32Array(bw*bh),v=new Float32Array(bw*bh);
  for(let z=0;z<bh;z++)for(let x=0;x<bw;x++){const px=bx0+x,pz=bz0+z,s=px>=0&&pz>=0&&px<Wp&&pz<Wp&&M[pz*Wp+px]===1,i=z*bw+x;dIn[i]=s?BIG:0;dOut[i]=s?0:BIG;}
  chamfer(dIn,bw,bh);chamfer(dOut,bw,bh);for(let i=0;i<v.length;i++)v[i]=dIn[i]>0?dIn[i]-.5:-(dOut[i]-.5);
  const adj=new Map(),link=(p,q)=>{(adj.get(p)||adj.set(p,[]).get(p)).push(q);(adj.get(q)||adj.set(q,[]).get(q)).push(p);},H=(x,z)=>(z*bw+x)*2,V=(x,z)=>(z*bw+x)*2+1;
  for(let z=0;z<bh-1;z++)for(let x=0;x<bw-1;x++){
   const k=(v[z*bw+x]>=iso)+2*(v[z*bw+x+1]>=iso)+4*(v[(z+1)*bw+x+1]>=iso)+8*(v[(z+1)*bw+x]>=iso);if(k===0||k===15)continue;
   const T=H(x,z),R=V(x+1,z),Bo=H(x,z+1),L=V(x,z),S={1:[L,T],2:[T,R],3:[L,R],4:[R,Bo],5:[L,T,R,Bo],6:[T,Bo],7:[L,Bo],8:[Bo,L],9:[T,Bo],10:[T,R,Bo,L],11:[R,Bo],12:[L,R],13:[T,R],14:[L,T]}[k];
   for(let q=0;q<S.length;q+=2)link(S[q],S[q+1]);}
  const ep=id=>{const h=!(id&1),n=id>>1,x=n%bw,z=(n/bw)|0,a=v[n],b=h?v[n+1]:v[n+bw],t=(iso-a)/((b-a)||1e-9),p=h?[x+.5+t,z+.5]:[x+.5,z+.5+t];return [(bx0+p[0])/OD.PPT-OD.N/2,(bz0+p[1])/OD.PPT-OD.N/2];};
  const seen=new Set(),loops=[];
  for(const [s] of adj){if(seen.has(s))continue;const lp=[];let prev=-1,cur=s;
   while(cur!==undefined&&!seen.has(cur)){seen.add(cur);lp.push(ep(cur));const nb=adj.get(cur),nx=nb[0]!==prev?nb[0]:nb[1];prev=cur;cur=nx;}
   if(lp.length>=3)loops.push(lp);}
  return loops;}
 // ratakan jarak titik + haluskan, lalu beri fungsi posisi/arah menurut panjang busur s
 function prepLoop(pts){
  const n=pts.length,cum=[0];let L=0;for(let i=0;i<n;i++){const a=pts[i],b=pts[(i+1)%n];cum.push(L+=Math.hypot(b[0]-a[0],b[1]-a[1]));}
  if(L<.3)return null;const M=Math.min(4000,Math.max(8,Math.round(L/.05)));let out=[],k=0;
  for(let i=0;i<M;i++){const s=i*L/M;while(cum[k+1]<s)k++;const t=(s-cum[k])/((cum[k+1]-cum[k])||1),a=pts[k],b=pts[(k+1)%n];out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  for(let p=0;p<6;p++){const c=out;out=c.map((q,i)=>{const a=c[(i+M-1)%M],b=c[(i+1)%M];return [(a[0]+2*q[0]+b[0])/4,(a[1]+2*q[1]+b[1])/4];});}
  L=0;for(let i=0;i<M;i++){const a=out[i],b=out[(i+1)%M];L+=Math.hypot(b[0]-a[0],b[1]-a[1]);}
  const ds=L/M,at=s=>{const f=((s/ds)%M+M)%M,i=Math.floor(f),t=f-i,a=out[i],b=out[(i+1)%M];return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];};
  const tn=s=>{const a=at(s-ds*1.5),b=at(s+ds*1.5),d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[0]-a[0])/d,(b[1]-a[1])/d];};
  return {L,at,tn};}
 function bendSpans(lp,maxDeg,dropCaps){
  const K=Math.max(16,Math.round(lp.L/.05)),ds=lp.L/K,hw=Math.max(2,Math.round(.26/ds));
  const angs=new Float64Array(K);
  for(let i=0;i<K;i++){const t=lp.tn(i*ds);angs[i]=Math.atan2(t[1],t[0]);}
  const isC=new Uint8Array(K);let firstC=-1,cCnt=0;
  for(let i=0;i<K;i++){
   const a0=angs[(i-hw+K*4)%K],a1=angs[(i+hw)%K];
   if(Math.abs(angDiff(a1,a0))*180/Math.PI>maxDeg){isC[i]=1;cCnt++;if(firstC<0)firstC=i;}
  }
  if(firstC<0)return [{s0:0,Ls:lp.L,bent:true}];
  if(cCnt>=K)return [];
  const spans=[];let st=-1;
  for(let off=1;off<=K;off++){
   const i=(firstC+off)%K;
   if(!isC[i]){if(st<0)st=off;}
   else if(st>=0){const lenS=(off-st)*ds;if(lenS>=.18)spans.push({s0:((firstC+st)%K)*ds,Ls:lenS,bent:true});st=-1;}
  }
  if(dropCaps&&spans.length>=3){
   let maxL=0;for(const sp of spans)if(sp.Ls>maxL)maxL=sp.Ls;
   const filtered=spans.filter(sp=>sp.Ls>=maxL*.42);
   if(filtered.length)return filtered;
  }
  return spans;
 }
 // normal halus ala bevel palsu: rata-ratakan normal titik yang menyatu bila sudut antar-muka < thr derajat
 function smoothNormals(geo,thr){
  const P=geo.attributes.position,I=geo.index.array,n=P.count,nt=I.length/3,key=new Map(),grp=new Int32Array(n);let ng=0;
  for(let i=0;i<n;i++){const k=Math.round(P.getX(i)*1e4)+','+Math.round(P.getY(i)*1e4)+','+Math.round(P.getZ(i)*1e4);let g=key.get(k);if(g===undefined){g=ng++;key.set(k,g);}grp[i]=g;}
  const fn=new Float32Array(nt*3),vf=[];for(let g=0;g<ng;g++)vf.push([]);
  for(let t=0;t<nt;t++){const a=I[t*3],b=I[t*3+1],c=I[t*3+2];const ux=P.getX(b)-P.getX(a),uy=P.getY(b)-P.getY(a),uz=P.getZ(b)-P.getZ(a),vx=P.getX(c)-P.getX(a),vy=P.getY(c)-P.getY(a),vz=P.getZ(c)-P.getZ(a);let x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;fn[t*3]=x;fn[t*3+1]=y;fn[t*3+2]=z;[a,b,c].forEach(v=>vf[grp[v]].push(t));}
  const cs=Math.cos(thr*Math.PI/180),N=geo.attributes.normal,own=new Float32Array(n*3),has=new Uint8Array(n);
  for(let t=0;t<nt;t++){const l=Math.hypot(fn[t*3],fn[t*3+1],fn[t*3+2])||1;for(let k=0;k<3;k++){const v=I[t*3+k];own[v*3]+=fn[t*3]/l;own[v*3+1]+=fn[t*3+1]/l;own[v*3+2]+=fn[t*3+2]/l;has[v]=1;}}
  for(let v=0;v<n;v++){if(!has[v])continue;let rl=Math.hypot(own[v*3],own[v*3+1],own[v*3+2])||1;const rx=own[v*3]/rl,ry=own[v*3+1]/rl,rz=own[v*3+2]/rl;let sx=0,sy=0,sz=0;
   for(const t of vf[grp[v]]){const l=Math.hypot(fn[t*3],fn[t*3+1],fn[t*3+2]);if(l<1e-12)continue;const x=fn[t*3]/l,y=fn[t*3+1]/l,z=fn[t*3+2]/l;if(x*rx+y*ry+z*rz>=cs){sx+=fn[t*3];sy+=fn[t*3+1];sz+=fn[t*3+2];}}
   const l=Math.hypot(sx,sy,sz);if(l>1e-12)N.setXYZ(v,sx/l,sy/l,sz/l);}
  N.needsUpdate=true;
 }
 // subdivide adaptif: titik potong hanya di tempat lengkung/tinggi terrain berubah (bukan rata tiap 15 cm)
 function adaptiveS(lp,sa,sb,tol){
  const P=s=>{const p=lp.at(s);return [p[0],hAt(p[0],p[1]),p[1]];},T=s=>{const t=lp.tn(s);return Math.atan2(t[1],t[0]);};
  const seeds=[sa],nS=Math.max(1,Math.ceil((sb-sa)/1));for(let i=1;i<=nS;i++)seeds.push(sa+(sb-sa)*i/nS);
  const out=[],MINL=.04,AT=7*Math.PI/180;
  const rec=(a,b,pa,pb,ta,tb,d)=>{
   if(b-a<MINL*2||d>7)return;
   const m=(a+b)/2,pm=P(m),tm=T(m);
   const dev=Math.hypot(pm[0]-(pa[0]+pb[0])/2,pm[1]-(pa[1]+pb[1])/2,pm[2]-(pa[2]+pb[2])/2);
   const da=Math.abs(angDiff(tb,ta));
   if(dev>tol||da>AT){rec(a,m,pa,pm,ta,tm,d+1);out.push(m);rec(m,b,pm,pb,tm,tb,d+1);}};
  let pp=P(seeds[0]),tp=T(seeds[0]);
  for(let i=1;i<seeds.length;i++){const pn=P(seeds[i]),tn=T(seeds[i]);if(i>1)out.push(seeds[i-1]);rec(seeds[i-1],seeds[i],pp,pn,tp,tn,0);pp=pn;tp=tn;}
  out.sort((x,y)=>x-y);
  if(out.length>60){const st=out.length/60,r=[];for(let i=0;i<60;i++)r.push(out[Math.floor(i*st)]);return r;}
  return out;}
 // ----- GARIS TENGAH (jalan): rangka area (penipisan Zhang-Suen) -> jalur terpanjang -> garis sejajar (samping, jumlah, gap, mirror) -----
 const SK={ver:-1,paths:null},MID_DS=.05;
 function skelPaths(){
  if(SK.paths&&SK.ver===W.ver)return SK.paths;
  const Wp=OD.N*OD.PPT,M=W.mask,B=W.box,pad=2,bx0=B.x0-pad,bz0=B.z0-pad,bw=B.x1-B.x0+1+2*pad,bh=B.z1-B.z0+1+2*pad,BIG=1e9,hn=OD.N/2;
  const g=new Uint8Array(bw*bh),dIn=new Float32Array(bw*bh);
  for(let z=0;z<bh;z++)for(let x=0;x<bw;x++){const px=bx0+x,pz=bz0+z,sx=px>=0&&pz>=0&&px<Wp&&pz<Wp&&M[pz*Wp+px]===1;g[z*bw+x]=sx?1:0;dIn[z*bw+x]=sx?BIG:0;}
  chamfer(dIn,bw,bh);
  let ch=true,guard=0;
  while(ch&&guard++<400){ch=false;
   for(let pass=0;pass<2;pass++){const del=[];
    for(let z=1;z<bh-1;z++)for(let x=1;x<bw-1;x++){const i=z*bw+x;if(!g[i])continue;
     const p2=g[i-bw],p3=g[i-bw+1],p4=g[i+1],p5=g[i+bw+1],p6=g[i+bw],p7=g[i+bw-1],p8=g[i-1],p9=g[i-bw-1];
     const Bn=p2+p3+p4+p5+p6+p7+p8+p9;if(Bn<2||Bn>6)continue;
     const A=(!p2&&p3?1:0)+(!p3&&p4?1:0)+(!p4&&p5?1:0)+(!p5&&p6?1:0)+(!p6&&p7?1:0)+(!p7&&p8?1:0)+(!p8&&p9?1:0)+(!p9&&p2?1:0);if(A!==1)continue;
     if(pass===0){if(p2*p4*p6!==0||p4*p6*p8!==0)continue;}else{if(p2*p4*p8!==0||p2*p6*p8!==0)continue;}
     del.push(i);}
    if(del.length){ch=true;for(const i of del)g[i]=0;}}}
  const sk=[];for(let i=0;i<g.length;i++)if(g[i])sk.push(i);
  const paths=[];
  if(sk.length){
   const pos=new Int32Array(g.length).fill(-1);sk.forEach((q,i)=>{pos[q]=i;});
   const adjOf=i=>{const r=[],x=i%bw,z=(i/bw)|0;for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dz)continue;const j=(z+dz)*bw+x+dx;if(j>=0&&j<g.length&&g[j])r.push(pos[j]);}return r;};
   const bfs=s0=>{const dist=new Int32Array(sk.length).fill(-1),par=new Int32Array(sk.length).fill(-1),q=[s0];dist[s0]=0;let far=s0;
    for(let h=0;h<q.length;h++){const c=q[h];if(dist[c]>dist[far])far=c;for(const nb of adjOf(sk[c]))if(dist[nb]<0){dist[nb]=dist[c]+1;par[nb]=c;q.push(nb);}}
    return {par,far,q};};
   const done=new Uint8Array(sk.length);
   for(let s0=0;s0<sk.length;s0++){if(done[s0])continue;
    const r1=bfs(s0);r1.q.forEach(c=>{done[c]=1;});
    const r2=bfs(r1.far),path=[];for(let c=r2.far;c>=0;c=r2.par[c])path.push(c);
    if(path.length<6)continue;
    paths.push(path.map(c=>{const q=sk[c],x=q%bw,z=(q/bw)|0;return [(bx0+x+.5)/OD.PPT-hn,(bz0+z+.5)/OD.PPT-hn,Math.max(.05,(dIn[q]-.5)/OD.PPT)];}));}
  }
  paths.forEach(pt=>{const a=pt[0],b=pt[pt.length-1],dx=b[0]-a[0],dz=b[1]-a[1];if(Math.abs(dx)>=Math.abs(dz)?dx<0:dz<0)pt.reverse();});
  SK.paths=paths;SK.ver=W.ver;return paths;}
 function resampleXZ(P,ds){
  const n=P.length,cum=[0];for(let i=1;i<n;i++)cum.push(cum[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));
  const L=cum[n-1];if(!(L>1e-6))return null;const Mn=Math.max(2,Math.round(L/ds)+1),out=[];let k=0;
  for(let i=0;i<Mn;i++){const sv=i*L/(Mn-1);while(k<n-2&&cum[k+1]<sv)k++;const t=(sv-cum[k])/((cum[k+1]-cum[k])||1),a=P[k],b=P[k+1];out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]);}
  return out;}
 function smoothCh(P,ch,passes,r,fixEnds){
  const n=P.length;let a=P.map(q=>q[ch]);
  for(let p=0;p<passes;p++){const b=a.slice();for(let i=fixEnds?1:0;i<(fixEnds?n-1:n);i++){let sm=0,c=0;for(let j=Math.max(0,i-r);j<=Math.min(n-1,i+r);j++){sm+=a[j];c++;}b[i]=sm/c;}a=b;}
  P.forEach((q,i)=>{q[ch]=a[i];});}
 function mkOpen(pts){
  const n=pts.length,cum=[0];for(let i=1;i<n;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  const L=cum[n-1];if(!(L>=.2))return null;
  const at=sv=>{sv=Math.min(L,Math.max(0,sv));let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(cum[m]<=sv)lo=m;else hi=m;}const t=(sv-cum[lo])/((cum[hi]-cum[lo])||1),a=pts[lo],b=pts[hi];return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];};
  const tn=sv=>{const a=at(sv-.08),b=at(sv+.08),d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[0]-a[0])/d,(b[1]-a[1])/d];};
  return {L,at,tn,open:true};}
 function midLines(){
  const sM=+$s('w_ms').value,lw=+$s('w_lw').value,nl=Math.max(1,Math.round(+$s('w_nl').value)),lg=+$s('w_lg').value,trim=+$s('w_et').value,mir=$s('w_mm').checked,out=[];
  const cvals=[];for(let i=0;i<nl;i++)cvals.push((i-(nl-1)/2)*(lw+lg));
  const sg=mir&&Math.abs(sM)>.005?[1,-1]:[1];
  for(const P0 of skelPaths()){
   const P=resampleXZ(P0,MID_DS);if(!P||P.length<3)continue;
   smoothCh(P,0,6,2,true);smoothCh(P,1,6,2,true);smoothCh(P,2,12,4,false);
   const n=P.length,k=Math.min(n-1,6),dir=(a,b)=>{const d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[0]-a[0])/d,(b[1]-a[1])/d];};
   const t0=dir(P[k],P[0]),t1=dir(P[n-1-k],P[n-1]);
   const e0=Math.min(4,P[0][2])-trim,e1=Math.min(4,P[n-1][2])-trim;   // ujung rangka kira-kira selebar setengah jalan dari ujung jalan: diperpanjang segitu
   let Q=P.slice();
   const cutStart=(arr,d)=>{let i=0,acc=0;while(i<arr.length-1){const l=Math.hypot(arr[i+1][0]-arr[i][0],arr[i+1][1]-arr[i][1]);if(acc+l>d)break;acc+=l;i++;}return arr.slice(i);};
   if(e0>0)Q.unshift([P[0][0]+t0[0]*e0,P[0][1]+t0[1]*e0,P[0][2]]);else if(e0<0)Q=cutStart(Q,-e0);
   if(e1>0)Q.push([P[n-1][0]+t1[0]*e1,P[n-1][1]+t1[1]*e1,P[n-1][2]]);else if(e1<0)Q=cutStart(Q.slice().reverse(),-e1).reverse();
   if(Q.length<3)continue;
   const F2=resampleXZ(Q,MID_DS);if(!F2||F2.length<3)continue;
   const m=F2.length,nr=F2.map((q,i)=>{const a=F2[Math.max(0,i-2)],b=F2[Math.min(m-1,i+2)],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [-(b[1]-a[1])/d,(b[0]-a[0])/d];});
   for(const sgn of sg)for(const cv of cvals){
    const Qp=F2.map((q,i)=>{const c=sgn*sM*q[2]+cv;return [q[0]+nr[i][0]*c,q[1]+nr[i][1]*c];});
    const lp=mkOpen(Qp);if(lp)out.push(lp);}}
  return out;}
 function wandBuild(pv){
  const pr=curPre();if(!W.mask||!W.n)return {err:'Pilih area dulu: ketuk bahan di terrain.'};
  const depth=+$s('w_d').value,mode=$s('w_pm').value,Lu=Math.max(.1,+$s('w_len').value),Ht=+$s('w_ht').value,yo=+$s('w_off').value,gap=mode==='bend'?0:+$s('w_gap').value,bt=+$s('w_bt').value*Math.PI/180,rt=+$s('w_rt').value*Math.PI/180,yw=mode==='bend'?0:+$s('w_yaw').value*Math.PI/180;
  const mid=$s('w_src').value==='mid',lw=+$s('w_lw').value,shiftM=mid?+$s('w_mp').value*(Lu+gap)/2:0;
  const bendStop=mode==='bend'&&!mid&&$s('w_bst').checked,bsDeg=+$s('w_bsa').value,dropCaps=$s('w_bsc').checked;
  const loops=mid?midLines():wandLoops(depth).map(prepLoop).filter(Boolean);
  if(!loops.length)return {err:mid?'Tidak ada garis tengah: area terlalu kecil atau potong ujung terlalu besar.':'Tidak ada garis di kedalaman ini: kurangi kedalaman.'};
  const T=pr.tpl,keep=!!T&&mode!=='bend'&&$s('w_keep').checked,ky=T&&Math.abs(Ht-preH(pr))<.0101?1:Ht/preH(pr),kz=T?ky:mid?lw/Math.max(1e-6,...pr.parts.map(q=>q.sz||0)):1,len=pr.len,POS=[],COL=[],IDX=[],POS_B=[],IDX_B=[],POS_R=[],IDX_R=[],HITS=[];
  // titik terendah preset selalu ditaruh di tanah, jadi titik pusat preset yang tidak di alasnya tidak membuat bagian bawah amblas
  let yb=1e9;pr.parts.forEach(q=>{const m=partMat(q);for(let i=0;i<8;i++){const v=new THREE.Vector3((i&1?.5:-.5)*q.sx,(i&2?.5:-.5)*q.sy,(i&4?.5:-.5)*q.sz).applyMatrix4(m);if(v.y<yb)yb=v.y;}});
  yb=(Number.isFinite(yb)?yb:0)*ky;
  let vo=0,voB=0,voR=0,nU=0,nB=0,nR=0,nSkip=0;
  let uP=null,uI=null,uVo=0;
  const OUT=T&&!pv?{n:0,pos:[],nor:[],att:{},idx:T.mats.map(()=>[])}:null;
  if(OUT)for(const k in T.att)OUT.att[k]={size:T.att[k].size,a:[]};
  const push=(q,col,map,sg,skipped)=>{const R=partRaw(pv?{...q,bv:0}:q,sg,BVC.mode),M4=partMat(q),c=new THREE.Color(col),v=new THREE.Vector3(),n=R.pos.length/3,cy=Math.cos(yw),sy=Math.sin(yw);
   const pT=pv?(skipped?POS_R:POS_B):POS,iT=pv?(skipped?IDX_R:IDX_B):IDX,vBase=pv?(skipped?voR:voB):vo;
   for(let i=0;i<n;i++){v.set(R.pos[i*3],R.pos[i*3+1],R.pos[i*3+2]).applyMatrix4(M4);if(yw){const dx=v.x-len/2,nx=len/2+dx*cy-v.z*sy,nz=dx*sy+v.z*cy;v.x=nx;v.z=nz;}const r=map(v.x,v.y*ky-yb,v.z*kz);const py=r[1]+yo;pT.push(r[0],py,r[2]);if(!pv)COL.push(c.r,c.g,c.b);if(pv){uP.push(r[0],py,r[2]);}}
   for(let k=0;k<R.idx.length;k++){iT.push(R.idx[k]+vBase);if(pv)uI.push(R.idx[k]+uVo);}
   if(pv){if(skipped)voR+=n;else voB+=n;uVo+=n;}else vo+=n;};
  for(const lp of loops){
   const units=[];
   if(mode==='bend'){
    if(bendStop){bendSpans(lp,bsDeg,dropCaps).forEach(sp=>units.push(sp));}
    else units.push({s0:0,Ls:lp.L,bent:true});
   }
   else if(lp.open){const pitch=Lu+gap,cnt=Math.max(0,Math.floor((lp.L+gap)/pitch)),start=(lp.L-(cnt*pitch-gap))/2+shiftM;   // garis putus-putus: panjang tetap, sisa jalan dibagi dua ujung
    for(let i=0;i<cnt;i++){const s0=start+i*pitch;if(s0<-1e-6||s0+Lu>lp.L+1e-6)continue;units.push({s0:Math.max(0,s0),Ls:Lu,bent:mode==='mb'});}}
   else{const cnt=Math.max(1,Math.round(lp.L/(Lu+gap))),Ls=lp.L/cnt,yaw=[],ta=[];
    for(let i=0;i<=cnt;i++){const t=lp.tn(i*Ls);ta.push(Math.atan2(t[1],t[0]));}
    for(let i=0;i<cnt;i++){const a=lp.at(i*Ls),b=lp.at((i+1)*Ls);yaw.push(Math.atan2(b[1]-a[1],b[0]-a[0]));}
    for(let i=0;i<cnt;i++)units.push({s0:i*Ls+gap/2,Ls:Math.max(.02,Ls-gap),bent:mode==='mb'&&Math.abs(angDiff(ta[i+1],ta[i]))<=bt&&Math.abs(angDiff(yaw[i],yaw[(i+cnt-1)%cnt]))<=rt});}
   if(nU+units.length>1500)return {err:'Terlalu banyak potongan (>1500): perbesar panjang atau kecilkan area.'};
   for(const u of units){
    const uIdx=nU++;
    const skipped=mode!=='bend'&&WP.skip.has(uIdx);
    if(skipped)nSkip++;
    if(!pv&&skipped)continue;
    if(keep)u.bent=false;
    u.bent?nB++:nR++;const kx=keep?ky:u.Ls/len;
    if(pv){uP=[];uI=[];uVo=0;}
    let A,Bp,D,Mid,slope=0,gM=0;
    if(!u.bent){A=lp.at(u.s0);Bp=lp.at(u.s0+u.Ls);const dx=Bp[0]-A[0],dz=Bp[1]-A[1],cl=Math.hypot(dx,dz)||1;D=[dx/cl,dz/cl];Mid=[(A[0]+Bp[0])/2,(A[1]+Bp[1])/2];const gA=hAt(A[0],A[1]),gB=hAt(Bp[0],Bp[1]);slope=(gB-gA)/cl;gM=(gA+gB)/2;if(keep){slope=0;gM=hAt(Mid[0],Mid[1]);}}
    if(OUT){
     const map=u.bent?(lx,ly,lz)=>{const s=u.s0+lx*kx,p=lp.at(s),t=lp.tn(s);return [p[0]-t[1]*lz,hAt(p[0],p[1])+ly,p[1]+t[0]*lz];}:(lx,ly,lz)=>{const al=(lx-len/2)*kx;return [Mid[0]+D[0]*al-D[1]*lz,gM+slope*al+ly,Mid[1]+D[1]*al+D[0]*lz];};
     const G=u.bent?tplSub(T,Math.max(.03,(BVC.mode==='hemat'?.4:.25)/Math.max(.05,kx))):T;
     if(OUT.n+G.n>600000)return {err:'Hasil terlalu berat (>600 ribu titik): perbesar panjang / gap atau kecilkan area.'};
     tplEmit(OUT,G,map,len,ky,yw,yo);
    }
    else pr.parts.forEach((q0,qi)=>{
     const bendable=u.bent&&!WP.nb.has(qi),q=q0,sg=bendable?(BVC.adapt?[adaptiveS(lp,u.s0+(q0.x-q0.sx/2)*kx,u.s0+(q0.x+q0.sx/2)*kx,BVC.atol).map(sv=>(sv-(u.s0+q0.x*kx))/kx),1,1]:BVC.mode==='hemat'?[Math.min(40,Math.max(2,Math.ceil(q0.sx*kx/.25))),1,1]:[Math.min(60,Math.max(2,Math.ceil(q0.sx*kx/.15))),1,1]):null;
     if(!u.bent)push(q,q0.col,(lx,ly,lz)=>{const al=(lx-len/2)*kx;return [Mid[0]+D[0]*al-D[1]*lz,gM+slope*al+ly,Mid[1]+D[1]*al+D[0]*lz];},null,skipped);
     else if(bendable)push(q,q0.col,(lx,ly,lz)=>{const s=u.s0+lx*kx,p=lp.at(s),t=lp.tn(s);return [p[0]-t[1]*lz,hAt(p[0],p[1])+ly,p[1]+t[0]*lz];},sg,skipped);
     else{const sc=u.s0+q0.x*kx,pc=lp.at(sc),t=lp.tn(sc),g=hAt(pc[0],pc[1]);push(q,q0.col,(lx,ly,lz)=>{const al=lx-q0.x;return [pc[0]+t[0]*al-t[1]*lz,g+ly,pc[1]+t[1]*al+t[0]*lz];},null,skipped);}
    });
    if(pv&&uP.length)HITS.push({uIdx,pos:uP,idx:uI});
   }}
  if(mode==='bend'&&bendStop&&!nU)return {err:'Semua sudut melebihi batas belok ('+bsDeg+'°): naikkan sudut atau matikan Stop.'};
  return {OUT,POS:OUT?OUT.pos:POS,COL,IDX,POS_B,IDX_B,POS_R,IDX_R,HITS,nU,nB,nR,nSkip,nl:loops.length,pr};}
 window.__wandHas=o=>WP.placed.includes(o);window.__wandAdopt=o=>{WP.placed.push(o);WP.cnt++;};
 function wandPlaceTpl(r){
  const {OUT,pr,nB,nR,nSkip,nl}=r,T=pr.tpl,geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(OUT.pos,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(OUT.nor,3));
  for(const k in OUT.att)geo.setAttribute(k,new THREE.Float32BufferAttribute(OUT.att[k].a,OUT.att[k].size));
  let total=0;OUT.idx.forEach(l=>total+=l.length);const I=new Uint32Array(total);let at=0;
  OUT.idx.forEach((l,mi)=>{I.set(l,at);if(T.mats.length>1&&l.length)geo.addGroup(at,l.length,mi);at+=l.length;});
  geo.setIndex(new THREE.BufferAttribute(I,1));
  const m=new THREE.Mesh(geo,T.mats.length>1?T.mats.slice():T.mats[0]);m.castShadow=T.cast;m.receiveShadow=T.recv;m.frustumCulled=false;m.name=pr.name+' '+(++WP.cnt);
  if(T.depth)m.customDepthMaterial=T.depth;if(T.dist)m.customDistanceMaterial=T.dist;if(T.before)m.onBeforeRender=T.before;
  m.userData.tplMat=true;   // material milik template, jangan di-dispose
  // tanpa Auto Optimasi supaya UV dan data goyang tidak berubah
  scene.add(m);Array.prototype.push.call(objs,m);WP.placed.push(m);wBase(m);refresh();
  wmsg(pr.name+': '+(nB+nR)+' objek dipasang ('+nB+' di-bend, '+nR+' kaku'+(nSkip?', '+nSkip+' di-skip':'')+') di '+nl+' garis, '+Math.round(total/3)+' segitiga.');}
 function wandPlace(){
  const k=fKeyOf($s('w_pre').value),fid=k&&FM[k]&&getF(FM[k])?FM[k]:'';
  let rec=null;
  if(fid&&W.mask&&W.n){const pv=getF(fid),r=wandFlat({pad:pv.pad,tr:pv.tr,quiet:true,rec:true,label:'Ratakan "'+pv.name+'"'});if(r&&r!==true)rec=r;}   // ratakan dulu, baru objek dipasang supaya menempel di tanah baru
  WP.curFlat=fid||null;WP.pendRec=rec;
  try{wandPlace0();}finally{WP.curFlat=null;if(WP.pendRec){recRestore(WP.pendRec);WP.pendRec=null;}}}   // gagal dipasang = tanah dikembalikan
 function wandPlace0(){
  let r;try{r=wandBuild(false);}catch(e){console.error(e);wmsg('Pasang objek gagal: '+e.message);return;}if(r.err){wmsg(r.err);return;}
  if(!r.POS.length){wmsg('Semua potongan ditandai merah (skip): tidak ada objek yang dipasang.');return;}
  if(r.OUT){wandPlaceTpl(r);return;}
  const {POS,COL,IDX,nB,nR,nSkip,nl,pr}=r,placedCnt=nB+nR;
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(POS,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(COL,3));geo.setIndex(new THREE.BufferAttribute(new Uint32Array(IDX),1));geo.computeVertexNormals();
  if(BVC.mode!=='off'&&BVC.smooth)smoothNormals(geo,50);
  const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,side:THREE.DoubleSide}));m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;m.name=pr.name+' '+(++WP.cnt);
  const t0=IDX.length/3;scene.add(m);objs.push(m);WP.placed.push(m);wBase(m);refresh();
  let extra='';
  if(BVC.post&&window.ChubbyOpt){try{const g=m.geometry;g.computeBoundingBox();const dg=g.boundingBox.min.distanceTo(g.boundingBox.max),r2=window.ChubbyOpt.run(m,{method:'planar',angle:4,tol:.0006*dg,crease:50});if(r2&&r2.after<r2.before)extra=' | segitiga '+t0+' → '+r2.after;}catch(e){console.error(e);}}
  wmsg(pr.name+': '+placedCnt+' potongan dipasang ('+nB+' di-bend, '+nR+' kaku'+(nSkip?', '+nSkip+' di-skip':'')+') di '+nl+' garis.'+extra);}
 // preview langsung: garis luar tiap bagian (biru = dipasang, merah = di-skip), diperbarui saat slider digeser
 WP.pv=null;WP.pvRed=null;WP.pvHitGrp=new THREE.Group();WP.pvHitGrp.visible=false;scene.add(WP.pvHitGrp);
 const pvHitMat=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false,side:THREE.DoubleSide});
 WP.pvDirty=true;WP.pvVer=-1;WP.pvF=null;
 const pvDirty=()=>{WP.pvDirty=true;};
 const pvDirtyReset=()=>{WP.skip.clear();WP.pvDirty=true;};
 function pvClear(){
  if(WP.pv){scene.remove(WP.pv);WP.pv.geometry.dispose();WP.pv.material.dispose();WP.pv=null;}
  if(WP.pvRed){scene.remove(WP.pvRed);WP.pvRed.geometry.dispose();WP.pvRed.material.dispose();WP.pvRed=null;}
  while(WP.pvHitGrp.children.length){const c=WP.pvHitGrp.children.pop();c.geometry.dispose();}
 }
 function syncPickUI(nTot){
  const b=$s('w_psel'),inf=$s('w_pinfo');
  if(b){b.textContent=WP.pickMode?'Pilih preview (skip): HIDUP':'Pilih preview (skip): mati';b.classList.toggle('on',WP.pickMode);}
  if(inf){
   if(!nTot)inf.textContent='Aktifkan "Pilih preview", lalu klik garis preview biru di 3D agar jadi merah (tidak dipasang).';
   else inf.textContent=(WP.pickMode?'Mode pilih AKTIF — ketuk potongan di 3D. ':'')+'Aktif: '+(nTot-WP.skip.size)+' biru, di-skip: '+WP.skip.size+' merah.';
  }
 }
 function pvBuild(){
  pvClear();WP.pvDirty=false;
  if(WP.pvVer!==W.ver)WP.skip.clear();
  WP.pvVer=W.ver;WP.pvF=OD.F;
  if(!W.mask||!W.n){syncPickUI(0);return;}
  try{const r=wandBuild(true);if(r.err){syncPickUI(0);wmsg(r.err);return;}
   if(r.POS_B.length){
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(r.POS_B,3));g.setIndex(new THREE.BufferAttribute(new Uint32Array(r.IDX_B),1));
    const eg=new THREE.EdgesGeometry(g,25);g.dispose();
    const l=new THREE.LineSegments(eg,new THREE.LineBasicMaterial({color:0x4cd9ff,depthTest:false,transparent:true}));l.renderOrder=23;l.frustumCulled=false;scene.add(l);WP.pv=l;
   }
   if(r.POS_R.length){
    const gR=new THREE.BufferGeometry();gR.setAttribute('position',new THREE.Float32BufferAttribute(r.POS_R,3));gR.setIndex(new THREE.BufferAttribute(new Uint32Array(r.IDX_R),1));
    const egR=new THREE.EdgesGeometry(gR,25);gR.dispose();
    const lR=new THREE.LineSegments(egR,new THREE.LineBasicMaterial({color:0xff3b3b,depthTest:false,transparent:true}));lR.renderOrder=24;lR.frustumCulled=false;scene.add(lR);WP.pvRed=lR;
   }
   for(const h of r.HITS){
    const hg=new THREE.BufferGeometry();hg.setAttribute('position',new THREE.Float32BufferAttribute(h.pos,3));hg.setIndex(new THREE.BufferAttribute(new Uint32Array(h.idx),1));
    const hm=new THREE.Mesh(hg,pvHitMat);hm.userData.uIdx=h.uIdx;hm.frustumCulled=false;hm.renderOrder=-1;WP.pvHitGrp.add(hm);
   }
   syncPickUI(r.nU);
  }catch(err){fail('Preview objek',err);}}
 (function pvLoop(){requestAnimationFrame(pvLoop);const vis=on()&&S.panel==='wand'&&$s('w_act').value==='obj'&&W.n>0;
  if(!vis){if(WP.pv)WP.pv.visible=false;if(WP.pvRed)WP.pvRed.visible=false;WP.pvHitGrp.visible=false;return;}
  if(WP.pvDirty||WP.pvVer!==W.ver||WP.pvF!==OD.F)pvBuild();
  if(WP.pv)WP.pv.visible=true;
  if(WP.pvRed)WP.pvRed.visible=true;
  WP.pvHitGrp.visible=WP.pickMode&&$s('w_pm').value!=='bend';})();
 $s('w_psel').onclick=()=>{WP.pickMode=!WP.pickMode;syncPickUI(WP.pvHitGrp.children.length);wmsg(WP.pickMode?'Mode pilih preview HIDUP: klik potongan biru di 3D untuk tandai merah (tidak dipasang).':'Mode pilih preview dimatikan.');};
 $s('w_pclr').onclick=()=>{WP.skip.clear();pvBuild();wmsg('Semua potongan merah dikembalikan jadi biru.');};
 $s('w_bst').onchange=()=>{wandAct();pvDirtyReset();};
 $s('w_bsc').onchange=pvDirtyReset;
 $s('w_bvm').value=BVC.mode;$s('w_bvs').checked=!!BVC.smooth;$s('w_bvp').checked=!!BVC.post;
 $s('w_bva').checked=!!BVC.adapt;$s('w_bvt').value=String(BVC.atol);if($s('w_bvt').selectedIndex<0)$s('w_bvt').value='0.015';
 $s('w_bva').onchange=e=>{BVC.adapt=e.target.checked;saveBV();};$s('w_bvt').onchange=e=>{BVC.atol=+e.target.value;saveBV();};
 $s('w_bvm').onchange=e=>{BVC.mode=e.target.value;saveBV();};$s('w_bvs').onchange=e=>{BVC.smooth=e.target.checked;saveBV();};$s('w_bvp').onchange=e=>{BVC.post=e.target.checked;saveBV();};
 $s('w_bsa').oninput=e=>{$s('w_bsal').textContent='Batas sudut belok: '+e.target.value+'\u00b0';pvDirtyReset();};
 ['w_ht','w_off','w_bt','w_rt','w_yaw'].forEach(id=>$s(id).addEventListener('input',pvDirty));
 ['w_d','w_len','w_gap'].forEach(id=>$s(id).addEventListener('input',pvDirtyReset));
 ['w_pm','w_pre'].forEach(id=>$s(id).addEventListener('change',pvDirtyReset));
 $s('w_act').addEventListener('change',pvDirty);
 $s('w_nb').addEventListener('change',pvDirty);
 $s('w_yaw').addEventListener('input',e=>{$s('w_yl').textContent='Rotasi: '+e.target.value+'\u00b0';});
 // ----- TEMPEL KE TERRAIN: tiap titik objek pasangan digeser sebesar selisih tinggi tanah (sekarang - saat dicatat) -----
 function hAtY(Y,x,z){const GX=OD.F.GX,GZ=OD.F.GZ,Wg=GX.length,Hg=GZ.length;
  const i=Math.min(Wg-2,Math.max(0,lb(GX,x)-1)),j=Math.min(Hg-2,Math.max(0,lb(GZ,z)-1));
  const tx=Math.min(1,Math.max(0,(x-GX[i])/(GX[i+1]-GX[i]))),tz=Math.min(1,Math.max(0,(z-GZ[j])/(GZ[j+1]-GZ[j])));
  return Y[j*Wg+i]*(1-tx)*(1-tz)+Y[j*Wg+i+1]*tx*(1-tz)+Y[(j+1)*Wg+i]*(1-tx)*tz+Y[(j+1)*Wg+i+1]*tx*tz;}
 function wBase(m){if(WP.curFlat)m.userData.flatPre=WP.curFlat;if(WP.pendRec){WP.pendRec.ob=m;FREC.push(WP.pendRec);WP.pendRec=null;}m.userData.gY0=Array.from(OD.F.Y,v=>Math.round(v*1e4)/1e4);m.userData.gW=OD.F.GX.length;m.userData.gH=OD.F.GZ.length;m.userData.gP=[m.position.x,m.position.y,m.position.z];}
 $s('w_snap').onclick=()=>{
  // Dihitung per KOLOM (posisi di peta atas, sel 0,12 m), bukan per potongan: semua titik di satu kolom (atas sampai bawah tiang) dapat angkat yang sama persis,
  // jadi bentuk tiang tidak melar. Kolom yang alasnya paling dekat tanah di sekitarnya (tiang) pakai angkatnya sendiri; kolom yang melayang (palang) ikut
  // rata-rata tiang di dekatnya. Hasilnya absolut dari tanah sekarang, jadi jalan juga untuk objek lama dan setelah sculpt.
  const C=.12,keyOf=(i,j)=>(i+30000)*60000+(j+30000),rs=Math.ceil(.25/C),rb=Math.ceil(1/C);
  let nM=0,nC=0;
  WP.placed.forEach(m=>{
   if(m.parent!==scene||!m.geometry||!m.geometry.attributes.position)return;
   const g=m.geometry,A=g.attributes.position,P=A.array,nv=A.count,px=m.position.x,py=m.position.y,pz=m.position.z;
   const cm=new Map(),cl=[];
   for(let v=0;v<nv;v++){const i=Math.floor((P[v*3]+px)/C),j=Math.floor((P[v*3+2]+pz)/C),k=keyOf(i,j);let c=cm.get(k);
    if(!c){c={i,j,vs:[],lo:1e9,lv:-1};cm.set(k,c);cl.push(c);}c.vs.push(v);if(P[v*3+1]<c.lo){c.lo=P[v*3+1];c.lv=v;}}
   cl.forEach(c=>{c.h=c.lo+py-hAt(P[c.lv*3]+px,P[c.lv*3+2]+pz);});   // tinggi titik terendah kolom di atas tanah
   const minIn=(c,r)=>{let bb=1e9;for(let a=-r;a<=r;a++)for(let d=-r;d<=r;d++){const o=cm.get(keyOf(c.i+a,c.j+d));if(o&&o.h<bb)bb=o.h;}return bb;};
   cl.forEach(c=>{c.hs=minIn(c,rs);c.hb=minIn(c,rb);c.anc=c.hs<=c.hb+.12;c.lift=c.anc?-c.hs:0;});
   cl.forEach(c=>{if(c.anc)return;let sm=0,w=0;
    for(let a=-rb;a<=rb;a++)for(let d=-rb;d<=rb;d++){const o=cm.get(keyOf(c.i+a,c.j+d));if(o&&o.anc){const q=1/((a*a+d*d)||.25);sm+=o.lift*q;w+=q;}}
    c.lift=w?sm/w:0;});
   let ch=false;
   cl.forEach(c=>{const l=c.lift;if(Math.abs(l)<1e-4)return;for(let k=0;k<c.vs.length;k++)P[c.vs[k]*3+1]+=l;nC++;ch=true;});
   if(ch){A.needsUpdate=true;g.boundingSphere=null;g.boundingBox=null;nM++;}
  });
  wmsg(nC?nC+' kolom digeser ke tinggi tanah (di '+nM+' objek pasangan).':'Semua objek pasangan sudah menempel ke terrain.');
 };
 $s('w_odel').onclick=()=>{const wi=WP.placed.map(o=>o.parent===scene).lastIndexOf(true),m=wi<0?null:WP.placed.splice(wi,1)[0];if(!m){wmsg('Tidak ada objek pasangan untuk dihapus.');return;}scene.remove(m);m.geometry.dispose();if(!m.userData.tplMat)m.material.dispose();const i=objs.indexOf(m);if(i>=0)objs.splice(i,1);if(OD.sel===m)OD.sel=null;refresh();wmsg('Objek pasangan terakhir dihapus.');};
 // ----- EDITOR PRESET (tahap 2): viewport kotak-kotak dengan gizmo geser/putar/skala, bevel, warna per bagian -----
 const PE={el:null,open:false,parts:[],cur:-1,len:1,editId:null,renderer:null,scene:null,cam:null,tc:null,meshes:[],raf:0,drag:false,
  target:new THREE.Vector3(.5,.4,0),sph:{r:4,th:.9,ph:1.15},grid:null,line:null,ptr:new Map(),moved:0,pinch:0};
 const PEF=['x','y','z','sx','sy','sz','rx','ry','rz'],r3=v=>Math.round(v*1000)/1000,hex2=c=>'#'+c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
 const peNewPart=(n,x)=>({n:'Kotak '+n,x,y:.15,z:0,sx:.3,sy:.3,sz:.3,rx:0,ry:0,rz:0,bv:0,col:'#b5a08a'});
 function peBuild(){
  const st=document.createElement('style');
  st.textContent='#pe{position:fixed;inset:0;z-index:100;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center}#pe[hidden]{display:none}'
  +'#pe .box{background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:10px;width:min(980px,98vw);height:min(660px,96vh);display:flex;overflow:hidden}'
  +'#pe .vp{flex:1;min-width:0;min-height:0;position:relative;background:#20242a}#pe .vp canvas{width:100%;height:100%;display:block;touch-action:none}'
  +'#pe .tb{position:absolute;left:6px;top:6px;display:flex;gap:4px;align-items:center;flex-wrap:wrap}#pe .tb button{min-height:30px;padding:3px 8px;font-size:12px}#pe .tb button.on{border-color:#4c8dff;background:rgba(76,141,255,.3)}#pe .tb label{font-size:12px;color:#ddd;width:auto}'
  +'#pe .side{width:300px;overflow:auto;padding:8px;border-left:1px solid var(--line);font-size:12px;box-sizing:border-box}'
  +'#pe .pl div{padding:4px 6px;border:1px solid var(--line);border-radius:4px;margin:2px 0;cursor:pointer}#pe .pl div.sel{background:rgba(76,141,255,.25)}'
  +'#pe .g3{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}#pe .g3 label,#pe .side label.f{display:block;font-size:11px;width:auto;font-weight:400}'
  +'#pe input[type=number],#pe input[type=text],#pe select{width:100%;min-width:0;background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:4px;padding:4px;box-sizing:border-box}'
  +'#pe input[type=range]{width:100%}#pe input[type=color]{width:100%;height:30px;padding:0}#pe h4{margin:8px 0 2px}#pe .row{display:flex;gap:4px;align-items:center;margin:4px 0}'
  +'@media(max-width:720px){#pe .box{flex-direction:column}#pe .side{width:auto;border-left:0;border-top:1px solid var(--line);height:50%;flex:none}}';
  document.head.appendChild(st);
  const g3=(t,p)=>'<h4>'+t+'</h4><div class="g3">'+p.map(([k,l])=>'<label>'+l+'<input type="number" id="pe_'+k+'" step="0.05"></label>').join('')+'</div>';
  const el=document.createElement('div');el.id='pe';el.hidden=true;
  el.innerHTML='<div class="box"><div class="vp"><canvas id="pe_cv"></canvas><div class="tb"><button id="pe_mt" class="on">Geser</button><button id="pe_mr">Putar</button><button id="pe_ms">Skala</button><label><input type="checkbox" id="pe_sn"> Snap</label></div></div>'
  +'<div class="side"><label class="f">Nama preset<input type="text" id="pe_name" placeholder="mis. Pagar kayu"></label><label class="f">Panjang preset (m)<input type="number" id="pe_len" step="0.05" min="0.1"></label>'
  +'<h4>Bagian (kotak)</h4><div class="pl" id="pe_list"></div><div class="row"><button id="pe_add">+ Kotak</button><button id="pe_dup">Duplikat</button><button id="pe_rm">Hapus</button></div>'
  +'<div id="pe_sel"><label class="f">Nama bagian<input type="text" id="pe_pn"></label>'+g3('Posisi (y = pusat)',[['x','X'],['y','Y'],['z','Z']])+g3('Ukuran',[['sx','Panjang'],['sy','Tinggi'],['sz','Tebal']])+g3('Rotasi (°)',[['rx','X'],['ry','Y'],['rz','Z']])
  +'<h4 id="pe_bvl">Bevel: 0.00 m</h4><input type="range" id="pe_bv" min="0" max="0.5" step="0.01" value="0">'
  +'<h4>Warna</h4><div class="row"><select id="pe_mat"></select></div><div class="row"><input type="color" id="pe_col" value="#b5a08a"></div>'
  +'<label class="f"><input type="checkbox" id="pe_nb"> Tidak di-bend (kaku)</label></div>'
  +'<div class="row" style="margin-top:10px"><button id="pe_save" style="font-weight:600;flex:1">Simpan preset</button><button id="pe_cancel" style="flex:1">Batal</button></div><div id="pe_msg" style="min-height:16px;opacity:.8"></div></div></div>';
  document.body.appendChild(el);PE.el=el;
  // three: scene, kamera, gizmo
  const cv=$s('pe_cv'),R=new THREE.WebGLRenderer({canvas:cv,antialias:true});R.setPixelRatio(Math.min(2,window.devicePixelRatio||1));R.setClearColor(0x20242a);PE.renderer=R;
  const sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(50,1,.05,200);PE.scene=sc;PE.cam=cam;
  sc.add(new THREE.AmbientLight(0xffffff,.65));const dl2=new THREE.DirectionalLight(0xffffff,.8);dl2.position.set(3,5,4);sc.add(dl2);
  PE.grid=new THREE.GridHelper(12,24,0x666b73,0x3a3f46);sc.add(PE.grid);
  PE.line=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xffd23f,depthTest:false}));PE.line.renderOrder=5;sc.add(PE.line);
  if(THREE.TransformControls){const tc=new THREE.TransformControls(cam,cv);tc.setSize(.8);sc.add(tc);PE.tc=tc;
   tc.addEventListener('dragging-changed',e=>{PE.drag=e.value;if(!e.value)peCommitScale();});tc.addEventListener('objectChange',peRead);}
  else $s('pe_msg').textContent='Gizmo gagal dimuat: pakai kolom angka untuk mengatur kotak.';
  // orbit: seret = putar, cubit/roda = zoom
  cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);PE.ptr.set(e.pointerId,{x:e.clientX,y:e.clientY});if(PE.ptr.size===1)PE.moved=0;if(PE.ptr.size===2)PE.pinch=peDist();});
  cv.addEventListener('pointermove',e=>{const p=PE.ptr.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;PE.moved+=Math.abs(dx)+Math.abs(dy);
   if(PE.drag)return;
   if(PE.ptr.size===1){PE.sph.th-=dx*.01;PE.sph.ph=Math.min(3.08,Math.max(.06,PE.sph.ph-dy*.01));}
   else if(PE.ptr.size===2){const d=peDist();if(PE.pinch>0)PE.sph.r=Math.min(40,Math.max(.4,PE.sph.r*PE.pinch/d));PE.pinch=d;}});
  const up=e=>{const was=PE.ptr.size;PE.ptr.delete(e.pointerId);if(was===1&&PE.moved<6&&!PE.drag&&e.type==='pointerup')pePick(e);};
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  cv.addEventListener('wheel',e=>{e.preventDefault();PE.sph.r=Math.min(40,Math.max(.4,PE.sph.r*Math.exp(e.deltaY*.001)));},{passive:false});
  window.addEventListener('resize',()=>{if(PE.open)peResize();});
  // kontrol
  const mode=m=>{if(PE.tc)PE.tc.setMode(m);$s('pe_mt').classList.toggle('on',m==='translate');$s('pe_mr').classList.toggle('on',m==='rotate');$s('pe_ms').classList.toggle('on',m==='scale');};
  $s('pe_mt').onclick=()=>mode('translate');$s('pe_mr').onclick=()=>mode('rotate');$s('pe_ms').onclick=()=>mode('scale');
  $s('pe_sn').onchange=e=>{if(!PE.tc)return;const on=e.target.checked;PE.tc.setTranslationSnap(on?.05:null);PE.tc.setRotationSnap(on?THREE.MathUtils.degToRad(5):null);PE.tc.setScaleSnap(on?.05:null);};
  $s('pe_len').oninput=e=>{const v=parseFloat(e.target.value);if(!(v>0))return;PE.len=v;peGuide();};
  PEF.forEach(k=>{$s('pe_'+k).oninput=e=>{const p=PE.parts[PE.cur],v=parseFloat(e.target.value);if(!p||isNaN(v))return;p[k]=k[0]==='s'?Math.max(.02,v):v;peUpdate(PE.cur,k[0]==='s');if(k[0]==='s')peBevelMax();};});
  $s('pe_pn').oninput=e=>{const p=PE.parts[PE.cur];if(!p)return;p.n=e.target.value;peList();};
  $s('pe_bv').oninput=e=>{const p=PE.parts[PE.cur];if(!p)return;p.bv=+e.target.value;$s('pe_bvl').textContent='Bevel: '+p.bv.toFixed(2)+' m';peUpdate(PE.cur,true);};
  $s('pe_col').oninput=e=>{const p=PE.parts[PE.cur];if(!p)return;p.col=e.target.value;$s('pe_mat').value='';peUpdate(PE.cur,false);};
  $s('pe_mat').onchange=e=>{const p=PE.parts[PE.cur],id=e.target.value;if(!p||!id)return;p.col=hex2(MATS[id].c);$s('pe_col').value=p.col;peUpdate(PE.cur,false);};
  $s('pe_nb').onchange=e=>{const p=PE.parts[PE.cur];if(p)p.nb=e.target.checked?1:0;};
  $s('pe_add').onclick=()=>{PE.parts.push(peNewPart(PE.parts.length+1,PE.len/2));peRebuild();peSelect(PE.parts.length-1);};
  $s('pe_dup').onclick=()=>{const p=PE.parts[PE.cur];if(!p)return;const c={...p,n:p.n+' salinan',x:r3(p.x+.1)};PE.parts.push(c);peRebuild();peSelect(PE.parts.length-1);};
  $s('pe_rm').onclick=()=>{if(PE.cur<0)return;if(PE.parts.length<2){$s('pe_msg').textContent='Minimal satu bagian.';return;}PE.parts.splice(PE.cur,1);peRebuild();peSelect(Math.min(PE.cur,PE.parts.length-1));};
  $s('pe_cancel').onclick=peClose;
  $s('pe_save').onclick=peSave;
 }
 const peDist=()=>{const a=[...PE.ptr.values()];return a.length<2?0:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);};
 function peResize(){const vp=PE.renderer.domElement.parentNode,w=Math.max(50,vp.clientWidth),h=Math.max(50,vp.clientHeight);PE.renderer.setSize(w,h,false);PE.cam.aspect=w/h;PE.cam.updateProjectionMatrix();}
 function peGuide(){PE.grid.position.x=PE.len/2;PE.line.geometry.setAttribute('position',new THREE.Float32BufferAttribute([0,.003,0,PE.len,.003,0],3));PE.target.x=PE.len/2;}
 function peGeo(p){const r=partRaw(p,null),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(r.pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(r.nor,3));g.setIndex(r.idx);return g;}
 function peApply(m,p){m.position.set(p.x,p.y,p.z);m.rotation.set(THREE.MathUtils.degToRad(p.rx||0),THREE.MathUtils.degToRad(p.ry||0),THREE.MathUtils.degToRad(p.rz||0),'XYZ');m.scale.set(1,1,1);m.material.color.set(p.col);}
 function peRebuild(){if(PE.tc)PE.tc.detach();PE.meshes.forEach(m=>{PE.scene.remove(m);m.geometry.dispose();m.material.dispose();});PE.meshes=PE.parts.map((p,i)=>{const m=new THREE.Mesh(peGeo(p),new THREE.MeshStandardMaterial({roughness:.8,emissive:0x000000}));m.userData.i=i;peApply(m,p);PE.scene.add(m);return m;});peList();}
 function peUpdate(i,geo){const m=PE.meshes[i],p=PE.parts[i];if(!m)return;if(geo){m.geometry.dispose();m.geometry=peGeo(p);}peApply(m,p);}
 function peList(){const l=$s('pe_list');l.innerHTML='';PE.parts.forEach((p,i)=>{const d=document.createElement('div');d.textContent=p.n;if(i===PE.cur)d.className='sel';d.onclick=()=>peSelect(i);l.appendChild(d);});}
 function peBevelMax(){const p=PE.parts[PE.cur];if(!p)return;const mx=Math.max(.01,Math.min(p.sx,p.sy,p.sz)/2);$s('pe_bv').max=mx;if(p.bv>mx){p.bv=mx;peUpdate(PE.cur,true);}$s('pe_bv').value=p.bv;$s('pe_bvl').textContent='Bevel: '+(p.bv||0).toFixed(2)+' m';}
 function peFields(){const p=PE.parts[PE.cur];$s('pe_sel').hidden=!p;if(!p)return;PEF.forEach(k=>{$s('pe_'+k).value=r3(p[k]||0);});$s('pe_pn').value=p.n;$s('pe_col').value=p.col;$s('pe_nb').checked=!!p.nb;
  const hx=c=>hex2(MATS[c].c),mt=MID.find(id=>hx(id)===p.col);$s('pe_mat').value=mt||'';peBevelMax();}
 function peSelect(i){PE.cur=i;peList();peFields();PE.meshes.forEach((m,k)=>m.material.emissive.setHex(k===i?0x223355:0));if(PE.tc){if(i>=0&&PE.meshes[i])PE.tc.attach(PE.meshes[i]);else PE.tc.detach();}}
 function peRead(){const m=PE.meshes[PE.cur],p=PE.parts[PE.cur];if(!m||!p)return;const d=THREE.MathUtils.radToDeg;p.x=r3(m.position.x);p.y=r3(m.position.y);p.z=r3(m.position.z);p.rx=r3(d(m.rotation.x));p.ry=r3(d(m.rotation.y));p.rz=r3(d(m.rotation.z));
  ['x','y','z','rx','ry','rz'].forEach(k=>{$s('pe_'+k).value=p[k];});}
 function peCommitScale(){const m=PE.meshes[PE.cur],p=PE.parts[PE.cur];if(!m||!p)return;const s=m.scale;if(Math.abs(s.x-1)+Math.abs(s.y-1)+Math.abs(s.z-1)<1e-6)return;
  p.sx=Math.max(.02,r3(p.sx*s.x));p.sy=Math.max(.02,r3(p.sy*s.y));p.sz=Math.max(.02,r3(p.sz*s.z));s.set(1,1,1);m.geometry.dispose();m.geometry=peGeo(p);peFields();}
 function pePick(e){const cv=PE.renderer.domElement,r=cv.getBoundingClientRect(),ms=new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1),rc=new THREE.Raycaster();rc.setFromCamera(ms,PE.cam);
  const h=rc.intersectObjects(PE.meshes,false)[0];if(h)peSelect(h.object.userData.i);}
 function peLoop(){if(!PE.open)return;PE.raf=requestAnimationFrame(peLoop);const s=PE.sph,t=PE.target;
  PE.cam.position.set(t.x+s.r*Math.sin(s.ph)*Math.sin(s.th),t.y+s.r*Math.cos(s.ph),t.z+s.r*Math.sin(s.ph)*Math.cos(s.th));PE.cam.lookAt(t);PE.renderer.render(PE.scene,PE.cam);}
 function peClose(){PE.open=false;cancelAnimationFrame(PE.raf);if(PE.tc)PE.tc.detach();PE.el.hidden=true;}
 function openPE(base){
  if(!PE.el)peBuild();
  PE.editId=base&&WP.user.some(p=>p.id===base.id)?base.id:null;
  const b=base?JSON.parse(JSON.stringify(base)):{name:'',len:1,parts:[{...peNewPart(1,.5),sx:1,sy:.3,sz:.3}]};
  PE.parts=b.parts.map(q=>({rx:0,ry:0,rz:0,bv:0,...q}));PE.len=b.len;
  $s('pe_name').value=base&&!PE.editId?b.name+' (salinan)':b.name;$s('pe_len').value=b.len;$s('pe_msg').textContent='';
  const sel=$s('pe_mat');sel.innerHTML='<option value="">Warna manual</option>'+MID.map(id=>'<option value="'+id+'">'+id+'</option>').join('');
  PE.sph={r:Math.max(3,b.len*2.2),th:.9,ph:1.15};PE.el.hidden=false;PE.open=true;peResize();peGuide();peRebuild();peSelect(0);cancelAnimationFrame(PE.raf);peLoop();}
 function peSave(){
  const name=$s('pe_name').value.trim(),msg=$s('pe_msg');
  if(!name){msg.textContent='Isi nama preset dulu.';return;}
  if(!PE.parts.length){msg.textContent='Minimal satu bagian.';return;}
  if(!(PE.len>0)){msg.textContent='Panjang preset harus lebih dari 0.';return;}
  const pre={id:PE.editId||'u'+Date.now().toString(36),name,len:PE.len,parts:PE.parts.map(q=>{const o={...q};if(!o.nb)delete o.nb;return o;})};
  const next=PE.editId?WP.user.map(p=>p.id===PE.editId?pre:p):WP.user.concat([pre]);
  try{localStorage.setItem(PRE_KEY,JSON.stringify(next));}catch(e){msg.textContent='Gagal menyimpan: '+e.message;throw e;}
  WP.user=next;WP.sel=pre.id;fillPre();applyPre();peClose();wmsg('Preset "'+name+'" disimpan.');}
 $s('w_pnew').onclick=()=>openPE(null);
 $s('w_pedit').onclick=()=>openPE(curPre());


 // ----- EKSPOR / IMPOR PRESET: cadangan ke file .json (localStorage browser gampang hilang kalau data situs dihapus / ganti alamat / ganti browser) -----
 {
  try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();}catch(e){}
  const bar=document.createElement('div');bar.className='row';
  bar.innerHTML='<button id="w_pexp" style="flex:1" title="Simpan semua preset buatan sendiri ke file">Ekspor preset</button><button id="w_pimp" style="flex:1" title="Muat preset dari file">Impor preset</button>';
  const fi=document.createElement('input');fi.type='file';fi.accept='.json,application/json';fi.hidden=true;bar.appendChild(fi);
  $s('w_pnew').parentNode.after(bar);
  const num=v=>typeof v==='number'&&isFinite(v);
  const clean=q=>{if(!q||typeof q!=='object'||typeof q.name!=='string'||!q.name.trim()||!num(q.len)||q.len<=0||!Array.isArray(q.parts)||!q.parts.length)return null;
   const parts=[];for(const p of q.parts){if(!p||!['x','y','z','sx','sy','sz'].every(k=>num(p[k])))return null;
    const o={n:String(p.n||'Kotak'),x:p.x,y:p.y,z:p.z,sx:Math.max(.02,p.sx),sy:Math.max(.02,p.sy),sz:Math.max(.02,p.sz),rx:+p.rx||0,ry:+p.ry||0,rz:+p.rz||0,bv:Math.max(0,+p.bv||0),col:/^#[0-9a-f]{6}$/i.test(p.col||'')?p.col:'#b5a08a'};
    if(p.nb)o.nb=1;parts.push(o);}
   return {id:typeof q.id==='string'&&q.id&&!q.id.startsWith('obj:')?q.id:'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),name:q.name.trim(),len:q.len,parts};};
  $s('w_pexp').onclick=()=>{
   if(!WP.user.length){wmsg('Belum ada preset buatan sendiri untuk diekspor.');return;}
   const blob=new Blob([JSON.stringify({chubby_presets:1,presets:WP.user},null,1)],{type:'application/json'}),a=document.createElement('a');
   a.href=URL.createObjectURL(blob);a.download='preset_pagar_wand.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
   wmsg(WP.user.length+' preset diekspor ke preset_pagar_wand.json.');};
  $s('w_pimp').onclick=()=>{fi.value='';fi.click();};
  fi.onchange=()=>{const f=fi.files[0];if(!f)return;const rd=new FileReader();
   rd.onerror=()=>wmsg('File tidak bisa dibaca.');
   rd.onload=()=>{let j;try{j=JSON.parse(rd.result);}catch(e){wmsg('File bukan JSON yang valid.');return;}
    const arr=Array.isArray(j)?j:Array.isArray(j.presets)?j.presets:[j];
    const ok=arr.map(clean).filter(Boolean);
    if(!ok.length){wmsg('Tidak ada preset yang valid di file itu.');return;}
    let next=WP.user.slice();
    ok.forEach(p=>{const i=next.findIndex(q=>q.id===p.id);if(i>=0)next[i]=p;else next.push(p);});
    try{localStorage.setItem(PRE_KEY,JSON.stringify(next));}catch(e){wmsg('Gagal menyimpan: '+e.message);return;}
    WP.user=next;WP.sel=ok[0].id;fillPre();applyPre();
    wmsg(ok.length+' preset diimpor'+(ok.length<arr.length?' ('+(arr.length-ok.length)+' dilewati karena tidak valid)':'')+'. Dipilih: "'+ok[0].name+'".');};
   rd.readAsText(f);};
 }

};
