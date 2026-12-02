// texpanel.js - UI tab Texturing, dipisah dari editor_rumput.html: kuas cat, kuas detail/efek,
// magic wand cat, pola/stempel, garis jalan, jembatan bot.js. Muat SEBELUM skrip utama.
// TP = penghubung ke variabel skrip utama (yang bisa berubah dibaca lewat TP.nama).
window.TexPanel=function(TP){
const {GU,MATS,MID,clearFx,clearPaint,detSave,ensureDet,gen,grp,later}=TP;
 const $p=id=>document.getElementById(id),dockT=$p('texdock'),toolsT=$p('tools');
 const P={fx:0,tool:'brush',mode:'paint',R:1,s:50,down:false,pid:null,last:null,timer:0,moved:false,hp:null};
 const pm=t=>{$p('pmsg').textContent=t;$p('bt').textContent=t;};
 const onP=()=>document.body.dataset.tab==='tex'&&!document.body.classList.contains('closed')&&!dockT.classList.contains('collapsed');
 const ringGeo=new THREE.BufferGeometry();ringGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(65*3),3));
 const ring=new THREE.Line(ringGeo,new THREE.LineBasicMaterial({color:0x66ccff,depthTest:false,transparent:true}));ring.renderOrder=23;ring.frustumCulled=false;ring.visible=false;scene.add(ring);
 function ringUpd(){if(!P.hp)return;const a=ringGeo.attributes.position.array;for(let k=0;k<=64;k++){const t=k/64*Math.PI*2;a[k*3]=P.hp.x+Math.cos(t)*P.R;a[k*3+1]=P.hp.y+.06;a[k*3+2]=P.hp.z+Math.sin(t)*P.R;}ringGeo.attributes.position.needsUpdate=true;}
 const RP={pick:'wand'};
 const isWandTool=()=>P.tool==='wand'||P.tool==='stamp'||(P.tool==='road'&&RP.pick==='wand');
 const setSt=t=>{$p('pw_stat').textContent=t;$p('rd_stat').textContent=t;};
 function rdPickUi(){
  $p('rd_pw').hidden=RP.pick!=='wand';$p('rd_pb').hidden=RP.pick!=='brush';
  const w=RP.pick==='wand';
  $p('toolhint').textContent=w?'Ketuk area bahan di terrain untuk memilih jalan (geser untuk memutar kamera), lalu tekan Buat jalan.':'Geser di terrain untuk menandai area jalan. Geser di luar terrain memutar kamera. Pilih Hapus area untuk mengurangi.';
  pm(w?'Garis jalan: ketuk bahan jalan dengan magic wand, lalu Buat jalan.':'Garis jalan: warnai area jalan dengan kuas, lalu Buat jalan.');
 }
 const PW={raw:null,filt:null,texD:null,tex:null,mesh:null,mat:null,Wp:0,nRaw:0,nFilt:0,refY:0,hasTapY:false,minY:0,maxY:0,lastF:null,k0:0};
 const lbP=(arr,v)=>{let a=0,b=arr.length;while(a<b){const m=(a+b)>>1;if(arr[m]<v)a=m+1;else b=m;}return a;};
 function hAtP(x,z){
  const GX=TP.F.GX,GZ=TP.F.GZ,Wg=GX.length,Hg=GZ.length,Y=TP.F.Y;
  const i=Math.min(Wg-2,Math.max(0,lbP(GX,x)-1)),j=Math.min(Hg-2,Math.max(0,lbP(GZ,z)-1));
  const tx=Math.min(1,Math.max(0,(x-GX[i])/(GX[i+1]-GX[i]))),tz=Math.min(1,Math.max(0,(z-GZ[j])/(GZ[j+1]-GZ[j])));
  return Y[j*Wg+i]*(1-tx)*(1-tz)+Y[j*Wg+i+1]*tx*(1-tz)+Y[(j+1)*Wg+i]*(1-tx)*tz+Y[(j+1)*Wg+i+1]*tx*tz;
 }
 function pwEnsureTex(Wp){
  if(PW.tex&&PW.Wp===Wp)return;
  if(PW.tex)PW.tex.dispose();
  PW.Wp=Wp;
  PW.raw=new Uint8Array(Wp*Wp);PW.filt=new Uint8Array(Wp*Wp);PW.texD=new Uint8Array(Wp*Wp*4);
  const t=new THREE.DataTexture(PW.texD,Wp,Wp,THREE.RGBAFormat);
  t.magFilter=t.minFilter=THREE.NearestFilter;t.generateMipmaps=false;t.needsUpdate=true;PW.tex=t;
  if(!PW.mat){
   PW.mat=new THREE.ShaderMaterial({
    uniforms:{uMask:{value:t},uN:{value:TP.N},uPPT:{value:TP.PPT},uWp:{value:Wp}},
    vertexShader:'varying vec2 vXZ;void main(){vXZ=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:'uniform sampler2D uMask;uniform float uN,uPPT,uWp;varying vec2 vXZ;void main(){vec2 gc=clamp(vXZ+vec2(uN*0.5),vec2(0.0),vec2(uN-0.0001));vec2 pp=min(floor(gc*uPPT),vec2(uWp-1.0));vec4 m=texture2D(uMask,(pp+0.5)/uWp);if(m.r<0.5&&m.g<0.5)discard;if(m.r>0.5){float e=0.0;if(pp.x<=0.5||texture2D(uMask,(pp+vec2(-1.0,0.0)+0.5)/uWp).r<0.5)e=1.0;if(pp.x>=uWp-1.5||texture2D(uMask,(pp+vec2(1.0,0.0)+0.5)/uWp).r<0.5)e=1.0;if(pp.y<=0.5||texture2D(uMask,(pp+vec2(0.0,-1.0)+0.5)/uWp).r<0.5)e=1.0;if(pp.y>=uWp-1.5||texture2D(uMask,(pp+vec2(0.0,1.0)+0.5)/uWp).r<0.5)e=1.0;gl_FragColor=e>0.5?vec4(0.85,0.98,1.0,0.88):vec4(0.10,0.82,1.0,0.36);}else{gl_FragColor=vec4(1.0,0.38,0.22,0.16);}}',
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3
   });
  }else{PW.mat.uniforms.uMask.value=t;PW.mat.uniforms.uN.value=TP.N;PW.mat.uniforms.uPPT.value=TP.PPT;PW.mat.uniforms.uWp.value=Wp;}
  if(!PW.mesh&&TP.gGeo){PW.mesh=new THREE.Mesh(TP.gGeo,PW.mat);PW.mesh.frustumCulled=false;PW.mesh.renderOrder=6;PW.mesh.visible=false;scene.add(PW.mesh);}
 }
 function pwSyncLabels(){
  const hm=+$p('pw_hmax').value,dm=+$p('pw_dmax').value,onF=$p('pw_fh').checked,refM=$p('pw_ref').value;
  $p('pw_fbox').hidden=!onF;
  if(document.activeElement!==$p('pw_hnum'))$p('pw_hnum').value=hm.toFixed(2);
  if(document.activeElement!==$p('pw_dnum'))$p('pw_dnum').value=dm.toFixed(2);
  const fmt=v=>(v>0?'+':'')+v.toFixed(2)+' m';
  const lo=Math.min(dm,hm),hi=Math.max(dm,hm);
  const rn=refM==='peak'?'puncak area':refM==='valley'?'dasar area':refM==='tap'?'titik diklik':'tanah dasar (0 m)';
  $p('pw_fhint').textContent='Ambil rentang '+fmt(lo)+' s/d '+fmt(hi)+' dari '+rn+'.';
 }
 function pwRefilter(){
  const Wp=TP.N*TP.PPT;pwEnsureTex(Wp);PW.lastF=TP.F;
  const R=PW.raw,Fl=PW.filt,TD=PW.texD,len=Wp*Wp;
  let nR=0,minY=1e9,maxY=-1e9;
  for(let i=0;i<len;i++){
   if(!R[i])continue;nR++;
   const x=i%Wp,z=(i/Wp)|0,y=hAtP((x+0.5)/TP.PPT-TP.N/2,(z+0.5)/TP.PPT-TP.N/2);
   if(y<minY)minY=y;if(y>maxY)maxY=y;
  }
  PW.nRaw=nR;PW.minY=nR?minY:0;PW.maxY=nR?maxY:0;
  const useF=P.tool==='road'?false:$p('pw_fh').checked,refM=$p('pw_ref').value;
  const hm=+$p('pw_hmax').value,dm=+$p('pw_dmax').value,lo=Math.min(dm,hm),hi=Math.max(dm,hm);
  const refY=refM==='peak'?(nR?maxY:TP.F.S):refM==='valley'?(nR?minY:TP.F.S):(refM==='tap'&&PW.hasTapY)?PW.refY:TP.F.S;
  let nF=0;
  for(let i=0;i<len;i++){
   const o=i*4;
   if(!R[i]){Fl[i]=0;TD[o]=0;TD[o+1]=0;TD[o+2]=0;TD[o+3]=0;continue;}
   let ok=true;
   if(useF){
    const x=i%Wp,z=(i/Wp)|0,y=hAtP((x+0.5)/TP.PPT-TP.N/2,(z+0.5)/TP.PPT-TP.N/2);
    ok=y>=refY+lo-1e-5&&y<=refY+hi+1e-5;
   }
   Fl[i]=ok?1:0;
   if(ok){nF++;TD[o]=255;TD[o+1]=0;}else{TD[o]=0;TD[o+1]=255;}
   TD[o+2]=0;TD[o+3]=255;
  }
  PW.nFilt=nF;if(PW.tex)PW.tex.needsUpdate=true;
  const stat=$p('pw_stat');
  if(!nR)setSt('Ketuk area bahan di terrain untuk memilih.');
  else{
   const matName=PW.k0>0?(MID[PW.k0-1]||'?'):'Top ('+gen.top+')';
   setSt(P.tool==='road'?'Terpilih: '+nF+' piksel area jalan.':'Terpilih: '+nF+' / '+nR+' piksel (tinggi '+minY.toFixed(2)+' .. '+maxY.toFixed(2)+' m, bahan '+matName+').');
  }
 }
 function pwReset(){
  if(PW.raw)PW.raw.fill(0);if(PW.filt)PW.filt.fill(0);if(PW.texD)PW.texD.fill(0);
  if(PW.tex)PW.tex.needsUpdate=true;
  PW.nRaw=0;PW.nFilt=0;PW.hasTapY=false;PW.k0=0;
  if(PW.Wp!==TP.N*TP.PPT){PW.Wp=0;if(PW.tex){PW.tex.dispose();PW.tex=null;}}
  setSt('Ketuk area bahan di terrain untuk memilih.');
 }
 function refreshSpawners(){
  if(window.__empty)return;
  if(window.__grass)window.__grass();
  if(window.__rocks)window.__rocks();
  if(window.__trees)window.__trees();
  if(window.__customAssets)window.__customAssets();
 }
 (function rt(){
  requestAnimationFrame(rt);
  const visP=onP();
  ring.visible=!!P.hp&&visP&&!isWandTool();
  if(PW.Wp&&PW.Wp!==TP.N*TP.PPT)pwReset();
  if(PW.mesh&&TP.gGeo&&PW.mesh.geometry!==TP.gGeo)PW.mesh.geometry=TP.gGeo;
  if(visP&&(P.tool==='wand'||P.tool==='road')&&PW.nRaw>0&&PW.lastF!==TP.F)pwRefilter();
  if(PW.mesh)PW.mesh.visible=visP&&(P.tool==='wand'||P.tool==='road')&&PW.nRaw>0;
  if(PW.mat){PW.mat.uniforms.uN.value=TP.N;PW.mat.uniforms.uPPT.value=TP.PPT;PW.mat.uniforms.uWp.value=TP.N*TP.PPT;}
 })();
 function hitAt(e){const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);ray.setFromCamera(mouse,cam);const h=ray.intersectObject(grp,true);return h.length?h[0].point:null;}
 const fall=t=>{const s=1-t;return s*s*(3-2*s);};   // 1 di tengah, 0 di tepi
 const ST={has:false,s:0,tx:1,tz:0,a:0};   // arah goresan yang sedang digambar (dihaluskan), s = panjang lintasan
 function stStep(ux,uz,st){
  if(!ST.has){ST.tx=ux;ST.tz=uz;ST.has=true;}
  else{let tx=ST.tx*0.7+ux*0.3,tz=ST.tz*0.7+uz*0.3;const l=Math.hypot(tx,tz);if(l<1e-3){tx=ux;tz=uz;}else{tx/=l;tz/=l;}ST.tx=tx;ST.tz=tz;}
  ST.a=Math.atan2(ST.tz,ST.tx);ST.s+=st;
 }
 function selDab(wx,wz){
  const Wp=TP.N*TP.PPT;pwEnsureTex(Wp);
  const cx=(wx+TP.N/2)*TP.PPT,cz=(wz+TP.N/2)*TP.PPT,r=P.R*TP.PPT,R=PW.raw,Fl=PW.filt,TD=PW.texD,add=$p('rd_po').value!=='sub';
  const x0=Math.max(0,Math.floor(cx-r)),x1=Math.min(Wp-1,Math.ceil(cx+r)),z0=Math.max(0,Math.floor(cz-r)),z1=Math.min(Wp-1,Math.ceil(cz+r));
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
   if(Math.hypot(x+.5-cx,z+.5-cz)>=r)continue;
   const i=z*Wp+x,o=i*4;
   if(add){R[i]=1;Fl[i]=1;TD[o]=255;TD[o+1]=0;TD[o+2]=0;TD[o+3]=255;}
   else{R[i]=0;Fl[i]=0;TD[o]=0;TD[o+1]=0;TD[o+2]=0;TD[o+3]=0;}
  }
  if(add&&!PW.nRaw)PW.nRaw=1;PW.k0=0;PW.lastF=TP.F;if(PW.tex)PW.tex.needsUpdate=true;
 }
 function dab(wx,wz){
  if(P.tool==='road'){selDab(wx,wz);return;}
  if(!TP.paintTex)return;
  const det=P.tool==='detail',fxm=P.tool==='fx',Wp=TP.N*TP.PPT,cx=(wx+TP.N/2)*TP.PPT,cz=(wz+TP.N/2)*TP.PPT,r=P.R*TP.PPT,D=TP.paintD,cur=MID.indexOf(TP.brush)+1;
  if(!det&&!fxm&&cur<=0&&P.mode!=='erase')return;
  const x0=Math.max(0,Math.floor(cx-r)),x1=Math.min(Wp-1,Math.ceil(cx+r)),z0=Math.max(0,Math.floor(cz-r)),z1=Math.min(Wp-1,Math.ceil(cz+r)),amt=P.s/100*0.4*255;
  // kunci bahan: kuas detail (termasuk mode Hapus) melewati piksel yang bahan dominannya bukan bahan di panel detail
  const dOnly=det&&$p('d_only').checked?MID.indexOf($p('d_mat').value)+1:0,topId=Math.max(0,MID.indexOf(gen.top))+1;
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
   const d=Math.hypot(x+.5-cx,z+.5-cz)/r;if(d>=1)continue;
   const o=(z*Wp+x)*4;
   if(dOnly){const id=D[o],dom=id>0&&D[o+1]>=128?id:(id>0&&D[o+3]>0?D[o+3]:topId);if(dom!==dOnly)continue;}
   if(fxm){   // peta efek: R triplanar, G POM, B stochastic, A RNM
    const c=P.fx|0;
    if(P.mode==='neat'){TP.fxD[o+c]=255;continue;}
    const a=Math.round(amt*fall(d));if(a<=0)continue;
    TP.fxD[o+c]=P.mode==='erase'?Math.max(0,TP.fxD[o+c]-a):Math.min(255,TP.fxD[o+c]+a);continue;
   }
   if(det){   // kanal B = kekuatan detail
    if(P.mode==='neat'){D[o+2]=255;continue;}
    const a=Math.round(amt*fall(d));if(a<=0)continue;
    if(P.mode==='erase'){D[o+2]=Math.max(0,D[o+2]-a);if(D[o+2]===0)TP.dirD[o+3]=0;}
    else{D[o+2]=Math.min(255,D[o+2]+a);
     if(ST.has&&(d<0.7||TP.dirD[o+3]===0)){const ex=x+.5-cx,ez=z+.5-cz;TP.dirD[o]=ST.s+(ex*ST.tx+ez*ST.tz)/TP.PPT;TP.dirD[o+1]=(-ex*ST.tz+ez*ST.tx)/TP.PPT;TP.dirD[o+2]=ST.a;TP.dirD[o+3]=1;}}
    continue;
   }
   if(P.mode==='neat'){D[o]=cur;D[o+1]=255;D[o+3]=0;continue;}
   const a=Math.round(amt*fall(d));if(a<=0)continue;
   let id=D[o],al=D[o+1],un=D[o+3];   // un = bahan alas (indeks+1) di bawah cat teratas, 0 = langsung di atas top
   if(P.mode==='erase'){al-=a;if(al<=0){if(un>0){id=un;al=255;un=0;}else{al=0;id=0;}}}
   else if(id===cur){al=Math.min(255,al+a);if(al>=255)un=0;}
   else if(id===0||al===0){id=cur;al=Math.min(255,a);un=0;}
   else if(un===cur){al-=a;if(al<=0){id=cur;al=255;un=0;}}
   else if(al>=128){un=id;id=cur;al=Math.min(255,a);}
   else{al-=2*a;if(al<=0){id=cur;al=Math.min(255,-al);un=0;}}
   D[o]=id;D[o+1]=al;D[o+3]=un;
  }
  TP.paintTex.needsUpdate=true;if(fxm&&TP.fxTex)TP.fxTex.needsUpdate=true;if(det&&TP.dirTex)TP.dirTex.needsUpdate=true;
 }
 view.addEventListener('pointerdown',e=>{
  if(!onP()||isWandTool()||P.tool==='path'||e.button>0)return;
  if(e.target.closest&&e.target.closest('#texdock'))return;
  if(P.down){e.stopImmediatePropagation();e.preventDefault();return;}
  const p=hitAt(e);if(!p)return;   // di luar terrain: biarkan memutar kamera
  e.stopImmediatePropagation();e.preventDefault();try{view.setPointerCapture(e.pointerId);}catch(_){}
  P.down=true;P.pid=e.pointerId;P.last=[p.x,p.z];P.moved=false;P.hp=p;ST.has=false;ST.s=0;ringUpd();dab(p.x,p.z);
  clearInterval(P.timer);P.timer=setInterval(()=>{if(P.down&&!P.moved&&P.mode!=='neat')dab(P.last[0],P.last[1]);P.moved=false;},90);
 },true);
 view.addEventListener('pointermove',e=>{
  if(!onP()||isWandTool()||P.tool==='path')return;
  if(P.down){if(e.pointerId!==P.pid)return;e.stopImmediatePropagation();
   const p=hitAt(e);if(!p)return;P.hp=p;ringUpd();P.moved=true;
   const dx=p.x-P.last[0],dz=p.z-P.last[1],L=Math.hypot(dx,dz),sp=P.R/4;
   if(L>=sp){const n=Math.min(40,Math.floor(L/sp));for(let s=1;s<=n;s++){stStep(dx/L,dz/L,sp);dab(P.last[0]+dx/L*sp*s,P.last[1]+dz/L*sp*s);}P.last=[P.last[0]+dx/L*sp*n,P.last[1]+dz/L*sp*n];}
   return;}
  const p=hitAt(e);if(p){P.hp=p;ringUpd();}
 },true);
 const pEnd=e=>{if(!P.down||e.pointerId!==P.pid)return;e.stopImmediatePropagation();P.down=false;clearInterval(P.timer);if(P.tool==='road'){pwRefilter();pm(PW.nFilt?'Area jalan: '+PW.nFilt+' piksel. Tekan Buat jalan.':'Area jalan kosong.');}try{view.releasePointerCapture(e.pointerId);}catch(_){}};
 view.addEventListener('pointerup',pEnd,true);view.addEventListener('pointercancel',pEnd,true);

 // ===== POLA / STEMPEL: simpan bentuk dari magic wand, tempel dengan bahan apa saja, bisa diperbesar & digandakan =====
 {
 const PK='chubby_patterns',PL=[],cfg={s:1,rot:0,nx:1,nz:1,gap:0};let cur=null,hov=null,dirty=false;
 const store=()=>{try{localStorage.setItem(PK,JSON.stringify(PL.map(p=>({name:p.name,w:p.w,h:p.h,ppt:p.ppt,bits:p.bits}))));}catch(_){pm('Pola hanya tersimpan selama sesi ini (penyimpanan browser tidak tersedia).');}};
 const pack=m=>{const b=new Uint8Array((m.length+7)>>3);for(let i=0;i<m.length;i++)if(m[i])b[i>>3]|=1<<(i&7);let t='';for(let i=0;i<b.length;i+=8192)t+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return btoa(t);};
 const unpack=(t,n)=>{const q=atob(t),m=new Uint8Array(n);for(let i=0;i<n;i++)m[i]=(q.charCodeAt(i>>3)>>(i&7))&1;return m;};
 function prep(p){const w=p.w,h=p.h,M=p.mask=unpack(p.bits,w*h),e=[],at=(x,z)=>x>=0&&z>=0&&x<w&&z<h&&M[z*w+x];
  for(let z=0;z<h;z++)for(let x=0;x<w;x++)if(M[z*w+x]){const X=x-w/2,Z=z-h/2;
   if(!at(x,z-1))e.push(X,Z,X+1,Z);if(!at(x,z+1))e.push(X,Z+1,X+1,Z+1);if(!at(x-1,z))e.push(X,Z,X,Z+1);if(!at(x+1,z))e.push(X+1,Z,X+1,Z+1);}
  p.edges=Float32Array.from(e);return p;}
 try{(JSON.parse(localStorage.getItem(PK)||'[]')||[]).forEach(o=>PL.push(prep(o)));}catch(_){}
 const L=$p('pt_list');
 function fill(sel){L.innerHTML='';L.add(new Option('- pilih pola -',-1));PL.forEach((p,i)=>L.add(new Option(p.name+' ('+(p.w/p.ppt).toFixed(1)+'x'+(p.h/p.ppt).toFixed(1)+' m)',i)));L.value=sel==null?-1:sel;cur=sel==null?null:PL[sel];dirty=true;}
 fill(null);
 $p('pt_save').onclick=()=>{
  const Wp=TP.N*TP.PPT,M=(PW.filt&&PW.nFilt&&PW.filt.length===Wp*Wp)?PW.filt:PW.raw;
  if(!M||M.length!==Wp*Wp||!(PW.nFilt||PW.nRaw)){pm('Pilih area dulu dengan magic wand.');return;}
  let x0=Wp,x1=-1,z0=Wp,z1=-1;
  for(let z=0;z<Wp;z++)for(let x=0;x<Wp;x++)if(M[z*Wp+x]){if(x<x0)x0=x;if(x>x1)x1=x;if(z<z0)z0=z;if(z>z1)z1=z;}
  if(x1<0){pm('Pilihan kosong.');return;}
  const w=x1-x0+1,h=z1-z0+1;if(w*h>4e6){pm('Area terlalu besar untuk disimpan sebagai pola.');return;}
  const m=new Uint8Array(w*h);for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)m[(z-z0)*w+x-x0]=M[z*Wp+x]?1:0;
  const p=prep({name:($p('pt_name').value||'Pola '+(PL.length+1)).trim(),w,h,ppt:TP.PPT,bits:pack(m)});PL.push(p);store();fill(PL.length-1);$p('pt_name').value='';
  pm('Pola "'+p.name+'" tersimpan ('+(w/TP.PPT).toFixed(1)+' x '+(h/TP.PPT).toFixed(1)+' m). Pilih alat Stempel untuk menempelnya.');};
 $p('pt_del').onclick=()=>{if(!cur)return;PL.splice(PL.indexOf(cur),1);store();fill(null);};
 L.onchange=()=>{const i=+L.value;cur=i>=0?PL[i]:null;dirty=true;if(cur&&P.tool!=='stamp')toolsT.querySelector('[data-tool="stamp"]').click();};
 const ui=()=>{cfg.s=+$p('pt_s').value;cfg.rot=+$p('pt_r').value;cfg.nx=Math.max(1,Math.min(8,+$p('pt_nx').value|0||1));cfg.nz=Math.max(1,Math.min(8,+$p('pt_nz').value|0||1));cfg.gap=+$p('pt_g').value;
  $p('pt_sl').textContent='Ukuran: '+cfg.s.toFixed(2)+'x';$p('pt_rl').innerHTML='Putar: '+cfg.rot+'&deg;';$p('pt_gl').textContent='Jarak (gap): '+cfg.gap.toFixed(2)+' m';dirty=true;};
 ['pt_s','pt_r','pt_nx','pt_nz','pt_g'].forEach(id=>{$p(id).addEventListener('input',ui);$p(id).addEventListener('change',ui);});
 toolsT.addEventListener('click',()=>{const st=P.tool==='stamp';
  $p('p_patsec').hidden=!(st||P.tool==='wand');$p('pt_saverow').hidden=P.tool!=='wand';$p('pt_stamprow').hidden=!st;
  if(st){$p('p_matsec').hidden=false;$p('p_brushsec').hidden=true;$p('toolhint').textContent='Stempel pola: pilih bahan dan pola, arahkan mouse ke terrain (garis putih = hasil), klik untuk menempel. Geser untuk memutar kamera.';pm(cur?'Stempel: '+cur.name:'Pilih pola dulu di daftar Pola.');}});
 // posisi tiap salinan: tersusun Jumlah X x Jumlah Z di sumbu pola (ikut putaran), jarak antar tepi = gap
 const centers=(cx,cz)=>{const pw=cur.w/cur.ppt*cfg.s,ph=cur.h/cur.ppt*cfg.s,th=cfg.rot*Math.PI/180,c=Math.cos(th),sn=Math.sin(th),r=[];
  for(let j=0;j<cfg.nz;j++)for(let i=0;i<cfg.nx;i++){const ox=(i-(cfg.nx-1)/2)*(pw+cfg.gap),oz=(j-(cfg.nz-1)/2)*(ph+cfg.gap);r.push([cx+ox*c-oz*sn,cz+ox*sn+oz*c]);}return r;};
 const MAXV=40000,pvG=new THREE.BufferGeometry();pvG.setAttribute('position',new THREE.BufferAttribute(new Float32Array(MAXV*3),3));
 const pv=new THREE.LineSegments(pvG,new THREE.LineBasicMaterial({color:0xffffff,depthTest:false,transparent:true,opacity:.95}));pv.frustumCulled=false;pv.renderOrder=1002;pv.visible=false;scene.add(pv);
 function drawPv(){
  if(!cur||!hov){pv.visible=false;return;}
  const cs=centers(hov.x,hov.z),E=cur.edges,ne=E.length/4,per=Math.max(60,Math.floor(MAXV/2/cs.length)),stride=Math.max(1,Math.ceil(ne/per)),k=cfg.s/cur.ppt,th=cfg.rot*Math.PI/180,c=Math.cos(th),sn=Math.sin(th),A=pvG.attributes.position.array;let v=0;
  for(const q of cs)for(let i=0;i<ne;i+=stride)for(let e2=0;e2<2;e2++){const lx=E[i*4+e2*2]*k,lz=E[i*4+e2*2+1]*k,x=q[0]+lx*c-lz*sn,z=q[1]+lx*sn+lz*c;A[v++]=x;A[v++]=hAtP(x,z)+.06;A[v++]=z;}
  pvG.setDrawRange(0,v/3);pvG.attributes.position.needsUpdate=true;pv.visible=true;}
 function stampAt(wx,wz){
  const id=MID.indexOf(TP.brush)+1;if(id<=0){pm('Pilih bahan dulu di palet.');return;}
  if(!cur){pm('Pilih pola dulu.');return;}if(!TP.paintTex)return;
  const Wp=TP.N*TP.PPT,th=cfg.rot*Math.PI/180,c=Math.cos(th),sn=Math.sin(th),k=cfg.s/cur.ppt,rad=Math.hypot(cur.w,cur.h)/2*k,D=TP.paintD;let n=0;
  for(const q of centers(wx,wz)){
   const x0=Math.max(0,Math.floor((q[0]-rad+TP.N/2)*TP.PPT)),x1=Math.min(Wp-1,Math.ceil((q[0]+rad+TP.N/2)*TP.PPT)),z0=Math.max(0,Math.floor((q[1]-rad+TP.N/2)*TP.PPT)),z1=Math.min(Wp-1,Math.ceil((q[1]+rad+TP.N/2)*TP.PPT));
   for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    const rx=(x+.5)/TP.PPT-TP.N/2-q[0],rz=(z+.5)/TP.PPT-TP.N/2-q[1],px=Math.floor((rx*c+rz*sn)/k+cur.w/2),pz=Math.floor((-rx*sn+rz*c)/k+cur.h/2);
    if(px<0||pz<0||px>=cur.w||pz>=cur.h||!cur.mask[pz*cur.w+px])continue;
    const o=(z*Wp+x)*4;D[o]=id;D[o+1]=255;D[o+3]=0;n++;}
  }
  TP.paintTex.needsUpdate=true;pm('Stempel "'+cur.name+'" x'+(cfg.nx*cfg.nz)+' ('+n+' piksel, '+TP.brush+').');}
 window.__stampTap=(e,o)=>{if(o!==grp)return true;const p=hitAt(e);if(p){hov={x:p.x,z:p.z};stampAt(p.x,p.z);dirty=true;}return true;};
 view.addEventListener('pointermove',e=>{if(!onP()||P.tool!=='stamp')return;const p=hitAt(e);hov=p?{x:p.x,z:p.z}:null;dirty=true;});
 view.addEventListener('pointerleave',()=>{hov=null;dirty=true;});
 (function tk(){requestAnimationFrame(tk);if(!(onP()&&P.tool==='stamp'&&cur)){pv.visible=false;return;}if(dirty){dirty=false;drawPv();}else pv.visible=!!hov;})();
 }

 // ----- alat: kuas cat / magic wand / kuas detail / kuas efek -----
 toolsT.addEventListener('click',e=>{const b=e.target.closest('button[data-tool]');if(!b)return;P.tool=b.dataset.tool;
  [...toolsT.children].forEach(c=>c.classList.toggle('on',c===b));
  $p('p_matsec').hidden=P.tool!=='brush'&&P.tool!=='wand';
  $p('p_wandsec').hidden=P.tool!=='wand';
  $p('p_detsec').hidden=P.tool!=='detail';
  $p('p_fxsec').hidden=P.tool!=='fx';
  $p('p_brushsec').hidden=P.tool==='wand'||P.tool==='road';
  $p('p_roadsec').hidden=P.tool!=='road';
  P.R=+$p(P.tool==='road'?'rd_br':'p_r').value;ringUpd();
  $p('toolhint').textContent=P.tool==='wand'?'Ketuk area cat di terrain untuk memilihnya (geser untuk memutar kamera). Pakai filter tinggi/kedalaman untuk pilih area rata atau paling atas, lalu tekan Ubah cat.':'Geser di terrain untuk mengecat. Geser di luar terrain memutar kamera. Ketuk ikon alat yang aktif untuk menutup panel (kuas mati).';
  if(P.tool==='wand')pwSyncLabels();
  pm(P.tool==='fx'?FXH[P.fx]:P.tool==='detail'?'Kuas detail: atur detail bahan, lalu geser di terrain untuk mengecat detailnya.':P.tool==='wand'?'Magic wand cat: ketuk bahan di terrain untuk memilih area lalu ubah catnya.':'Kuas cat: pilih bahan, lalu geser di terrain.');if(P.tool==='road')rdPickUi();});
 window.texWandTap=(e,o)=>{
  if(onP()&&P.tool==='stamp')return window.__stampTap(e,o);
  if(!onP()||!isWandTool())return false;
  if(o!==grp)return true;
  const p=hitAt(e);if(!p)return true;
  const Wp=TP.N*TP.PPT,px=Math.min(Wp-1,Math.max(0,Math.floor((p.x+TP.N/2)*TP.PPT))),pz=Math.min(Wp-1,Math.max(0,Math.floor((p.z+TP.N/2)*TP.PPT)));
  pwEnsureTex(Wp);
  const D=TP.paintD,thr=Math.max(1,Math.round(+$p(P.tool==='road'?'rd_pt':'pw_t').value/100*255));
  const key=c=>{const q=c*4,id=D[q];return id>0&&D[q+1]>=thr?id:0;};
  const c0=pz*Wp+px,k0=key(c0),reg=new Uint8Array(Wp*Wp),st=new Int32Array(Wp*Wp);let sp=0;
  st[sp++]=c0;reg[c0]=1;
  while(sp){const c=st[--sp],x=c%Wp;
   if(x>0&&!reg[c-1]&&key(c-1)===k0){reg[c-1]=1;st[sp++]=c-1;}
   if(x<Wp-1&&!reg[c+1]&&key(c+1)===k0){reg[c+1]=1;st[sp++]=c+1;}
   if(c>=Wp&&!reg[c-Wp]&&key(c-Wp)===k0){reg[c-Wp]=1;st[sp++]=c-Wp;}
   if(c<Wp*Wp-Wp&&!reg[c+Wp]&&key(c+Wp)===k0){reg[c+Wp]=1;st[sp++]=c+Wp;}}
  const mode=$p(P.tool==='road'?'rd_pm':'pw_mode').value;
  if(mode==='set'){PW.raw=reg;PW.k0=k0;}
  else if(mode==='add'){for(let i=0;i<reg.length;i++)if(reg[i])PW.raw[i]=1;if(k0||!PW.nRaw)PW.k0=k0;}
  else{for(let i=0;i<reg.length;i++)if(reg[i])PW.raw[i]=0;}
  PW.refY=p.y;PW.hasTapY=true;
  pwRefilter();
  pm(PW.nFilt?'Area terpilih: '+PW.nFilt+' piksel siap diubah catnya.':'Area terketuk, tetapi 0 piksel lolos filter tinggi/kedalaman.');
  return true;
 };
 $p('pw_t').oninput=e=>{$p('pw_tl').textContent='Ambang cat: '+e.target.value+'%';};
 $p('pw_none').onclick=()=>{pwReset();pm('Pilihan area cat dikosongkan.');};
 const pwUpdFilter=()=>{pwSyncLabels();if(PW.nRaw)pwRefilter();};
 $p('pw_fh').onchange=pwUpdFilter;
 $p('pw_ref').onchange=pwUpdFilter;
 $p('pw_hmax').oninput=pwUpdFilter;
 $p('pw_dmax').oninput=pwUpdFilter;
 $p('pw_hnum').oninput=()=>{const v=parseFloat($p('pw_hnum').value);if(isFinite(v)){$p('pw_hmax').value=Math.max(-16,Math.min(16,v));pwUpdFilter();}};
 $p('pw_dnum').oninput=()=>{const v=parseFloat($p('pw_dnum').value);if(isFinite(v)){$p('pw_dmax').value=Math.max(-16,Math.min(16,v));pwUpdFilter();}};
 $p('pw_qflat').onclick=()=>{$p('pw_fh').checked=true;$p('pw_ref').value='base';$p('pw_dmax').value='-0.25';$p('pw_hmax').value='0.25';pwUpdFilter();pm('Filter disetel ke area rata (-0.25 s/d +0.25 m).');};
 $p('pw_qtop').onclick=()=>{$p('pw_fh').checked=true;$p('pw_ref').value='peak';$p('pw_dmax').value='-0.5';$p('pw_hmax').value='0';pwUpdFilter();pm('Filter disetel ke pucuk (-0.50 s/d 0.00 m dari puncak area).');};
 $p('pw_act').onchange=e=>{$p('pw_srow').hidden=e.target.value!=='blend';};
 $p('pw_str').oninput=e=>{$p('pw_sl').textContent='Kekuatan: '+e.target.value+'%';};
 $p('pw_apply').onclick=()=>{
  const Wp=TP.N*TP.PPT;
  if(!PW.filt||PW.filt.length!==Wp*Wp||!PW.nFilt){pm('Pilih area cat yang lolos filter dulu.');return;}
  const act=$p('pw_act').value,cur=MID.indexOf(TP.brush)+1;
  if(act!=='erase'&&cur<=0){pm('Pilih bahan target dulu di palet.');return;}
  const D=TP.paintD,Fl=PW.filt,len=Wp*Wp,a=Math.round((+$p('pw_str').value/100)*255);
  let ch=0;
  for(let i=0;i<len;i++){
   if(!Fl[i])continue;
   const o=i*4;
   if(act==='erase'){D[o]=0;D[o+1]=0;D[o+3]=0;}
   else if(act==='replace'){D[o]=cur;D[o+1]=255;D[o+3]=0;}
   else{
    let id=D[o],al=D[o+1],un=D[o+3];
    if(id===cur){al=Math.min(255,al+a);if(al>=255)un=0;}
    else if(id===0||al===0){id=cur;al=Math.min(255,a);un=0;}
    else if(un===cur){al-=a;if(al<=0){id=cur;al=255;un=0;}}
    else if(al>=128){un=id;id=cur;al=Math.min(255,a);}
    else{al-=2*a;if(al<=0){id=cur;al=Math.min(255,-al);un=0;}}
    D[o]=id;D[o+1]=al;D[o+3]=un;
   }
   ch++;
  }
  if(TP.paintTex)TP.paintTex.needsUpdate=true;
  refreshSpawners();
  pm(act==='erase'?'Cat dihapus pada '+ch+' piksel (kembali ke Top image).':'Cat diubah menjadi '+TP.brush+' pada '+ch+' piksel.');
 };
 pwSyncLabels();
 const FXH=['Triplanar + height-blend: di lereng, tekstur diproyeksikan dari 3 sumbu (tidak melar) dan dicampur mengikuti terang-gelap gambar.','Parallax (POM): permukaan terlihat punya kedalaman saat kamera miring. Kedalaman diambil dari terang-gelap gambar.','Stochastic: pola berulang dipecah dengan offset acak per segitiga dan campuran halus. Berguna saat dilihat dari jauh.','Normal (RNM): terang-gelap gambar jadi bump kecil yang digabung dengan kemiringan lereng, supaya cahaya mengikuti kerikil dan retakan.'];
 $p('p_fxsel').onchange=e=>{P.fx=+e.target.value;$p('p_fxhint').textContent=FXH[P.fx];pm(FXH[P.fx]);};$p('p_fxhint').textContent=FXH[0];
 $p('fx_clear').onclick=()=>{clearFx();pm('Semua cat efek dihapus.');};
 $p('p_mode').onchange=e=>{P.mode=e.target.value;$p('p_srow').hidden=P.mode==='neat';pm(P.mode==='neat'?'Mode rapi: tepi tegas, menimpa penuh.':P.mode==='erase'?'Mode hapus: menipiskan cat (atau detail) sampai kosong.':'Mode cat: tepi lembut, tahan untuk menebalkan.');};
 $p('p_r').oninput=e=>{P.R=+e.target.value;$p('p_rl').textContent='Radius: '+P.R.toFixed(2);ringUpd();};
 $p('p_s').oninput=e=>{P.s=+e.target.value;$p('p_sl').textContent='Kekuatan: '+P.s;};
 $p('p_clear').onclick=()=>{clearPaint('mat');pm('Semua cat bahan dihapus.');};
 $p('d_clear').onclick=()=>{clearPaint('det');pm('Semua cat detail dihapus.');};
 // ----- pengaturan detail per bahan (noise, brush, bercak, sel) -----
 const DTABS=[['noise','Noise'],['brush','Brush'],['bercak','Bercak'],['sel','Sel']];
 const DDEF={noise:[['s','Jumlah','nz',15],['s','Ukuran','nsz',15]],brush:[['s','Kekuatan','bs',15],['o','Arah','bdir',['Otomatis','Acak (goresan pendek)','Horizontal','Vertikal']]],
  bercak:[['s','Jumlah','dc',15],['s','Ukuran','dsz',15],['o','Gumpalan','dl',['1 (bulat)','2','4','6']]],
  sel:[['s','Baris (0=mati)','cr',31],['s','Kolom (0=sama)','cc',31],['s','Celah','cg',15],['s','Gelap celah','gk',15],['c','Warna celah'],['s','Kekuatan warna','ck',15],['k','Warna sel 1 (x = kosong)','k1'],['k','Warna sel 2','k2'],['k','Warna sel 3','k3'],['k','Warna sel 4','k4'],['o','Mode','cm',['Acak','Catur','Baris','Kolom']],['s','Variasi sel','cv',15],['s','Bevel','cb',15],['o','Level bevel','cl',['1','2','3']],['s','Rusak','cx',15],['s','Tambal','ct',15],['s','Seed','cs',15]]};
 let dtab='noise',dmat=MID[0],dT=0;const dctl={};
 const detChg=()=>{const d=TP.DET[dmat];if(!d)return;if(!d.on){d.on=true;$p('d_on').checked=true;}detSave();clearTimeout(dT);dT=setTimeout(later,200);};
 function showDet(){DTABS.forEach(([k])=>{$p('d_g_'+k).hidden=k!==dtab;});[...$p('d_tabs').children].forEach(b=>b.classList.toggle('on',b.dataset.k===dtab));}
 function syncDet(){const d=TP.DET[dmat]||{};
  for(const k in dctl){const c=dctl[k];if(c.i){c.i.value=d[k]||0;c.v.textContent=c.i.value;}else if(c.s)c.s.value=d[k]||0;else if(c.c){const h=n=>('0'+(Math.min(15,(d[n]|0))*17).toString(16)).slice(-2);c.c.value='#'+h('gr')+h('gg')+h('gb');}else if(c.k){const v=d[k];c.k.value=/^#[0-9a-f]{6}$/i.test(v||'')?v:'#888888';c.k.style.opacity=v?'1':'.35';}}
  $p('d_on').checked=!!d.on;showDet();}
 DTABS.forEach(([k,lb])=>{const b=document.createElement('button');b.textContent=lb;b.dataset.k=k;b.onclick=()=>{dtab=k;showDet();};$p('d_tabs').appendChild(b);
  const g=document.createElement('div');g.id='d_g_'+k;g.hidden=true;$p('d_gs').appendChild(g);
  (DDEF[k]||[]).forEach(q=>{const r=document.createElement('div');r.className='row';const lab=document.createElement('label');lab.style.width='auto';lab.textContent=q[1];r.appendChild(lab);
   if(q[0]==='s'){const i=document.createElement('input');i.type='range';i.min=0;i.max=q[3];i.step=1;const v=document.createElement('span');v.style.minWidth='22px';i.oninput=()=>{TP.DET[dmat][q[2]]=+i.value;v.textContent=i.value;detChg();};r.append(i,v);dctl[q[2]]={i,v};}
   else if(q[0]==='o'){const s=document.createElement('select');q[3].forEach((t,n)=>s.add(new Option(t,n)));s.onchange=()=>{TP.DET[dmat][q[2]]=+s.value;detChg();};r.appendChild(s);dctl[q[2]]={s};}
   else if(q[0]==='k'){const c=document.createElement('input');c.type='color';c.value='#888888';c.style.opacity='.35';const x=document.createElement('button');x.textContent='×';x.title='Kosongkan slot';
    c.oninput=()=>{TP.DET[dmat][q[2]]=c.value;c.style.opacity='1';detChg();};x.onclick=()=>{TP.DET[dmat][q[2]]='';c.style.opacity='.35';detChg();};r.append(c,x);dctl[q[2]]={k:c};}
   else{const c=document.createElement('input');c.type='color';c.oninput=()=>{const m=/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c.value);if(!m)return;const qq=h=>Math.round(parseInt(h,16)/17),d=TP.DET[dmat];d.gr=qq(m[1]);d.gg=qq(m[2]);d.gb=qq(m[3]);detChg();};r.appendChild(c);dctl.gc={c};}
   g.appendChild(r);});});
 $p('d_on').onchange=e=>{TP.DET[dmat].on=e.target.checked;detSave();later();};
 $p('d_mat').onchange=e=>{dmat=e.target.value;syncDet();};
 TP.detRefill=()=>{ensureDet();const s=$p('d_mat');s.innerHTML='';MID.forEach(id=>s.add(new Option(id,id)));if(!MATS[dmat])dmat=MID[0];s.value=dmat;syncDet();};
// ----- JALAN: garis marka dicat ke tekstur (lapisan overlay resolusi tinggi, ikut di-bake saat export) -----
 const RD={list:[],sel:-1,cv:null,ctx:null,tex:null,S:0,pend:0,cnt:0};
 const rdDummy=new THREE.DataTexture(new Uint8Array([0,0,0,0]),1,1,THREE.RGBAFormat);rdDummy.needsUpdate=true;GU.uRoad.value=rdDummy;
 function rdChamfer(a,w,h){const d1=1,d2=1.4142;
  for(let z=0;z<h;z++)for(let x=0;x<w;x++){const i=z*w+x;let v=a[i];if(v===0)continue;
   if(x>0)v=Math.min(v,a[i-1]+d1);
   if(z>0){v=Math.min(v,a[i-w]+d1);if(x>0)v=Math.min(v,a[i-w-1]+d2);if(x<w-1)v=Math.min(v,a[i-w+1]+d2);}
   a[i]=v;}
  for(let z=h-1;z>=0;z--)for(let x=w-1;x>=0;x--){const i=z*w+x;let v=a[i];if(v===0)continue;
   if(x<w-1)v=Math.min(v,a[i+1]+d1);
   if(z<h-1){v=Math.min(v,a[i+w]+d1);if(x<w-1)v=Math.min(v,a[i+w+1]+d2);if(x>0)v=Math.min(v,a[i+w-1]+d2);}
   a[i]=v;}}
 // rangka area: penipisan Zhang-Suen, lalu jalur terpanjang tiap komponen. Hasil [[x,z,setengahLebar],...] (meter dunia), diorientasikan kiri-atas ke kanan-bawah
 function rdSkel(M){
  const Wp=TP.N*TP.PPT,hn=TP.N/2,BIG=1e9;let x0=Wp,x1=-1,z0=Wp,z1=-1;
  for(let z=0;z<Wp;z++)for(let x=0;x<Wp;x++)if(M[z*Wp+x]){if(x<x0)x0=x;if(x>x1)x1=x;if(z<z0)z0=z;if(z>z1)z1=z;}
  if(x1<0)return [];
  const pad=2,bx0=x0-pad,bz0=z0-pad,bw=x1-x0+1+2*pad,bh=z1-z0+1+2*pad,g=new Uint8Array(bw*bh),dIn=new Float32Array(bw*bh);
  for(let z=0;z<bh;z++)for(let x=0;x<bw;x++){const px=bx0+x,pz=bz0+z,on=px>=0&&pz>=0&&px<Wp&&pz<Wp&&M[pz*Wp+px]>0;g[z*bw+x]=on?1:0;dIn[z*bw+x]=on?BIG:0;}
  rdChamfer(dIn,bw,bh);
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
    paths.push(path.map(c=>{const q=sk[c],x=q%bw,z=(q/bw)|0;return [(bx0+x+.5)/TP.PPT-hn,(bz0+z+.5)/TP.PPT-hn,Math.max(.05,(dIn[q]-.5)/TP.PPT)];}));}
  }
  paths.forEach(pt=>{const a=pt[0],b=pt[pt.length-1],dx=b[0]-a[0],dz=b[1]-a[1];if(Math.abs(dx)>=Math.abs(dz)?dx<0:dz<0)pt.reverse();});
  return paths;}
 function rdResample(P,ds){
  const n=P.length,cum=[0];for(let i=1;i<n;i++)cum.push(cum[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));
  const L=cum[n-1];if(!(L>1e-6))return null;const Mn=Math.max(2,Math.round(L/ds)+1),out=[];let k=0;
  for(let i=0;i<Mn;i++){const sv=i*L/(Mn-1);while(k<n-2&&cum[k+1]<sv)k++;const t=(sv-cum[k])/((cum[k+1]-cum[k])||1),a=P[k],b=P[k+1];out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]);}
  return out;}
 function rdSmooth(P,ch,passes,r,fixEnds){
  const n=P.length;let a=P.map(q=>q[ch]);
  for(let p=0;p<passes;p++){const b=a.slice();for(let i=fixEnds?1:0;i<(fixEnds?n-1:n);i++){let sm=0,c=0;for(let j=Math.max(0,i-r);j<=Math.min(n-1,i+r);j++){sm+=a[j];c++;}b[i]=sm/c;}a=b;}
  P.forEach((q,i)=>{q[ch]=a[i];});}
 function rdOpen(pts){
  const n=pts.length,cum=[0];for(let i=1;i<n;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  const L=cum[n-1];if(!(L>=.2))return null;
  const at=sv=>{sv=Math.min(L,Math.max(0,sv));let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(cum[m]<=sv)lo=m;else hi=m;}const t=(sv-cum[lo])/((cum[hi]-cum[lo])||1),a=pts[lo],b=pts[hi];return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];};
  return {L,at};}
 // semua garis (sejajar, mirror) satu jalan
 function rdLines(r){
  const out=[],cvals=[];for(let i=0;i<r.nl;i++)cvals.push((i-(r.nl-1)/2)*(r.lw+r.lg));
  const sg=r.mir&&Math.abs(r.side)>.005?[1,-1]:[1];
  for(const P of r.bases){
   const n=P.length,k=Math.min(n-1,6),dir=(a,b)=>{const d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[0]-a[0])/d,(b[1]-a[1])/d];};
   const t0=dir(P[k],P[0]),t1=dir(P[n-1-k],P[n-1]);
   const e0=Math.min(4,P[0][2])-r.trim,e1=Math.min(4,P[n-1][2])-r.trim;   // rangka berhenti sekitar setengah lebar dari ujung jalan: diperpanjang segitu
   let Q=P.slice();
   const cutStart=(arr,d)=>{let i=0,acc=0;while(i<arr.length-1){const l=Math.hypot(arr[i+1][0]-arr[i][0],arr[i+1][1]-arr[i][1]);if(acc+l>d)break;acc+=l;i++;}return arr.slice(i);};
   if(e0>0)Q.unshift([P[0][0]+t0[0]*e0,P[0][1]+t0[1]*e0,P[0][2]]);else if(e0<0)Q=cutStart(Q,-e0);
   if(e1>0)Q.push([P[n-1][0]+t1[0]*e1,P[n-1][1]+t1[1]*e1,P[n-1][2]]);else if(e1<0)Q=cutStart(Q.slice().reverse(),-e1).reverse();
   if(Q.length<3)continue;
   const F2=rdResample(Q,.05);if(!F2||F2.length<3)continue;
   const m=F2.length,nr=F2.map((q,i)=>{const a=F2[Math.max(0,i-2)],b=F2[Math.min(m-1,i+2)],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [-(b[1]-a[1])/d,(b[0]-a[0])/d];});
   for(const sgn of sg)for(const cv of cvals){
    const Qp=F2.map((q,i)=>{const c=sgn*r.side*q[2]+cv;return [q[0]+nr[i][0]*c,q[1]+nr[i][1]*c];});
    const lp=rdOpen(Qp);if(lp)out.push(lp);}}
  return out;}
 function rdDraw(ctx,S){
  ctx.lineCap='butt';ctx.lineJoin='round';
  const X=x=>(x+TP.N/2)*S,Z=z=>(z+TP.N/2)*S;
  for(const r of RD.list){
   ctx.strokeStyle=r.col;ctx.lineWidth=Math.max(1,r.lw*S);
   for(const lp of rdLines(r)){
    const trace=(s0,s1,rigid)=>{ctx.beginPath();
     if(rigid){const a=lp.at(s0),b=lp.at(s1);ctx.moveTo(X(a[0]),Z(a[1]));ctx.lineTo(X(b[0]),Z(b[1]));}
     else{const n=Math.max(1,Math.ceil((s1-s0)/.1));for(let i=0;i<=n;i++){const q=lp.at(s0+(s1-s0)*i/n);if(i)ctx.lineTo(X(q[0]),Z(q[1]));else ctx.moveTo(X(q[0]),Z(q[1]));}}
     ctx.stroke();};
    if(r.mode==='bend')trace(0,lp.L,false);
    else{const pitch=r.len+r.gap,cnt=Math.max(0,Math.floor((lp.L+r.gap)/pitch)),start=(lp.L-(cnt*pitch-r.gap))/2+r.shift*pitch/2;
     for(let i=0;i<cnt;i++){const s0=start+i*pitch;if(s0<-1e-6||s0+r.len>lp.L+1e-6)continue;trace(Math.max(0,s0),s0+r.len,r.mode==='multiply');}}
   }}}
 function rdEnsure(){
  const S=TP.N<=10?128:TP.N<=20?96:64,sz=TP.N*S;
  if(RD.cv&&RD.cv.width===sz)return;
  if(RD.tex)RD.tex.dispose();
  RD.cv=document.createElement('canvas');RD.cv.width=RD.cv.height=sz;RD.ctx=RD.cv.getContext('2d');RD.S=S;
  const t=new THREE.CanvasTexture(RD.cv);t.flipY=false;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=8;
  RD.tex=t;GU.uRoad.value=t;}
 function rdRedraw(){
  if(!RD.list.length){GU.uRoadOn.value=0;return;}
  rdEnsure();RD.ctx.clearRect(0,0,RD.cv.width,RD.cv.height);rdDraw(RD.ctx,RD.S);RD.tex.needsUpdate=true;GU.uRoadOn.value=1;}
 const rdSoon=()=>{if(RD.pend)return;RD.pend=requestAnimationFrame(()=>{RD.pend=0;rdRedraw();});};
 const rdGet=()=>({mode:$p('rd_mode').value,side:+$p('rd_side').value,lw:+$p('rd_lw').value,nl:Math.round(+$p('rd_nl').value),lg:+$p('rd_lg').value,mir:$p('rd_mm').checked,len:+$p('rd_len').value,gap:+$p('rd_gap').value,shift:+$p('rd_sh').value,trim:+$p('rd_et').value,col:$p('rd_col').value});
 function rdLabels(){
  const sd=+$p('rd_side').value;
  $p('rd_sidel').textContent='Samping: '+(sd>0?'+':'')+sd.toFixed(2)+(sd===0?' (tengah)':sd<0?' (kiri)':' (kanan)');
  $p('rd_lwl').textContent='Lebar garis: '+(+$p('rd_lw').value).toFixed(2)+' m';
  $p('rd_nll').textContent='Jumlah garis: '+$p('rd_nl').value;
  $p('rd_lgl').textContent='Gap antar garis: '+(+$p('rd_lg').value).toFixed(2)+' m';
  $p('rd_lenl').textContent='Panjang tiap garis: '+(+$p('rd_len').value).toFixed(2)+' m';
  $p('rd_gapl').textContent='Jarak antar garis putus: '+(+$p('rd_gap').value).toFixed(2)+' m';
  $p('rd_shl').textContent='Geser sepanjang jalan: '+(+$p('rd_sh').value).toFixed(2);
  $p('rd_etl').textContent='Potong ujung: '+(+$p('rd_et').value).toFixed(2)+' m';
  $p('rd_gl').hidden=$p('rd_mode').value==='bend';}
 function rdSet(r){
  $p('rd_mode').value=r.mode;$p('rd_side').value=r.side;$p('rd_lw').value=r.lw;$p('rd_nl').value=r.nl;$p('rd_lg').value=r.lg;$p('rd_mm').checked=!!r.mir;
  $p('rd_len').value=r.len;$p('rd_gap').value=r.gap;$p('rd_sh').value=r.shift;$p('rd_et').value=r.trim;$p('rd_col').value=r.col;rdLabels();}
 function rdFill(){const sl=$p('rd_list');sl.innerHTML='';RD.list.forEach((r,i)=>sl.add(new Option(r.name,i)));if(RD.sel>=0)sl.value=RD.sel;}
 const rdChange=()=>{rdLabels();if(RD.sel>=0&&RD.list[RD.sel]){Object.assign(RD.list[RD.sel],rdGet());rdSoon();}};
 ['rd_mode','rd_side','rd_lw','rd_nl','rd_lg','rd_mm','rd_len','rd_gap','rd_sh','rd_et','rd_col'].forEach(id=>{$p(id).addEventListener('input',rdChange);$p(id).addEventListener('change',rdChange);});
 $p('rd_list').onchange=()=>{RD.sel=+$p('rd_list').value;if(RD.list[RD.sel])rdSet(RD.list[RD.sel]);};
 $p('rd_pick').onchange=e=>{RP.pick=e.target.value;rdPickUi();};
 $p('rd_pt').oninput=e=>{$p('rd_ptl').textContent='Ambang cat: '+e.target.value+'%';};
 $p('rd_br').oninput=e=>{P.R=+e.target.value;$p('rd_brl').textContent='Radius: '+P.R.toFixed(2);ringUpd();};
 $p('rd_none').onclick=()=>{pwReset();pm('Pilihan area jalan dikosongkan.');};
 $p('rd_make').onclick=()=>{
  const Wp=TP.N*TP.PPT;
  if(!PW.filt||PW.filt.length!==Wp*Wp||!PW.nFilt){pm('Pilih area jalan dulu dengan magic wand atau kuas (di atas).');return;}
  const bases=[];
  for(const P0 of rdSkel(PW.filt)){const P=rdResample(P0,.05);if(!P||P.length<3)continue;rdSmooth(P,0,6,2,true);rdSmooth(P,1,6,2,true);rdSmooth(P,2,12,4,false);bases.push(P);}
  if(!bases.length){pm('Area terlalu kecil atau bukan bentuk jalan: tidak ada garis tengah.');return;}
  const r=Object.assign({name:'Jalan '+(++RD.cnt),bases},rdGet());
  RD.list.push(r);RD.sel=RD.list.length-1;rdFill();rdRedraw();
  pm(r.name+' dibuat dari '+bases.length+' jalur. Geser slider untuk mengubahnya.');};
 $p('rd_del').onclick=()=>{
  if(RD.sel<0||!RD.list[RD.sel]){pm('Belum ada jalan dipilih.');return;}
  RD.list.splice(RD.sel,1);RD.sel=RD.list.length?Math.min(RD.sel,RD.list.length-1):-1;rdFill();if(RD.sel>=0)rdSet(RD.list[RD.sel]);rdRedraw();pm('Jalan dihapus.');};
 window.__roadOverlay=size=>{if(!RD.list.length)return null;const c=document.createElement('canvas');c.width=c.height=size;rdDraw(c.getContext('2d'),size/TP.N);return c;};
 window.__roadSnap=()=>RD.cv&&GU.uRoadOn.value>0.5?RD.cv:null;
 window.__roadReset=()=>{RD.list.length=0;RD.sel=-1;RD.cnt=0;if(RD.tex){RD.tex.dispose();RD.tex=null;}RD.cv=null;GU.uRoad.value=rdDummy;GU.uRoadOn.value=0;rdFill();};
 window.__roadIO={get:()=>({list:RD.list,cnt:RD.cnt,sel:RD.sel}),set:o=>{RD.list.length=0;(o.list||[]).forEach(r=>RD.list.push(r));RD.cnt=o.cnt||RD.list.length;RD.sel=RD.list.length?Math.min(Math.max(o.sel|0,0),RD.list.length-1):-1;rdFill();if(RD.sel>=0)rdSet(RD.list[RD.sel]);rdRedraw();}};
 // ===== jembatan untuk bot.js =====
 {
  const KEYS={
   mode:{t:'enum',v:['bend','multiply','mb'],id:'rd_mode'},
   side:{t:'num',id:'rd_side'}, lw:{t:'num',id:'rd_lw'}, nl:{t:'num',id:'rd_nl',int:1},
   lg:{t:'num',id:'rd_lg'}, len:{t:'num',id:'rd_len'}, gap:{t:'num',id:'rd_gap'},
   shift:{t:'num',id:'rd_sh'}, trim:{t:'num',id:'rd_et'},
   col:{t:'col',id:'rd_col'}, mir:{t:'bool',id:'rd_mm'}
  };
  const clean=a=>{const o={};
   for(const k in a){const d=KEYS[k];if(!d)continue;let v=a[k];
    if(d.t==='num'){v=+v;if(!isFinite(v))continue;const e=$p(d.id);v=Math.min(+e.max,Math.max(+e.min,v));if(d.int)v=Math.round(v);}
    else if(d.t==='enum'){if(!d.v.includes(v))continue;}
    else if(d.t==='col'){if(!/^#[0-9a-f]{6}$/i.test(v))continue;}
    else if(d.t==='bool'){v=!!v;}
    o[k]=v;}
   return o;};
  window.__botAPI={
   state:()=>({
    picked:PW.nFilt|0, sel:RD.sel,
    roads:RD.list.map(r=>{const o={name:r.name};for(const k in KEYS)o[k]=r[k];return o;})}),
   patch:a=>{const r=RD.list[RD.sel];if(!r)return false;const c=clean(a);
    if(!Object.keys(c).length)return false;
    Object.assign(r,c);rdSet(r);rdSoon();return true;},
   select:i=>{i=Math.round(+i);if(!RD.list[i])return false;RD.sel=i;$p('rd_list').value=i;rdSet(RD.list[i]);return true;},
   makeRoad:()=>{$p('rd_make').click();return true;},
   removeLast:()=>{if(!RD.list.length)return false;RD.sel=RD.list.length-1;$p('rd_del').click();return true;},
   say:t=>pm(String(t).slice(0,200))
  };
 }

 rdLabels();
 TP.detRefill();
return {pwReset};   // dipakai skrip utama saat ukuran grid berubah
};
