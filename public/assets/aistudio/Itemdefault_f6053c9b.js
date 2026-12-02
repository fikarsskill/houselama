// Itemdefault.js — Spawner Inti, Rumput Bulu, Batu Sebar, dan Pohon & Aset Stylized
// Dipanggil sejajar dengan editor_rumput__9__754d2aa4.html
(()=>{
const getT=()=>window.__getTerrainExport&&window.__getTerrainExport();

// ===== SPAWNER INTI: mode (auto / kuas) dan kuas sebar untuk rumput, batu, dan pohon/aset. =====
(()=>{
const KEY='chubby_mini_spn';
const S={mode:{grass:'auto',rock:'auto',tree:'auto',custom:'auto'},target:'grass',op:'add',R:1.5,s:50,cap:100,act:false};
try{const o=JSON.parse(localStorage.getItem(KEY)||'{}');if(o.mode)Object.assign(S.mode,o.mode);['target','op','R','s','cap'].forEach(k=>{if(o[k]!==undefined)S[k]=o[k];});}catch(e){}
if(S.target==='custom')S.target='grass';
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}};
const masks={},cbs={grass:[],rock:[],tree:[],custom:[]};
const rebuild=k=>{const f=k==='grass'?window.__grass:k==='rock'?window.__rocks:k==='tree'?window.__trees:window.__customAssets;if(f)f();};
const SPN=window.SPN={
 mode:k=>S.mode[k],
 mask(k){const T=getT(),L=T?(T.N*T.PPT*T.N*T.PPT):0;if(!masks[k]||masks[k].length!==L)masks[k]=new Uint8Array(L);return masks[k];},
 on(k,f){if(cbs[k])cbs[k].push(f);},
 setMode(k,m){S.mode[k]=m;save();(cbs[k]||[]).forEach(f=>f());rebuild(k);},
 isBrushing:()=>onB()
};
// data Spawner untuk file Save dan pindah piece
const KINDS=['grass','rock','tree','custom'],PARTS=['grass','rock','tree'];
SPN.parts={};
window.__spnIO={
 get(){const o={modes:Object.assign({},S.mode),masks:{},parts:{}};
  KINDS.forEach(k=>{if(masks[k]&&masks[k].some(v=>v))o.masks[k]=masks[k].slice();});
  PARTS.forEach(k=>{if(SPN.parts[k])o.parts[k]=SPN.parts[k].get();});return o;},
 set(o){KINDS.forEach(k=>{masks[k]=o.masks&&o.masks[k]?o.masks[k].slice():null;});
  Object.assign(S.mode,o.modes||{});save();
  PARTS.forEach(k=>{if(SPN.parts[k]&&o.parts&&o.parts[k])SPN.parts[k].set(o.parts[k]);});
  KINDS.forEach(k=>{(cbs[k]||[]).forEach(f=>f());rebuild(k);});},
 // piece baru: kuasan dan pohon manual kosong, setelan lain tetap
 reset(){KINDS.forEach(k=>{masks[k]=null;});if(SPN.parts.tree)SPN.parts.tree.clearPlaced();KINDS.forEach(rebuild);}
};
const $=id=>document.getElementById(id),ui=$('spn-brush');
const ringGeo=new THREE.BufferGeometry();ringGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(65*3),3));
const ring=new THREE.Line(ringGeo,new THREE.LineBasicMaterial({color:0xffcc44,depthTest:false,transparent:true}));ring.renderOrder=23;ring.frustumCulled=false;ring.visible=false;scene.add(ring);
let hp=null,down=false,pid=null,last=null,timer=0,moved=false;
const onB=()=>S.act&&document.body.dataset.tab==='spn'&&!document.body.classList.contains('closed');
function ringUpd(){if(!hp)return;const a=ringGeo.attributes.position.array;for(let k=0;k<=64;k++){const t=k/64*Math.PI*2;a[k*3]=hp.x+Math.cos(t)*S.R;a[k*3+1]=hp.y+.06;a[k*3+2]=hp.z+Math.sin(t)*S.R;}ringGeo.attributes.position.needsUpdate=true;}
(function rt(){requestAnimationFrame(rt);ring.visible=!!hp&&onB();})();
function hitAt(e){const T=getT();if(!T||!T.grp)return null;const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);ray.setFromCamera(mouse,cam);const h=ray.intersectObject(T.grp,true);return h.length?h[0].point:null;}
const fall=t=>{const s=1-t;return s*s*(3-2*s);};
function dab(wx,wz){
 const T=getT();if(!T)return;
 const N=T.N,PPT=T.PPT,Wp=N*PPT,cx=(wx+N/2)*PPT,cz=(wz+N/2)*PPT,r=S.R*PPT,D=SPN.mask(S.target),amt=S.s/100*.4*255;
 const x0=Math.max(0,Math.floor(cx-r)),x1=Math.min(Wp-1,Math.ceil(cx+r)),z0=Math.max(0,Math.floor(cz-r)),z1=Math.min(Wp-1,Math.ceil(cz+r));
 for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
  const d=Math.hypot(x+.5-cx,z+.5-cz)/r;if(d>=1)continue;
  const a=Math.round(amt*fall(d));if(a<=0)continue;const o=z*Wp+x;
  D[o]=S.op==='erase'?Math.max(0,D[o]-a):Math.max(D[o],Math.min(Math.round(255*S.cap/100),D[o]+a));   // kuas berhenti nambah di batas kepadatan
 }
}
view.addEventListener('pointerdown',e=>{
 if(!onB()||e.button>0)return;
 if(down){e.stopImmediatePropagation();e.preventDefault();return;}
 const p=hitAt(e);if(!p)return;
 e.stopImmediatePropagation();e.preventDefault();try{view.setPointerCapture(e.pointerId);}catch(_){}
 if(S.mode[S.target]!=='kuas')SPN.setMode(S.target,'kuas');
 down=true;pid=e.pointerId;last=[p.x,p.z];moved=false;hp=p;ringUpd();dab(p.x,p.z);
 clearInterval(timer);timer=setInterval(()=>{if(down&&!moved)dab(last[0],last[1]);moved=false;},90);
},true);
view.addEventListener('pointermove',e=>{
 if(!onB())return;
 if(down){if(e.pointerId!==pid)return;e.stopImmediatePropagation();
  const p=hitAt(e);if(!p)return;hp=p;ringUpd();moved=true;
  const dx=p.x-last[0],dz=p.z-last[1],L=Math.hypot(dx,dz),sp=S.R/4;
  if(L>=sp){const n=Math.min(40,Math.floor(L/sp));for(let s=1;s<=n;s++)dab(last[0]+dx/L*sp*s,last[1]+dz/L*sp*s);last=[last[0]+dx/L*sp*n,last[1]+dz/L*sp*n];}
  return;}
 const p=hitAt(e);if(p){hp=p;ringUpd();}
},true);
const end=e=>{if(!down||e.pointerId!==pid)return;e.stopImmediatePropagation();down=false;clearInterval(timer);try{view.releasePointerCapture(e.pointerId);}catch(_){}rebuild(S.target);};
view.addEventListener('pointerup',end,true);view.addEventListener('pointercancel',end,true);

const msg=document.createElement('p');msg.className='hint';
const say=()=>{const nm=S.target==='grass'?'rumput':S.target==='rock'?'batu':S.target==='tree'?'pohon & aset':'model import';msg.textContent=S.act?'Kuas hidup: gosok di terrain untuk '+(S.op==='erase'?'menghapus ':'menyebar ')+nm+'. Di luar terrain, geser = putar kamera.':'Kuas mati: geser di layar = putar kamera.';};
const tg=document.createElement('button');
const tgT=()=>{tg.textContent=S.act?'Kuas sebar: HIDUP':'Kuas sebar: mati';tg.classList.toggle('on',S.act);};
tg.onclick=()=>{S.act=!S.act;if(!S.act)hp=null;tgT();say();};ui.appendChild(Object.assign(document.createElement('div'),{className:'row'})).appendChild(tg);
const r1=document.createElement('div');r1.className='row';
r1.innerHTML='<label style="width:auto">Sebar</label><select><option value="grass">Rumput</option><option value="rock">Batu</option><option value="tree">Pohon &amp; Aset</option></select><select><option value="add">Tambah</option><option value="erase">Hapus</option></select>';
const ss=r1.querySelectorAll('select');ss[0].value=S.target;ss[1].value=S.op;
const subTabs=document.querySelectorAll('#spn-subtabs button');
function showSubTab(k,syncTarget){
 if(!k||!document.getElementById('spn-pane-'+k))k='grass';
 ['grass','rock','tree','custom'].forEach(id=>{
  const p=document.getElementById('spn-pane-'+id);if(p)p.hidden=(id!==k);
 });
 subTabs.forEach(b=>b.classList.toggle('on',b.dataset.spn===k));
 if(syncTarget&&S.target!==k){S.target=k;ss[0].value=k;save();say();}
 try{localStorage.setItem('chubby_mini_spn_tab',k);}catch(_){}
}
subTabs.forEach(b=>{b.onclick=()=>showSubTab(b.dataset.spn,true);});
let initSub=S.target||'grass';
try{const st=localStorage.getItem('chubby_mini_spn_tab');if(st&&document.getElementById('spn-pane-'+st))initSub=st;}catch(_){}
showSubTab(initSub,false);
ss[0].onchange=()=>{S.target=ss[0].value;save();say();showSubTab(S.target,false);};ss[1].onchange=()=>{S.op=ss[1].value;save();say();};ui.appendChild(r1);
function sl(lbl,key,min,max,step,fmt){
 const d=document.createElement('div');d.innerHTML='<div class="row"><label style="width:auto"></label></div><div class="row"><input type="range"></div>';
 const l=d.querySelector('label'),r=d.querySelector('input');r.min=min;r.max=max;r.step=step;r.value=S[key];
 const t=()=>{l.textContent=lbl+': '+fmt(S[key]);};t();r.oninput=()=>{S[key]=+r.value;t();save();ringUpd();};ui.appendChild(d);
}
sl('Radius','R',.3,5,.1,v=>(+v).toFixed(1));sl('Kekuatan','s',5,100,5,v=>v);sl('Maks. kepadatan kuas (berhenti nambah)','cap',10,100,5,v=>v+'%');
const cl=document.createElement('div');cl.className='row';cl.innerHTML='<button>Hapus semua kuasan (yang dipilih)</button>';
cl.firstChild.onclick=()=>{SPN.mask(S.target).fill(0);rebuild(S.target);};ui.appendChild(cl);
ui.appendChild(msg);tgT();say();
const nv=$('sn');if(nv)nv.addEventListener('change',()=>{masks.grass=masks.rock=masks.tree=masks.custom=null;});
})();

// ===== RUMPUT BULU (hair): kelompok helai (tuft) di-instance di permukaan terrain =====
(()=>{
const KEY='chubby_mini_grass';
const GS={on:true,dens:30,h:.4,hv:.35,w:.08,B:3,S:2,coh:0,pat:0,style:'biasa',tilt:.35,wind:.25,far:0,faceMode:'terrain',c1:'#3f7d2c',c2:'#9bd35a',mats:['rumput'],seed:1};
try{Object.assign(GS,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(GS));}catch(e){}};
const U={
 uTime:{value:0},uWindK:Anim.wind,uCoh:{value:0},uPat:{value:0},uHv:{value:1},uWind:{value:0},uW:{value:0},uTilt:{value:0},uFar:{value:0},uFaceMode:{value:1},
 uC1:{value:new THREE.Color()},uC2:{value:new THREE.Color()},
 uSunDir:{value:new THREE.Vector3(.4,.8,.5)},uSunCol:{value:new THREE.Color(0xffe9c4)},
 uSkyCol:{value:new THREE.Color(0x9fbfe6)},uGndCol:{value:new THREE.Color(0x6a6454)},
 uFogCol:{value:new THREE.Color(0xa4c6e8)},uFogNear:{value:45},uFogFar:{value:140}
};
const uni=()=>{
 U.uWind.value=GS.wind;U.uHv.value=Math.min(1,GS.hv/.35);U.uCoh.value=GS.coh||0;U.uPat.value=GS.pat||0;U.uW.value=GS.w;U.uTilt.value=GS.tilt;U.uFar.value=GS.far;
 U.uFaceMode.value=GS.faceMode==='blade'?0:(GS.faceMode==='up'?2:1);
 U.uC1.value.set(GS.c1);U.uC2.value.set(GS.c2);
};
const VS=`
attribute vec3 bl;attribute vec3 iPos;attribute vec4 iRot;
uniform float uTime,uWindK,uWind,uW,uTilt,uFar,uFaceMode,uCoh,uPat,uHv;
uniform vec3 uC1,uC2,uSunDir,uSunCol,uSkyCol,uGndCol;
varying vec3 vCol;varying float vDepth;
float fr(float x){return fract(sin(x*127.1)*43758.5453);}
void main(){
 float seed=iRot.x,H=iRot.y,bi=bl.z,t=bl.y;
 float k=uFar>0.0?1.0-smoothstep(uFar*.8,uFar,distance(cameraPosition,iPos)):1.0;
 float a=bi*2.39996+seed*6.2832;
 vec2 off=vec2(cos(a),sin(a))*uW*(.5+1.5*fr(bi+seed*7.1))*k;
 float bh=H*k*mix(1.0,.7+.6*fr(bi*1.7+seed*3.7),uHv);
 float ya=6.2832*fr(bi*3.1+seed*9.3);
 float la=6.2832*fr(bi*5.3+seed*2.9);
 float gC=sin(iPos.x*.55+1.3*sin(iPos.z*.4))+sin(iPos.z*.5+1.1*sin(iPos.x*.35));
 la=la*(1.0-uCoh)+gC*1.1*uCoh;
 float tt=t*t;
 vec2 hz=off+vec2(cos(ya),sin(ya))*bl.x*uW*.5*k+vec2(cos(la),sin(la))*uTilt*(.4+.6*fr(bi*2.2+seed*5.5))*bh*tt+iRot.zw*.3*bh*tt;
 float ph=uTime*1.5+iPos.x*.8+iPos.z*.6+seed*6.2832;
 hz+=vec2(.8,.5)*(sin(ph)+.5*sin(ph*2.3+1.7))*uWind*uWindK*.3*bh*tt;
 vec3 wp=iPos+vec3(hz.x,bh*t,hz.y);
 vec3 tNorm=normalize(vec3(iRot.z,sqrt(max(0.01,1.0-iRot.z*iRot.z-iRot.w*iRot.w)),iRot.w));
 vec3 bNorm=normalize(vec3(sin(ya),0.38,-cos(ya)));
 vec3 nrm=uFaceMode<0.5?bNorm:(uFaceMode>1.5?vec3(0.0,1.0,0.0):tNorm);
 float ndl=max(dot(nrm,normalize(uSunDir)),0.0);
 vec3 hemiL=mix(uGndCol,uSkyCol,nrm.y*0.5+0.5);
 vec3 light=hemiL+uSunCol*(uFaceMode<0.5?ndl:mix(0.18,1.0,ndl));
 float pv=(sin(iPos.x*.31+1.5*sin(iPos.z*.27))+sin(iPos.z*.37-.11*iPos.x))*.25;
 vec3 base=mix(uC1,uC2,t)*(.85+.3*fr(seed*4.1))*mix(.76,1.22,t)*(1.0+uPat*pv*1.2);
 vCol=base*light;
 vec4 mv=viewMatrix*vec4(wp,1.0);
 vDepth=-mv.z;
 gl_Position=projectionMatrix*mv;
}`;
const FS='uniform vec3 uFogCol;uniform float uFogNear,uFogFar;varying vec3 vCol;varying float vDepth;void main(){float f=smoothstep(uFogNear,uFogFar,vDepth);gl_FragColor=vec4(mix(vCol,uFogCol,f),1.0);}';
const MAT=new THREE.ShaderMaterial({uniforms:U,vertexShader:VS,fragmentShader:FS,side:THREE.DoubleSide});
// S = jumlah segmen per helai (1..8). Tiap helai: 2*S+1 titik, 2*S-1 segitiga. S=2 sama dengan bentuk lama (3 segitiga).
function baseGeo(B,S){
 S=Math.max(1,Math.min(8,Math.round(S)||2));
 const P=[],I=[],per=2*S+1;
 for(let b=0;b<B;b++){
  const o=b*per;
  for(let k=0;k<S;k++){const t=k/S,w=1-Math.pow(t,1.4);P.push(-w,t,b,w,t,b);}   // makin ke ujung makin sempit
  P.push(0,1,b);
  for(let k=0;k<S-1;k++){const a=o+k*2;I.push(a,a+1,a+2,a+1,a+3,a+2);}
  const l=o+(S-1)*2;I.push(l,l+1,o+2*S);   // segitiga ujung runcing
 }
 const g=new THREE.InstancedBufferGeometry();g.setIndex(I);
 g.setAttribute('bl',new THREE.Float32BufferAttribute(P,3));g.setAttribute('position',g.attributes.bl);
 return g;
}
const rng=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const bs=(A,v)=>{let lo=0,hi=A.length-2;while(lo<hi){const m=(lo+hi+1)>>1;if(A[m]<=v)lo=m;else hi=m-1;}return lo;};
let mesh=null,tmr=0,lastMs='';
const CAP=150000;
function gbuild(){
 if(mesh){scene.remove(mesh);mesh.geometry.dispose();mesh=null;}
 const T=getT();if(!T)return;
 const {MID,N,PPT,F,gen,paintD,gMesh}=T;
 const ms=MID.join(',');if(ms!==lastMs){lastMs=ms;drawMats();}
 const st=document.getElementById('gstat');
 if(!GS.on||!gMesh){if(st)st.textContent=GS.on?'':'Rumput mati.';return;}
 const tg=new Set(GS.mats.map(id=>MID.indexOf(id)).filter(i=>i>=0));
 const kM=window.SPN.mode('grass')==='kuas',mk=kM?window.SPN.mask('grass'):null;
 if(!tg.size&&!kM){if(st)st.textContent='Centang minimal satu bahan.';return;}
 const dens=Math.min(GS.dens,CAP/(N*N)),GX=F.GX,GZ=F.GZ,Y=F.Y,W=GX.length,x0=GX[0],x1=GX[W-1],z0=GZ[0],z1=GZ[GZ.length-1];
 const top=Math.max(0,MID.indexOf(gen.top)),topT=tg.has(top),Wp=N*PPT;
 const cap=N*N*(Math.floor(dens)+1),P=new Float32Array(cap*3),R=new Float32Array(cap*4);let n=0;
 for(let cz=0;cz<N;cz++)for(let cx=0;cx<N;cx++){
  const r=rng(Math.imul(cz*N+cx+1,2654435761)^(GS.seed*7919)),c=Math.floor(dens)+(r()<dens%1?1:0);
  for(let q=0;q<c;q++){
   const rx=r(),rz=r(),rk=r(),rh=r(),rs=r();
   const x=Math.min(x1-1e-4,Math.max(x0,cx-N/2+rx)),z=Math.min(z1-1e-4,Math.max(z0,cz-N/2+rz));
   const px=Math.min(Wp-1,Math.floor((x+N/2)*PPT)),pz=Math.min(Wp-1,Math.floor((z+N/2)*PPT)),o=(pz*Wp+px)*4,pid=paintD[o]-1,al=paintD[o+1]/255;
   const w=kM?mk[pz*Wp+px]/255:((pid>=0&&al>0)?((tg.has(pid)?al:0)+(topT?1-al:0)):(topT?1:0));
   if(rk>=w)continue;
   const i=bs(GX,x),j=bs(GZ,z),xa=GX[i],xb=GX[i+1],za=GZ[j],zb=GZ[j+1],u=(x-xa)/(xb-xa),v=(z-za)/(zb-za);
   const ya=Y[j*W+i],yb=Y[j*W+i+1],yc=Y[(j+1)*W+i],yd=Y[(j+1)*W+i+1];
   let y,gx,gz;
   if(u+v<=1){y=ya+u*(yb-ya)+v*(yc-ya);gx=(yb-ya)/(xb-xa);gz=(yc-ya)/(zb-za);}
   else{y=yd+(1-u)*(yc-yd)+(1-v)*(yb-yd);gx=(yd-yc)/(xb-xa);gz=(yd-yb)/(zb-za);}
   const ny=1/Math.sqrt(gx*gx+1+gz*gz),sl=Math.min(1,(ny-.7)/.2);
   if(sl<=0)continue;
   P[n*3]=x;P[n*3+1]=y;P[n*3+2]=z;
   R[n*4]=rs;R[n*4+1]=GS.h*(1-GS.hv+2*GS.hv*rh)*(1-(1-(.5+.5*w))*Math.min(1,GS.hv/.35))*sl;R[n*4+2]=-gx*ny;R[n*4+3]=-gz*ny;n++;
  }
 }
 const rec=Math.round(1/Math.pow(2.4*GS.w,2));
 if(st)st.textContent='Perkiraan sudah rapat: sekitar '+rec+' kelompok per petak (sekarang '+Math.round(dens)+'). '+n+' kelompok, '+(GS.B*(2*GS.S-1))+' segitiga per kelompok, total sekitar '+(n*GS.B*(2*GS.S-1))+' segitiga'+(GS.dens>dens?' (dibatasi '+CAP+' kelompok)':'')+'.';
 if(!n)return;
 const g=baseGeo(GS.B,GS.S);
 g.setAttribute('iPos',new THREE.InstancedBufferAttribute(P.slice(0,n*3),3));
 g.setAttribute('iRot',new THREE.InstancedBufferAttribute(R.slice(0,n*4),4));
 g.instanceCount=n;
 mesh=new THREE.Mesh(g,MAT);mesh.frustumCulled=false;scene.add(mesh);
}
const sched=()=>{clearTimeout(tmr);tmr=setTimeout(gbuild,150);};
window.__grass=sched;
window.addEventListener('pointerup',()=>{if(document.body.dataset.tab==='tex')sched();},true);
(function tk(){
 requestAnimationFrame(tk);
 U.uTime.value=Anim.uTime.value;
 if(typeof dl!=='undefined'&&dl){U.uSunDir.value.copy(dl.position).normalize();U.uSunCol.value.copy(dl.color).multiplyScalar(dl.intensity);}
 if(typeof hemi!=='undefined'&&hemi){U.uSkyCol.value.copy(hemi.color).multiplyScalar(hemi.intensity);U.uGndCol.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity);}
 if(typeof scene!=='undefined'&&scene&&scene.fog){U.uFogCol.value.copy(scene.fog.color);U.uFogNear.value=scene.fog.near;U.uFogFar.value=scene.fog.far;}
})();
const ui=document.getElementById('grass-ui');
const onl=document.createElement('label');onl.className='chk';onl.innerHTML='<input type="checkbox"> Rumput aktif';
const cb=onl.firstChild;cb.checked=GS.on;cb.onchange=()=>{GS.on=cb.checked;save();sched();};ui.appendChild(onl);
const md=document.createElement('div');md.className='row';md.innerHTML='<label style="width:auto">Mode</label><select><option value="auto">Auto (bahan)</option><option value="kuas">Kuas (digosok)</option></select>';
const ms=md.querySelector('select');ms.value=window.SPN.mode('grass');ms.onchange=()=>window.SPN.setMode('grass',ms.value);
window.SPN.on('grass',()=>{ms.value=window.SPN.mode('grass');mb.hidden=window.SPN.mode('grass')==='kuas';});
const mb=document.createElement('div');mb.innerHTML='<b>Tumbuh di bahan</b>';const matbox=document.createElement('div');mb.appendChild(matbox);ui.appendChild(md);ui.appendChild(mb);mb.hidden=window.SPN.mode('grass')==='kuas';
function drawMats(){const T=getT();if(!T)return;matbox.innerHTML='';T.MID.forEach(id=>{const l=document.createElement('label');l.className='chk';l.innerHTML='<input type="checkbox"> <span></span>';const c=l.firstChild;l.lastChild.textContent=id;c.checked=GS.mats.includes(id);
 c.onchange=()=>{GS.mats=GS.mats.filter(x=>x!==id);if(c.checked)GS.mats.push(id);save();sched();};matbox.appendChild(l);});}
const STY={
 biasa:{dens:30,h:.4,hv:.35,w:.08,B:3,S:2,tilt:.35,wind:.25,coh:0,pat:0,faceMode:'terrain',c1:'#3f7d2c',c2:'#9bd35a'},
 padang:{dens:160,h:.55,hv:.35,w:.05,B:4,S:3,tilt:.5,wind:.35,coh:.85,pat:.6,faceMode:'terrain',c1:'#4d7f1a',c2:'#c9d83c'}
};
const syncs=[];let styleSel=null;
const stR=document.createElement('div');stR.className='row';
stR.innerHTML='<label style="width:auto">Gaya rumput</label><select><option value="biasa">Biasa</option><option value="padang">Padang lebat (gaya lukis)</option><option value="custom">Kustom</option></select>';
styleSel=stR.querySelector('select');styleSel.value=STY[GS.style]?GS.style:'custom';
styleSel.onchange=()=>{const v=styleSel.value;GS.style=v;if(STY[v]){Object.assign(GS,STY[v]);cs[0].value=GS.c1;cs[1].value=GS.c2;fms.value=GS.faceMode;syncs.forEach(f=>f());uni();sched();}save();};
ui.appendChild(stR);
function slider(lbl,key,min,max,step,fmt,rebuild){
 const d=document.createElement('div');d.innerHTML='<div class="row"><label style="width:auto"></label></div><div class="row"><input type="range"></div>';
 const l=d.querySelector('label'),r=d.querySelector('input');r.min=min;r.max=max;r.step=step;r.value=GS[key];
 const t=()=>{l.textContent=lbl+': '+fmt(GS[key]);};t();syncs.push(()=>{r.value=GS[key];t();});
 r.oninput=()=>{GS[key]=+r.value;t();if(GS.style!=='custom'){GS.style='custom';if(styleSel)styleSel.value='custom';}uni();save();if(rebuild)sched();};ui.appendChild(d);
}
slider('Kerapatan (kelompok per petak)','dens',5,400,5,v=>v,true);
slider('Tinggi','h',.1,1.5,.05,v=>v.toFixed(2),true);
slider('Variasi tinggi','hv',0,.8,.05,v=>Math.round(v*100)+'%',true);
slider('Lebar helai','w',.02,.3,.01,v=>v.toFixed(2),false);
slider('Helai per kelompok','B',1,5,1,v=>v,true);
slider('Segmen per helai (lengkung)','S',1,6,1,v=>v+' ('+(2*v-1)+' segitiga per helai)',true);
slider('Miring acak','tilt',0,1,.05,v=>Math.round(v*100)+'%',false);
slider('Searah (rebah teratur seperti disisir)','coh',0,1,.05,v=>Math.round(v*100)+'%',false);
slider('Bercak warna terang-gelap','pat',0,1,.05,v=>Math.round(v*100)+'%',false);
slider('Angin','wind',0,1,.05,v=>Math.round(v*100)+'%',false);
Anim.mountUI(ui);   // angin dan kecepatan global (semua goyang): isinya di animation.js
slider('Jarak tampil','far',0,60,1,v=>v?v+' m':'tak terbatas',false);
const fmr=document.createElement('div');fmr.className='row';
fmr.innerHTML='<label style="width:auto">Normal (Zelda/Portia)</label><select><option value="terrain">Hadap atas ikut terrain</option><option value="up">Tegak lurus ke atas (0,1,0)</option><option value="blade">Normal helai biasa</option></select>';
const fms=fmr.querySelector('select');fms.value=GS.faceMode||'terrain';
fms.onchange=()=>{GS.faceMode=fms.value;uni();save();};ui.appendChild(fmr);
const cr=document.createElement('div');cr.className='row';cr.innerHTML='<label style="width:auto">Pangkal</label><input type="color"><label style="width:auto">Ujung</label><input type="color">';
const cs=cr.querySelectorAll('input');cs[0].value=GS.c1;cs[1].value=GS.c2;
cs[0].oninput=()=>{GS.c1=cs[0].value;uni();save();};cs[1].oninput=()=>{GS.c2=cs[1].value;uni();save();};ui.appendChild(cr);
const rb=document.createElement('div');rb.className='row';rb.innerHTML='<button>Acak ulang sebaran</button>';rb.firstChild.onclick=()=>{GS.seed++;save();sched();};ui.appendChild(rb);
const hn=document.createElement('p');hn.className='hint';hn.id='gstat';ui.appendChild(hn);
const h2n=document.createElement('p');h2n.className='hint';h2n.textContent='Rumput memakai normal hadap atas (gaya Zelda / Portia) agar pencahayaan menyatu dengan terrain, dan ikut terekspor ke .FBX / .OBJ.';ui.appendChild(h2n);
uni();drawMats();sched();
window.SPN.parts.grass={get:()=>JSON.parse(JSON.stringify(GS)),set:o=>{Object.assign(GS,JSON.parse(JSON.stringify(o)));save();
 cb.checked=GS.on;styleSel.value=STY[GS.style]?GS.style:'custom';fms.value=GS.faceMode||'terrain';cs[0].value=GS.c1;cs[1].value=GS.c2;syncs.forEach(f=>f());drawMats();uni();sched();}};
window.__getGrassExport=()=>({mesh,GS,U});
})();

// ===== BATU SEBAR: batu pahatan stylized / bulat low-poly di-instance di permukaan terrain =====
(()=>{
const KEY='chubby_mini_rocks';
const RS={on:true,style:'chisel',dens:.6,s:.35,sv:.5,cl:.4,sink:.25,c1:'#72767d',c2:'#b4b0a4',mats:['rumput','batu'],seed:1};
try{Object.assign(RS,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(RS));}catch(e){}};
const CAP=6000,NV=3;
const hash=x=>{const s=Math.sin(x*127.1)*43758.5453;return s-Math.floor(s);};
let geos=[];
function buildRockGeos(){
 geos.forEach(g=>g.dispose());geos=[];
 for(let v=0;v<NV;v++){
  const g=new THREE.IcosahedronGeometry(1,1),p=g.attributes.position;
  if(RS.style==='chisel'){
   const planes=[];
   for(let k=0;k<6;k++){
    const a=hash(v*31.7+k*13.3)*6.2832,el=.15+.8*hash(v*19.1+k*7.9);
    planes.push([Math.cos(a)*Math.cos(el),Math.sin(el),Math.sin(a)*Math.cos(el),.54+.24*hash(v*11.3+k*5.1)]);
   }
   for(let i=0;i<p.count;i++){
    let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const n=hash(Math.round(x*40)*1.3+Math.round(y*40)*7.7+Math.round(z*40)*5.3+v*17.1);
    const s=.88+.28*n;x*=s;y*=s*.76;z*=s;
    for(const pl of planes){
     const d=x*pl[0]+y*pl[1]+z*pl[2];
     if(d>pl[3]){const push=(d-pl[3])*.82;x-=pl[0]*push;y-=pl[1]*push;z-=pl[2]*push;}
    }
    if(y<-.48)y=-.48+(y+.48)*.25;
    p.setXYZ(i,x,y,z);
   }
  }else{
   for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),n=hash(Math.round(x*40)*1.3+Math.round(y*40)*7.7+Math.round(z*40)*5.3+v*17.1);
    const k=.72+.5*n;p.setXYZ(i,x*k,y*k*.7,z*k);
   }
  }
  g.computeVertexNormals();geos.push(g);
 }
}
buildRockGeos();
const MATR=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95,metalness:0,flatShading:true});
const rng=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const bs=(A,v)=>{let lo=0,hi=A.length-2;while(lo<hi){const m=(lo+hi+1)>>1;if(A[m]<=v)lo=m;else hi=m-1;}return lo;};
let meshes=[],tmr=0,lastMs='';
const UP=new THREE.Vector3(0,1,0),_q=new THREE.Quaternion(),_q2=new THREE.Quaternion(),_m=new THREE.Matrix4(),_p=new THREE.Vector3(),_s=new THREE.Vector3(),_n=new THREE.Vector3(),_c=new THREE.Color(),_c1=new THREE.Color(),_c2=new THREE.Color();
function clearMeshes(){meshes.forEach(m=>{scene.remove(m);m.dispose&&m.dispose();});meshes=[];}
function rbuild(){
 clearMeshes();
 const T=getT();if(!T)return;
 const {MID,N,PPT,F,gen,paintD,gMesh}=T;
 const ms=MID.join(',');if(ms!==lastMs){lastMs=ms;drawMats();}
 const st=document.getElementById('rstat');
 if(!RS.on||!gMesh){if(st)st.textContent=RS.on?'':'Batu mati.';return;}
 const tg=new Set(RS.mats.map(id=>MID.indexOf(id)).filter(i=>i>=0));
 const kM=window.SPN.mode('rock')==='kuas',mk=kM?window.SPN.mask('rock'):null;
 if(!tg.size&&!kM){if(st)st.textContent='Centang minimal satu bahan.';return;}
 const GX=F.GX,GZ=F.GZ,Y=F.Y,W=GX.length,x0=GX[0],x1=GX[W-1],z0=GZ[0],z1=GZ[GZ.length-1];
 const top=Math.max(0,MID.indexOf(gen.top)),topT=tg.has(top),Wp=N*PPT;
 _c1.set(RS.c1);_c2.set(RS.c2);
 const dens=Math.min(RS.dens,CAP/(N*N)/(1+RS.cl*2));
 const list=[];
 const wOf=(x,z)=>{const px=Math.min(Wp-1,Math.floor((x+N/2)*PPT)),pz=Math.min(Wp-1,Math.floor((z+N/2)*PPT)),o=(pz*Wp+px)*4,pid=paintD[o]-1,al=paintD[o+1]/255;
  return kM?mk[pz*Wp+px]/255:((pid>=0&&al>0)?((tg.has(pid)?al:0)+(topT?1-al:0)):(topT?1:0));};
 const surf=(x,z)=>{const i=bs(GX,x),j=bs(GZ,z),xa=GX[i],xb=GX[i+1],za=GZ[j],zb=GZ[j+1],u=(x-xa)/(xb-xa),v=(z-za)/(zb-za);
  const ya=Y[j*W+i],yb=Y[j*W+i+1],yc=Y[(j+1)*W+i],yd=Y[(j+1)*W+i+1];let y,gx,gz;
  if(u+v<=1){y=ya+u*(yb-ya)+v*(yc-ya);gx=(yb-ya)/(xb-xa);gz=(yc-ya)/(zb-za);}
  else{y=yd+(1-u)*(yc-yd)+(1-v)*(yb-yd);gx=(yd-yc)/(xb-xa);gz=(yd-yb)/(zb-za);}
  return [y,gx,gz];};
 function put(r,x,z,size){
  const [y,gx,gz]=surf(x,z),ny=1/Math.sqrt(gx*gx+1+gz*gz);
  if(ny<.4)return;
  _n.set(-gx*ny,ny,-gz*ny);_n.lerp(UP,.4).normalize();
  _q.setFromUnitVectors(UP,_n);_q2.setFromAxisAngle(UP,r()*6.2832);_q.multiply(_q2);
  const a=.8+.5*r(),b=.7+.5*r(),hh=size*b;
  const sink=RS.sink,half=.7*hh;
  list.push({v:Math.floor(r()*NV),x,y:y+half*(1-2*sink),z,q:_q.clone(),sx:size*a,sy:hh,sz:size*(.8+.5*r()),t:r(),br:.82+.3*r()});
 }
 for(let cz=0;cz<N;cz++)for(let cx=0;cx<N;cx++){
  const r=rng(Math.imul(cz*N+cx+1,2246822519)^(RS.seed*104729)),c=Math.floor(dens)+(r()<dens%1?1:0);
  for(let q=0;q<c;q++){
   const rx=r(),rz=r(),rk=r(),rs=r();
   const x=Math.min(x1-1e-4,Math.max(x0,cx-N/2+rx)),z=Math.min(z1-1e-4,Math.max(z0,cz-N/2+rz));
   if(rk>=wOf(x,z))continue;
   const size=RS.s*(1-RS.sv+2*RS.sv*rs);
   const before=list.length;put(r,x,z,size);
   if(list.length>before){
    const sat=r()<RS.cl?1+Math.floor(r()*3):0;
    for(let k=0;k<sat;k++){
     const ang=r()*6.2832,dd=size*(.9+.9*r()),sx=x+Math.cos(ang)*dd,sz=z+Math.sin(ang)*dd;
     if(sx<x0||sx>=x1-1e-4||sz<z0||sz>=z1-1e-4)continue;
     if(r()>=wOf(sx,sz))continue;
     put(r,sx,sz,size*(.3+.3*r()));
    }
   }
   if(list.length>=CAP)break;
  }
 }
 if(st)st.textContent=list.length+' batu'+(RS.dens>dens?' (dibatasi)':'')+'.';
 if(!list.length)return;
 for(let v=0;v<NV;v++){
  const L=list.filter(o=>o.v===v);if(!L.length)continue;
  const im=new THREE.InstancedMesh(geos[v],MATR,L.length);
  L.forEach((o,i)=>{_p.set(o.x,o.y,o.z);_s.set(o.sx,o.sy,o.sz);_m.compose(_p,o.q,_s);im.setMatrixAt(i,_m);
   _c.copy(_c1).lerp(_c2,o.t).multiplyScalar(o.br);im.setColorAt(i,_c);});
  im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;
  im.castShadow=true;im.receiveShadow=true;im.frustumCulled=false;scene.add(im);meshes.push(im);
 }
}
const sched=()=>{clearTimeout(tmr);tmr=setTimeout(rbuild,200);};
window.__rocks=sched;
window.addEventListener('pointerup',()=>{if(document.body.dataset.tab==='tex')sched();},true);
['gclr','p_clear'].forEach(i=>{const e=document.getElementById(i);if(e)e.addEventListener('click',sched);});
const ui=document.getElementById('rock-ui');
const syncs=[];
const onl=document.createElement('label');onl.className='chk';onl.innerHTML='<input type="checkbox"> Batu aktif';
const cb=onl.firstChild;cb.checked=RS.on;cb.onchange=()=>{RS.on=cb.checked;save();sched();};ui.appendChild(onl);
const stRow=document.createElement('div');stRow.className='row';stRow.innerHTML='<label style="width:auto">Gaya batu</label><select><option value="chisel">Pahatan Stylized</option><option value="round">Bulat Alami</option></select>';
const stSel=stRow.querySelector('select');stSel.value=RS.style||'chisel';stSel.onchange=()=>{RS.style=stSel.value;save();buildRockGeos();sched();};ui.appendChild(stRow);
const md=document.createElement('div');md.className='row';md.innerHTML='<label style="width:auto">Mode</label><select><option value="auto">Auto (bahan)</option><option value="kuas">Kuas (digosok)</option></select>';
const ms=md.querySelector('select');ms.value=window.SPN.mode('rock');ms.onchange=()=>window.SPN.setMode('rock',ms.value);
window.SPN.on('rock',()=>{ms.value=window.SPN.mode('rock');mb.hidden=window.SPN.mode('rock')==='kuas';});
const mb=document.createElement('div');mb.innerHTML='<b>Muncul di bahan</b>';const matbox=document.createElement('div');mb.appendChild(matbox);ui.appendChild(md);ui.appendChild(mb);mb.hidden=window.SPN.mode('rock')==='kuas';
function drawMats(){const T=getT();if(!T)return;matbox.innerHTML='';T.MID.forEach(id=>{const l=document.createElement('label');l.className='chk';l.innerHTML='<input type="checkbox"> <span></span>';const c=l.firstChild;l.lastChild.textContent=id;c.checked=RS.mats.includes(id);
 c.onchange=()=>{RS.mats=RS.mats.filter(x=>x!==id);if(c.checked)RS.mats.push(id);save();sched();};matbox.appendChild(l);});}
function slider(lbl,key,min,max,step,fmt){
 const d=document.createElement('div');d.innerHTML='<div class="row"><label style="width:auto"></label></div><div class="row"><input type="range"></div>';
 const l=d.querySelector('label'),r=d.querySelector('input');r.min=min;r.max=max;r.step=step;r.value=RS[key];
 const t=()=>{l.textContent=lbl+': '+fmt(RS[key]);};t();syncs.push(()=>{r.value=RS[key];t();});
 r.oninput=()=>{RS[key]=+r.value;t();save();sched();};ui.appendChild(d);
}
slider('Kerapatan (batu per petak)','dens',0,6,.1,v=>v.toFixed(1));
slider('Ukuran','s',.1,1.5,.05,v=>v.toFixed(2));
slider('Variasi ukuran','sv',0,.9,.05,v=>Math.round(v*100)+'%');
slider('Gerombol (batu kecil di sekitar)','cl',0,1,.05,v=>Math.round(v*100)+'%');
slider('Terpendam di tanah','sink',0,.5,.05,v=>Math.round(v*100)+'%');
const cr=document.createElement('div');cr.className='row';cr.innerHTML='<label style="width:auto">Warna A</label><input type="color"><label style="width:auto">B</label><input type="color">';
const cs=cr.querySelectorAll('input');cs[0].value=RS.c1;cs[1].value=RS.c2;
cs[0].oninput=()=>{RS.c1=cs[0].value;save();sched();};cs[1].oninput=()=>{RS.c2=cs[1].value;save();sched();};ui.appendChild(cr);
const rb=document.createElement('div');rb.className='row';rb.innerHTML='<button>Acak ulang sebaran batu</button>';rb.firstChild.onclick=()=>{RS.seed++;save();sched();};ui.appendChild(rb);
const hn=document.createElement('p');hn.className='hint';hn.id='rstat';ui.appendChild(hn);
const h2=document.createElement('p');h2.className='hint';h2.textContent='Batu muncul di bahan yang dicentang (termasuk hasil cat kuas), ikut bukit, dan tidak muncul di dinding curam. Cat bahan batu di satu area lalu centang hanya batu kalau mau batu bergerombol di sana saja.';ui.appendChild(h2);
drawMats();sched();
window.SPN.parts.rock={get:()=>JSON.parse(JSON.stringify(RS)),set:o=>{Object.assign(RS,JSON.parse(JSON.stringify(o)));save();
 cb.checked=RS.on;stSel.value=RS.style||'chisel';cs[0].value=RS.c1;cs[1].value=RS.c2;syncs.forEach(f=>f());drawMats();buildRockGeos();sched();}};
window.__getRockMeshes=()=>meshes;
})();

// ===== POHON & ASET STYLIZED: pohon broadleaf, cemara, sakura, maple, birch, kering, semak, pakis/bunga, jamur, batu jalan =====
(()=>{
const KEY='chubby_mini_trees';
const PAL=[
 ['#473021','#7b543a'], // 0 bark warm
 ['#534640','#8a7b73'], // 1 bark red/maple
 ['#9d9f9c','#f0f0ed'], // 2 bark birch
 ['#45413e','#77716c'], // 3 bark dead
 ['#48a01a','#a6ea3f'], // 4 broadleaf green
 ['#17521e','#3a9b35'], // 5 pine green
 ['#be7be6','#f6cbff'], // 6 sakura lavender-pink
 ['#9b1414','#ff3a24'], // 7 maple red
 ['#cf410b','#ffa724'], // 8 autumn orange
 ['#35821c','#88d838'], // 9 bush & fern green
 ['#d9488b','#ffa1cc'], // 10 flower pink
 ['#d6920a','#ffe347'], // 11 flower yellow
 ['#b8b2a9','#f5f2eb'], // 12 mushroom stem/white
 ['#c65612','#ffb347'], // 13 mushroom cap orange
 ['#767a80','#cdd2d8']  // 14 cobble / boulder stone
];
const SPECIES=[
 {id:'broadleaf',name:'Pohon Hijau'},
 {id:'pine',name:'Pohon Cemara'},
 {id:'sakura',name:'Pohon Sakura'},
 {id:'maple',name:'Pohon Maple Merah'},
 {id:'birch',name:'Pohon Birch Oranye'},
 {id:'dead',name:'Pohon Kering'},
 {id:'bush',name:'Semak Berbunga'},
 {id:'fern',name:'Pakis & Bunga'},
 {id:'mushroom',name:'Jamur Hutan'},
 {id:'cobble',name:'Batu Jalan / Boulder'}
];
const TS={
 on:true,dens:.06,s:1.15,sv:.3,sink:.08,mats:['rumput'],seed:1,
 types:['broadleaf','pine','bush','fern'],pick:'broadleaf',klik:false,placed:[]
};
try{Object.assign(TS,JSON.parse(localStorage.getItem(KEY)||'{}'));if(!Array.isArray(TS.placed))TS.placed=[];}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(TS));}catch(e){}};
const palCols=PAL.map(([a,b])=>[new THREE.Color(a),new THREE.Color(b)]);
const hash=x=>{const s=Math.sin(x*127.1)*43758.5453;return s-Math.floor(s);};
const rng=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const bs=(A,v)=>{let lo=0,hi=A.length-2;while(lo<hi){const m=(lo+hi+1)>>1;if(A[m]<=v)lo=m;else hi=m-1;}return lo;};
const clamp01=v=>v<0?0:v>1?1:v;

// ---- alphaMap kartu daun: kiri putih penuh (batang, tabung, dll), kanan gerombol daun (putih = ada, hitam = bolong) ----
const LEAFTEX=(()=>{
 const cv=document.createElement('canvas');cv.width=128;cv.height=64;
 const c=cv.getContext('2d');c.fillStyle='#000';c.fillRect(0,0,128,64);c.fillStyle='#fff';c.fillRect(0,0,56,64);
 let sd=12345;const rr=()=>{sd=(sd*1664525+1013904223)>>>0;return sd/4294967296;};
 c.beginPath();c.arc(96,32,11,0,Math.PI*2);c.fill();
 for(let k=0;k<18;k++){
  const a=rr()*Math.PI*2,d=Math.pow(rr(),.7)*17,x=96+Math.cos(a)*d,y=32+Math.sin(a)*d;
  c.save();c.translate(x,y);c.rotate(a+(rr()-.5)*.6);c.beginPath();c.ellipse(0,0,8,4.5,0,0,Math.PI*2);c.fill();c.restore();
 }
 const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;t.needsUpdate=true;return t;
})();
// [tinggi acuan (m), amplitudo goyang (m), napas naik-turun (0..1, opsional)]. 0 = diam.
const SWAY={broadleaf:[2.4,.07],pine:[2.85,.05],sakura:[2.1,.08],maple:[2.4,.07],birch:[2.6,.07],dead:[1,0],bush:[.6,.035],fern:[.5,.08],mushroom:[.4,.02,.05],cobble:[1,0]};
const matCache={};
function matFor(id){
 if(matCache[id])return matCache[id];
 const [H,amp,bob]=SWAY[id]||[1,0];
 const m=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.78,metalness:.02,alphaMap:LEAFTEX,alphaTest:.5});
 Anim.swayTree(m,H,amp,bob);
 matCache[id]=m;return m;
}

// pita daun: garis tengah pts [x,y,z] dengan setengah lebar wid[i]. Dibuat dua muka (depan dan belakang) supaya terlihat dua arah tanpa DoubleSide.
function addRibbon(parts,pts,wid,nrm,stripIdx){
 const n=pts.length,vc=n*2,pos=new Float32Array(vc*3),nor=new Float32Array(vc*3),col=new Float32Array(vc*3),uv=new Float32Array(vc*2),idx=new Uint32Array((n-1)*12);
 const [ca,cb]=palCols[stripIdx],cT=new THREE.Color(),nl=Math.hypot(nrm[0],nrm[1],nrm[2])||1;
 for(let i=0;i<n;i++){
  const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)];
  let dx=b[0]-a[0],dz=b[2]-a[2];const dl=Math.hypot(dx,dz)||1;dx/=dl;dz/=dl;
  const sx=-dz,sz=dx,w=wid[i];cT.copy(ca).lerp(cb,clamp01(.12+.8*i/(n-1)));
  for(let sd=0;sd<2;sd++){
   const vi=i*2+sd,k=sd?1:-1;
   pos[vi*3]=pts[i][0]+sx*w*k;pos[vi*3+1]=pts[i][1];pos[vi*3+2]=pts[i][2]+sz*w*k;
   nor[vi*3]=nrm[0]/nl;nor[vi*3+1]=nrm[1]/nl;nor[vi*3+2]=nrm[2]/nl;
   col[vi*3]=cT.r;col[vi*3+1]=cT.g;col[vi*3+2]=cT.b;
   uv[vi*2]=(stripIdx*8+4)/128;uv[vi*2+1]=clamp01(.12+.8*i/(n-1));   // uv palet untuk export (tidak dipakai render)
  }
 }
 let k=0;
 for(let i=0;i<n-1;i++){
  const L0=i*2,R0=i*2+1,L1=i*2+2,R1=i*2+3;
  idx[k++]=L0;idx[k++]=R0;idx[k++]=R1;idx[k++]=L0;idx[k++]=R1;idx[k++]=L1;
  idx[k++]=L0;idx[k++]=R1;idx[k++]=R0;idx[k++]=L0;idx[k++]=L1;idx[k++]=R1;
 }
 parts.push({pos,nor,col,uv,idx});
}
// daun pakis: melengkung keluar dari (ox,oy,oz), tepi bergerigi
function addFrond(parts,ox,oy,oz,ang,len,rise,W,seg,serr,stripIdx){
 const pts=[],wid=[],ca=Math.cos(ang),sa=Math.sin(ang);
 for(let i=0;i<=seg;i++){
  const t=i/seg;
  pts.push([ox+ca*len*t,oy+.04+rise*(3*t*(1-t)+.15*t),oz+sa*len*t]);
  let w=W*Math.pow(Math.sin(Math.PI*Math.min(1,t*.92+.04)),.8);
  if(i===seg)w=0;else if(serr&&i>0&&i%2===1)w*=.55;
  wid.push(w);
 }
 addRibbon(parts,pts,wid,[ca*.3,1,sa*.3],stripIdx);
}
// bunga kelopak: 6 kelopak runcing menyebar, pusat bola kecil
function addFlowerHead(parts,x,y,z,r,stripPetal,stripCenter,seed){
 const np=6;
 for(let k=0;k<np;k++){
  const a=k/np*Math.PI*2+seed,ca=Math.cos(a),sa=Math.sin(a);
  addRibbon(parts,[[x,y,z],[x+ca*r*.55,y+r*.16,z+sa*r*.55],[x+ca*r,y+r*.32,z+sa*r]],[r*.1,r*.42,0],[ca*.5,1,sa*.5],stripPetal);
 }
 addLeafBlob(parts,x,y+r*.12,z,r*.3,r*.22,r*.3,0,seed*7+1,stripCenter,[x,y,z],y-r*.2,y+r*.4);
}
// gerombol daun: n kartu menghadap keluar di sekitar pusat gumpalan. Normal bulat dari pusat mahkota (sama seperti addLeafBlob).
function addLeafCards(parts,cx,cy,cz,rx,ry,rz,n,seed,stripIdx,crownC,crownY0,crownY1){
 const R2=rng(Math.imul(Math.round(seed*13)+7,2654435761)),vc=n*4;
 const pos=new Float32Array(vc*3),nor=new Float32Array(vc*3),col=new Float32Array(vc*3),uv=new Float32Array(vc*2),pal=new Float32Array(vc*2),idx=new Uint32Array(n*12);
 const [ca,cb]=palCols[stripIdx],cT=new THREE.Color(),avg=(rx+rz)*.5;
 const UVS=[[.5,0],[1,0],[1,1],[.5,1]],CRN=[[-1,-1],[1,-1],[1,1],[-1,1]];
 for(let c=0;c<n;c++){
  let dx,dy,dz,l;do{dx=R2()*2-1;dy=R2()*2-1;dz=R2()*2-1;l=Math.hypot(dx,dy,dz);}while(l<.2||l>1);
  dx/=l;dy/=l;dz/=l;
  const pr=.35+.45*R2(),px=cx+dx*rx*pr,py=cy+dy*ry*pr,pz=cz+dz*rz*pr;
  const hint=Math.abs(dy)>.9?[1,0,0]:[0,1,0];
  let ux=dy*hint[2]-dz*hint[1],uy=dz*hint[0]-dx*hint[2],uz=dx*hint[1]-dy*hint[0];const ul=Math.hypot(ux,uy,uz)||1;ux/=ul;uy/=ul;uz/=ul;
  let vx=dy*uz-dz*uy,vy=dz*ux-dx*uz,vz=dx*uy-dy*ux;
  const ph=R2()*Math.PI*2,cp=Math.cos(ph),sp=Math.sin(ph);
  const u2=[ux*cp+vx*sp,uy*cp+vy*sp,uz*cp+vz*sp],v2=[-ux*sp+vx*cp,-uy*sp+vy*cp,-uz*sp+vz*cp];
  const h=avg*(.8+.3*R2());
  for(let q=0;q<4;q++){
   const vi=c*4+q,sx=CRN[q][0]*h,sy=CRN[q][1]*h;
   const X=px+u2[0]*sx+v2[0]*sy,Y=py+u2[1]*sx+v2[1]*sy,Z=pz+u2[2]*sx+v2[2]*sy;
   pos[vi*3]=X;pos[vi*3+1]=Y;pos[vi*3+2]=Z;
   let nx=X-crownC[0],ny=Y-crownC[1],nz=Z-crownC[2];const nl0=Math.hypot(nx,ny,nz)||1;
   nx=nx/nl0*.68+dx*.32;ny=ny/nl0*.68+dy*.32;nz=nz/nl0*.68+dz*.32;const nl=Math.hypot(nx,ny,nz)||1;nx/=nl;ny/=nl;nz/=nl;
   nor[vi*3]=nx;nor[vi*3+1]=ny;nor[vi*3+2]=nz;
   const sh=clamp01(.15+.65*clamp01((Y-crownY0)/Math.max(.1,crownY1-crownY0))+.2*Math.max(0,ny));
   cT.copy(ca).lerp(cb,sh);col[vi*3]=cT.r;col[vi*3+1]=cT.g;col[vi*3+2]=cT.b;
   uv[vi*2]=UVS[q][0];uv[vi*2+1]=UVS[q][1];pal[vi*2]=(stripIdx*8+4)/128;pal[vi*2+1]=sh;
  }
  const o=c*4,k=c*12;
  idx[k]=o;idx[k+1]=o+1;idx[k+2]=o+2;idx[k+3]=o;idx[k+4]=o+2;idx[k+5]=o+3;
  idx[k+6]=o;idx[k+7]=o+2;idx[k+8]=o+1;idx[k+9]=o;idx[k+10]=o+3;idx[k+11]=o+2;
 }
 parts.push({pos,nor,col,uv,pal,idx,card:true});
}

function mergeParts(parts){
 let tv=0,ti=0;
 for(const p of parts){tv+=p.pos.length/3;ti+=p.idx.length;}
 const pos=new Float32Array(tv*3),nor=new Float32Array(tv*3),col=new Float32Array(tv*3),uv=new Float32Array(tv*2),palUv=new Float32Array(tv*2),isCard=new Float32Array(tv),idx=new Uint32Array(ti);
 let vo=0,io=0;
 for(const p of parts){
  const vc=p.pos.length/3;
  pos.set(p.pos,vo*3);nor.set(p.nor,vo*3);col.set(p.col,vo*3);
  if(p.card){uv.set(p.uv,vo*2);palUv.set(p.pal,vo*2);for(let k=0;k<vc;k++)isCard[vo+k]=1;}else{palUv.set(p.uv,vo*2);for(let k=0;k<vc;k++){uv[(vo+k)*2]=.2;uv[(vo+k)*2+1]=.5;}}   // bagian non-kartu membaca area putih penuh di alphaMap
  for(let k=0;k<p.idx.length;k++)idx[io+k]=vo+p.idx[k];
  vo+=vc;io+=p.idx.length;
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.BufferAttribute(pos,3));
 g.setAttribute('normal',new THREE.BufferAttribute(nor,3));
 g.setAttribute('color',new THREE.BufferAttribute(col,3));
 g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
 g.setAttribute('palUv',new THREE.BufferAttribute(palUv,2));   // uv palet (untuk export)
 g.setAttribute('isCard',new THREE.BufferAttribute(isCard,1));   // 1 = vertex kartu daun (alpha)
 g.setIndex(new THREE.BufferAttribute(idx,1));
 return g;
}

function addTube(parts,pts,rads,sides,stripIdx,capTop){
 const nRing=pts.length,vc=nRing*sides+(capTop?1:0),ic=(nRing-1)*sides*6+(capTop?sides*3:0);
 const pos=new Float32Array(vc*3),nor=new Float32Array(vc*3),col=new Float32Array(vc*3),uv=new Float32Array(vc*2),idx=new Uint32Array(ic);
 const u=(stripIdx*8+4)/128,[ca,cb]=palCols[stripIdx],cTmp=new THREE.Color();
 const T=new THREE.Vector3(),U=new THREE.Vector3(),V=new THREE.Vector3(),up=new THREE.Vector3(0,1,0),alt=new THREE.Vector3(1,0,0);
 for(let i=0;i<nRing;i++){
  const p0=pts[Math.max(0,i-1)],p1=pts[Math.min(nRing-1,i+1)];
  T.set(p1[0]-p0[0],p1[1]-p0[1],p1[2]-p0[2]).normalize();
  U.crossVectors(T,Math.abs(T.dot(up))>.92?alt:up).normalize();
  V.crossVectors(T,U).normalize();
  const r=rads[i],t=i/(nRing-1),sh=clamp01(.12+.82*t);
  cTmp.copy(ca).lerp(cb,sh);
  for(let s=0;s<sides;s++){
   const a=s/sides*Math.PI*2,cs=Math.cos(a),sn=Math.sin(a);
   const nx=U.x*cs+V.x*sn,ny=U.y*cs+V.y*sn,nz=U.z*cs+V.z*sn;
   const vi=i*sides+s;
   pos[vi*3]=pts[i][0]+nx*r;pos[vi*3+1]=pts[i][1]+ny*r;pos[vi*3+2]=pts[i][2]+nz*r;
   nor[vi*3]=nx;nor[vi*3+1]=ny;nor[vi*3+2]=nz;
   col[vi*3]=cTmp.r;col[vi*3+1]=cTmp.g;col[vi*3+2]=cTmp.b;
   uv[vi*2]=u;uv[vi*2+1]=sh;
  }
 }
 let k=0;
 for(let i=0;i<nRing-1;i++){
  for(let s=0;s<sides;s++){
   const s2=(s+1)%sides,a=i*sides+s,b=i*sides+s2,c=(i+1)*sides+s,d=(i+1)*sides+s2;
   idx[k++]=a;idx[k++]=b;idx[k++]=d;idx[k++]=a;idx[k++]=d;idx[k++]=c;
  }
 }
 if(capTop){
  const topI=nRing*sides,lastP=pts[nRing-1];
  cTmp.copy(cb);
  pos[topI*3]=lastP[0];pos[topI*3+1]=lastP[1];pos[topI*3+2]=lastP[2];
  nor[topI*3]=T.x;nor[topI*3+1]=T.y;nor[topI*3+2]=T.z;
  col[topI*3]=cTmp.r;col[topI*3+1]=cTmp.g;col[topI*3+2]=cTmp.b;
  uv[topI*2]=u;uv[topI*2+1]=1;
  const base=(nRing-1)*sides;
  for(let s=0;s<sides;s++){idx[k++]=base+s;idx[k++]=base+(s+1)%sides;idx[k++]=topI;}
 }
 parts.push({pos,nor,col,uv,idx});
}

function addLeafBlob(parts,cx,cy,cz,rx,ry,rz,detail,seed,stripIdx,crownC,crownY0,crownY1){
 const g=new THREE.IcosahedronGeometry(1,detail);
 const pA=g.attributes.position,nA=g.attributes.normal,iA=g.index;
 const vc=pA.count,pos=new Float32Array(vc*3),nor=new Float32Array(vc*3),col=new Float32Array(vc*3),uv=new Float32Array(vc*2);
 const u=(stripIdx*8+4)/128,[ca,cb]=palCols[stripIdx],cTmp=new THREE.Color();
 const idx=iA?new Uint32Array(iA.array):(()=>{const a=new Uint32Array(vc);for(let i=0;i<vc;i++)a[i]=i;return a;})();
 for(let i=0;i<vc;i++){
  const ox=pA.getX(i),oy=pA.getY(i),oz=pA.getZ(i);
  const w=1+.14*Math.sin(ox*4.2+seed)+.1*Math.cos(oy*5.1-seed*1.7)+.1*Math.sin(oz*4.7+seed*2.3);
  const vx=cx+ox*rx*w,vy=cy+oy*ry*w,vz=cz+oz*rz*w;
  pos[i*3]=vx;pos[i*3+1]=vy;pos[i*3+2]=vz;
  let sx=vx-crownC[0],sy=vy-crownC[1],sz=vz-crownC[2],sl=Math.hypot(sx,sy,sz)||1;
  sx/=sl;sy/=sl;sz/=sl;
  const lx=nA.getX(i),ly=nA.getY(i),lz=nA.getZ(i);
  let nx=sx*.68+lx*.32,ny=sy*.68+ly*.32,nz=sz*.68+lz*.32,nl=Math.hypot(nx,ny,nz)||1;
  nx/=nl;ny/=nl;nz/=nl;
  nor[i*3]=nx;nor[i*3+1]=ny;nor[i*3+2]=nz;
  const hFrac=clamp01((vy-crownY0)/Math.max(.1,crownY1-crownY0));
  const sh=clamp01(.15+.65*hFrac+.2*Math.max(0,ny));
  cTmp.copy(ca).lerp(cb,sh);
  col[i*3]=cTmp.r;col[i*3+1]=cTmp.g;col[i*3+2]=cTmp.b;
  uv[i*2]=u;uv[i*2+1]=sh;
 }
 g.dispose();
 parts.push({pos,nor,col,uv,idx});
}

function addPineTier(parts,cy,rBot,rTop,h,sides,seed,stripIdx){
 const nVerts=sides*2+1,pos=new Float32Array(nVerts*3),nor=new Float32Array(nVerts*3),col=new Float32Array(nVerts*3),uv=new Float32Array(nVerts*2);
 const idx=new Uint32Array(sides*9);
 const u=(stripIdx*8+4)/128,[ca,cb]=palCols[stripIdx],cTmp=new THREE.Color();
 for(let s=0;s<sides;s++){
  const a=s/sides*Math.PI*2,jag=(s%2===0?1.16:.86)*(1+.12*Math.sin(s*2.7+seed));
  const rb=rBot*jag,rt=rTop*(1+.08*Math.cos(s*3.1+seed));
  const cs=Math.cos(a),sn=Math.sin(a),drop=(s%2===0?-.07*h:.02*h);
  pos[s*3]=cs*rb;pos[s*3+1]=cy+drop;pos[s*3+2]=sn*rb;
  nor[s*3]=cs*.85;nor[s*3+1]=.48;nor[s*3+2]=sn*.85;
  cTmp.copy(ca).lerp(cb,.18);col[s*3]=cTmp.r;col[s*3+1]=cTmp.g;col[s*3+2]=cTmp.b;uv[s*2]=u;uv[s*2+1]=.18;
  const i2=sides+s;
  pos[i2*3]=cs*rt;pos[i2*3+1]=cy+h*.72;pos[i2*3+2]=sn*rt;
  nor[i2*3]=cs*.7;nor[i2*3+1]=.7;nor[i2*3+2]=sn*.7;
  cTmp.copy(ca).lerp(cb,.75);col[i2*3]=cTmp.r;col[i2*3+1]=cTmp.g;col[i2*3+2]=cTmp.b;uv[i2*2]=u;uv[i2*2+1]=.75;
 }
 const topI=sides*2;
 pos[topI*3]=0;pos[topI*3+1]=cy+h;pos[topI*3+2]=0;
 nor[topI*3]=0;nor[topI*3+1]=1;nor[topI*3+2]=0;
 col[topI*3]=cb.r;col[topI*3+1]=cb.g;col[topI*3+2]=cb.b;uv[topI*2]=u;uv[topI*2+1]=1;
 let k=0;
 for(let s=0;s<sides;s++){
  const s2=(s+1)%sides;
  idx[k++]=s;idx[k++]=s2;idx[k++]=sides+s2;idx[k++]=s;idx[k++]=sides+s2;idx[k++]=sides+s;
  idx[k++]=sides+s;idx[k++]=sides+s2;idx[k++]=topI;
 }
 parts.push({pos,nor,col,uv,idx});
}

function addChiseledPart(parts,cx,cy,cz,rx,ry,rz,seed,stripIdx){
 const g=new THREE.IcosahedronGeometry(1,0);
 const pA=g.attributes.position,iA=g.index;
 const rawIdx=iA?iA.array:(()=>{const a=[];for(let i=0;i<pA.count;i++)a.push(i);return a;})();
 const verts=[];
 for(let i=0;i<pA.count;i++){
  let x=pA.getX(i),y=pA.getY(i),z=pA.getZ(i);
  const k=.82+.35*hash(Math.round(x*30)*3.1+Math.round(y*30)*5.7+Math.round(z*30)*7.3+seed);
  verts.push([cx+x*rx*k,cy+y*ry*k,cz+z*rz*k]);
 }
 const triCnt=Math.floor(rawIdx.length/3),vc=triCnt*3;
 const pos=new Float32Array(vc*3),nor=new Float32Array(vc*3),col=new Float32Array(vc*3),uv=new Float32Array(vc*2),idx=new Uint32Array(vc);
 const u=(stripIdx*8+4)/128,[ca,cb]=palCols[stripIdx],cTmp=new THREE.Color();
 for(let t=0;t<triCnt;t++){
  const a=verts[rawIdx[t*3]],b=verts[rawIdx[t*3+1]],c=verts[rawIdx[t*3+2]];
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
  let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,nl=Math.hypot(nx,ny,nz)||1;
  nx/=nl;ny/=nl;nz/=nl;
  const sh=clamp01(.32+.62*clamp01(ny*.5+.5));
  cTmp.copy(ca).lerp(cb,sh);
  [a,b,c].forEach((pt,m)=>{
   const vi=t*3+m;
   pos[vi*3]=pt[0];pos[vi*3+1]=pt[1];pos[vi*3+2]=pt[2];
   nor[vi*3]=nx;nor[vi*3+1]=ny;nor[vi*3+2]=nz;
   col[vi*3]=cTmp.r;col[vi*3+1]=cTmp.g;col[vi*3+2]=cTmp.b;
   uv[vi*2]=u;uv[vi*2+1]=sh;idx[vi]=vi;
  });
 }
 g.dispose();
 parts.push({pos,nor,col,uv,idx});
}

function makeSpeciesGeo(spId,v){
 const R=rng(Math.imul(v+1,9973)^spId.split('').reduce((a,c)=>a*31+c.charCodeAt(0),7));
 const parts=[];
 const leanX=(R()-.5)*.28,leanZ=(R()-.5)*.28;

 if(spId==='broadleaf'||spId==='sakura'||spId==='maple'||spId==='birch'){
  const barkStrip=spId==='maple'?1:spId==='birch'?2:0;
  const leafStrip=spId==='broadleaf'?4:spId==='sakura'?6:spId==='maple'?7:8;
  const H=spId==='birch'?2.6:spId==='sakura'?2.05:2.35;
  const baseR=spId==='birch'?.11:spId==='sakura'?.18:.19;
  const midX=leanX*.45,midZ=leanZ*.45,topX=leanX*(spId==='sakura'?1.35:1.0),topZ=leanZ*(spId==='sakura'?1.35:1.0);
  addTube(parts,[[0,-.08,0],[midX*.4,H*.18,midZ*.4],[midX,H*.48,midZ],[topX,H*.74,topZ]],[baseR*1.45,baseR*.95,baseR*.68,baseR*.45],6,barkStrip,true);
  const nBr=spId==='birch'?3:3+Math.floor(R()*2);
  const crownC=[topX,H*.86,topZ],y0=H*.55,y1=H*1.18;
  for(let b=0;b<nBr;b++){
   const ang=b/nBr*6.2832+(R()-.5)*.6,rad=(spId==='sakura'?.65:.45)+R()*.22,by=H*(.58+.16*R()),ey=H*(.78+.22*R());
   const bx=topX+Math.cos(ang)*rad,bz=topZ+Math.sin(ang)*rad;
   addTube(parts,[[midX+(topX-midX)*.6,H*.56,midZ+(topZ-midZ)*.6],[topX+Math.cos(ang)*rad*.48,(by+ey)*.48,topZ+Math.sin(ang)*rad*.48],[bx,ey,bz]],[baseR*.46,baseR*.3,baseR*.16],5,barkStrip,true);
   const cr=spId==='birch'?.38:spId==='sakura'?.55:.48;
   addLeafCards(parts,bx,ey+.1,bz,cr*(1+.2*R()),cr*(spId==='sakura'?.62:.82),cr*(1+.2*R()),7,b*17.3+v*5,leafStrip,crownC,y0,y1);
  }
  addLeafBlob(parts,topX,H*.96,topZ,(spId==='sakura'?.62:.54)*.8,(spId==='birch'?.52:.45)*.8,(spId==='sakura'?.6:.52)*.8,0,v*41.2,leafStrip,crownC,y0,y1);   // inti gelap supaya tidak bolong
  addLeafCards(parts,topX,H*.96,topZ,spId==='sakura'?.62:.54,spId==='birch'?.52:.45,spId==='sakura'?.6:.52,10,v*41.2+1,leafStrip,crownC,y0,y1);
  addLeafBlob(parts,topX+(R()-.5)*.3,H*.84,topZ+(R()-.5)*.3,.3,.27,.3,0,v*19.9+3,leafStrip,crownC,y0,y1);
  addLeafCards(parts,topX+(R()-.5)*.3,H*.84,topZ+(R()-.5)*.3,.4,.36,.4,6,v*19.9+4,leafStrip,crownC,y0,y1);
 }else if(spId==='pine'){
  const H=2.85;
  addTube(parts,[[0,-.08,0],[leanX*.3,H*.32,leanZ*.3],[leanX*.5,H*.68,leanZ*.5]],[.18,.11,.05],6,0,true);
  const tiers=5;
  for(let t=0;t<tiers;t++){
   const f=t/(tiers-1),cy=H*(.28+f*.52),rB=(1-f*.62)*.82,rT=rB*.32,th=H*(.28-.02*t);
   addPineTier(parts,cy,rB,rT,th,10,t*9.7+v*13,5);
  }
 }else if(spId==='dead'){
  const H=2.2;
  addTube(parts,[[0,-.08,0],[leanX*.5,H*.28,leanZ*.5],[leanX,H*.64,leanZ],[leanX*1.1,H*.96,leanZ*1.1]],[.18,.11,.06,.02],6,3,true);
  for(let b=0;b<5;b++){
   const ang=b/5*6.2832+R()*.5,yStart=H*(.38+b*.09),len=.45+.35*R();
   const sx=leanX*(yStart/H),sz=leanZ*(yStart/H);
   const mx=sx+Math.cos(ang)*len*.55,my=yStart+len*.4,mz=sz+Math.sin(ang)*len*.55;
   const ex=sx+Math.cos(ang)*len,ey=yStart+len*.72,ez=sz+Math.sin(ang)*len;
   addTube(parts,[[sx,yStart,sz],[mx,my,mz],[ex,ey,ez]],[.07,.04,.012],5,3,true);
   const ang2=ang+(R()>.5?.65:-.65);
   addTube(parts,[[mx,my,mz],[mx+Math.cos(ang2)*len*.42,my+len*.34,mz+Math.sin(ang2)*len*.42]],[.038,.01],4,3,true);
  }
 }else if(spId==='bush'){
  const c=[0,.28,0];
  for(let k=0;k<4;k++){
   const a=k/4*6.2832+R()*.6,d=.2+.12*R();
   addLeafCards(parts,Math.cos(a)*d,.22+.06*R(),Math.sin(a)*d,.32,.24,.32,5,k*7+v*11,9,c,0,.62);
  }
  addLeafBlob(parts,0,.35,0,.36,.28,.36,1,v*19,9,c,0,.62);
  for(let f=0;f<5;f++){
   const a=f/5*6.2832+R(),d=.15+.22*R(),fy=.34+.15*R(),st=f%2===0?10:11;
   addFlowerHead(parts,Math.cos(a)*d,fy,Math.sin(a)*d,.1,st,st===10?11:13,f*5+v);
  }
 }else if(spId==='fern'){
  for(let b=0;b<7;b++){
   const a=b/7*6.2832+(R()-.5)*.35;
   addFrond(parts,0,0,0,a,.5+.18*R(),.2+.1*R(),.085,9,true,9);
  }
  for(let b=0;b<4;b++){
   const a=b/4*6.2832+.4+(R()-.5)*.4;
   addFrond(parts,0,0,0,a,.3+.1*R(),.28,.06,7,true,9);
  }
  for(let f=0;f<3;f++){
   const a=f/3*6.2832+.4,d=.18+.1*R(),fy=.26+.08*R(),st=f===0?10:11;
   addTube(parts,[[Math.cos(a)*d*.5,0,Math.sin(a)*d*.5],[Math.cos(a)*d,fy,Math.sin(a)*d]],[.018,.012],4,9,false);
   addFlowerHead(parts,Math.cos(a)*d,fy+.02,Math.sin(a)*d,.11,st,st===10?11:13,f*9+v);
  }
 }else if(spId==='mushroom'){
  for(let m=0;m<3;m++){
   const a=m*2.1+R()*.5,d=m===0?0:.18+.08*R(),sc=m===0?1:(.55+.2*R());
   const x=Math.cos(a)*d,z=Math.sin(a)*d,mh=.38*sc,lx=(R()-.5)*.08*sc,lz=(R()-.5)*.08*sc;
   addTube(parts,[[x,-.03,z],[x+lx*.5,mh*.45,z+lz*.5],[x+lx,mh*.86,z+lz]],[.065*sc,.045*sc,.055*sc],6,12,false);
   addLeafBlob(parts,x+lx,mh*.92,z+lz,.2*sc,.11*sc,.2*sc,1,m*11+v,13,[x+lx,mh*.85,z+lz],mh*.75,mh*1.1);
  }
 }else{
  for(let k=0;k<5;k++){
   const a=k/5*6.2832+R()*.4,d=k===0?0:.22+.18*R(),rx=(.18+.1*R())*(k===0?1.2:.85);
   addChiseledPart(parts,Math.cos(a)*d,.04,Math.sin(a)*d,rx,.07+.04*R(),rx*(.75+.35*R()),k*13.7+v*7,14);
  }
 }
 return mergeParts(parts);
}

const NV_TREE=2,geosBySp={};
SPECIES.forEach(sp=>{geosBySp[sp.id]=[];for(let v=0;v<NV_TREE;v++)geosBySp[sp.id].push(makeSpeciesGeo(sp.id,v));});
const _q=new THREE.Quaternion(),_m=new THREE.Matrix4(),_p=new THREE.Vector3(),_s=new THREE.Vector3(),_c=new THREE.Color();
let meshes=[],tmr=0,lastMs='';
const CAP=1200;

function clearMeshes(){meshes.forEach(m=>{scene.remove(m);m.dispose&&m.dispose();});meshes=[];}
function tbuild(){
 clearMeshes();
 const T=getT();if(!T)return;
 const {MID,N,PPT,F,gen,paintD,gMesh}=T;
 const ms=MID.join(',');if(ms!==lastMs){lastMs=ms;drawMats();}
 const st=document.getElementById('tstat');
 if(!TS.on||!gMesh){if(st)st.textContent=TS.on?'':'Pohon & aset mati.';return;}
 const mode=TS.klik?'klik':window.SPN.mode('tree');
 const tg=new Set(TS.mats.map(id=>MID.indexOf(id)).filter(i=>i>=0));
 const kM=mode==='kuas',mk=kM?window.SPN.mask('tree'):null;
 const GX=F.GX,GZ=F.GZ,Y=F.Y,W=GX.length,x0=GX[0],x1=GX[W-1],z0=GZ[0],z1=GZ[GZ.length-1];
 const top=Math.max(0,MID.indexOf(gen.top)),topT=tg.has(top),Wp=N*PPT;
 const wOf=(x,z)=>{const px=Math.min(Wp-1,Math.floor((x+N/2)*PPT)),pz=Math.min(Wp-1,Math.floor((z+N/2)*PPT)),o=(pz*Wp+px)*4,pid=paintD[o]-1,al=paintD[o+1]/255;
  return kM?mk[pz*Wp+px]/255:((pid>=0&&al>0)?((tg.has(pid)?al:0)+(topT?1-al:0)):(topT?1:0));};
 const surf=(x,z)=>{const sx=Math.min(x1-1e-4,Math.max(x0,x)),sz=Math.min(z1-1e-4,Math.max(z0,z));
  const i=bs(GX,sx),j=bs(GZ,sz),xa=GX[i],xb=GX[i+1],za=GZ[j],zb=GZ[j+1],u=(sx-xa)/(xb-xa),v=(sz-za)/(zb-za);
  const ya=Y[j*W+i],yb=Y[j*W+i+1],yc=Y[(j+1)*W+i],yd=Y[(j+1)*W+i+1];let y,gx,gz;
  if(u+v<=1){y=ya+u*(yb-ya)+v*(yc-ya);gx=(yb-ya)/(xb-xa);gz=(yc-ya)/(zb-za);}
  else{y=yd+(1-u)*(yc-yd)+(1-v)*(yb-yd);gx=(yd-yc)/(xb-xa);gz=(yd-yb)/(zb-za);}
  return [y,1/Math.sqrt(gx*gx+1+gz*gz)];};

 const buckets={};
 SPECIES.forEach(sp=>{buckets[sp.id]=[[],[]];});

 const addItem=(spId,vIdx,x,z,sc,yaw,br)=>{
  const [y,ny]=surf(x,z);
  if(ny<.55)return false;
  _q.setFromAxisAngle(new THREE.Vector3(0,1,0),yaw);
  buckets[spId][vIdx].push({x,y:y-TS.sink*sc,z,q:_q.clone(),sc,br});
  return true;
 };

 let count=0;
 for(const pl of TS.placed){
  if(!geosBySp[pl.t])continue;
  const r=rng(pl.r||1);
  if(addItem(pl.t,Math.floor(r()*NV_TREE),pl.x,pl.z,TS.s*(1-TS.sv+2*TS.sv*r()),r()*6.2832,.9+.2*r()))count++;
 }
 const activeTypes=TS.types.filter(t=>geosBySp[t]);
 if(mode!=='klik'&&activeTypes.length&&(tg.size||kM)){
  const dens=Math.min(TS.dens,CAP/(N*N));
  for(let cz=0;cz<N&&count<CAP;cz++)for(let cx=0;cx<N&&count<CAP;cx++){
   const r=rng(Math.imul(cz*N+cx+1,1597334677)^(TS.seed*31337)),c=Math.floor(dens)+(r()<dens%1?1:0);
   for(let q=0;q<c&&count<CAP;q++){
    const rx=r(),rz=r(),rk=r(),rs=r();
    const x=Math.min(x1-1e-4,Math.max(x0,cx-N/2+rx)),z=Math.min(z1-1e-4,Math.max(z0,cz-N/2+rz));
    if(rk>=wOf(x,z))continue;
    const spId=activeTypes[Math.floor(r()*activeTypes.length)];
    const vIdx=Math.floor(r()*NV_TREE);
    const sc=TS.s*(1-TS.sv+2*TS.sv*rs),yaw=r()*6.2832,br=.88+.24*r();
    if(addItem(spId,vIdx,x,z,sc,yaw,br))count++;
   }
  }
 }

 let triEst=0;
 SPECIES.forEach(sp=>{
  for(let v=0;v<NV_TREE;v++){
   const L=buckets[sp.id][v];if(!L.length)continue;
   const g=geosBySp[sp.id][v],im=new THREE.InstancedMesh(g,matFor(sp.id),L.length);
   triEst+=L.length*(g.index?g.index.count/3:g.attributes.position.count/3);
   L.forEach((o,i)=>{_p.set(o.x,o.y,o.z);_s.setScalar(o.sc);_m.compose(_p,o.q,_s);im.setMatrixAt(i,_m);
    _c.setRGB(o.br,o.br,o.br);im.setColorAt(i,_c);});
   im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;
   im.castShadow=true;im.receiveShadow=true;im.frustumCulled=false;im.userData.spId=sp.id;
   scene.add(im);meshes.push(im);
  }
 });
 if(st)st.textContent=count+' pohon & aset, ~'+Math.round(triEst).toLocaleString('id-ID')+' segitiga.';
}
const sched=()=>{clearTimeout(tmr);tmr=setTimeout(tbuild,160);};
window.__trees=sched;
window.__getTreeMeshes=()=>meshes;
window.__getTreePalette=()=>PAL;
window.__getTreeInfo=()=>({sway:SWAY,leafCv:LEAFTEX.image,species:SPECIES});
window.SPN.parts.tree={get:()=>JSON.parse(JSON.stringify(TS)),set:o=>{Object.assign(TS,JSON.parse(JSON.stringify(o)));if(!Array.isArray(TS.placed))TS.placed=[];save();
 cb.checked=TS.on;pkSel.value=TS.pick;[...typeList.querySelectorAll('input')].forEach((c,i)=>{c.checked=TS.types.includes(SPECIES[i].id);});syncs.forEach(f=>f());drawMats();syncModeUI();sched();},
 clearPlaced:()=>{TS.placed=[];save();}};
window.addEventListener('pointerup',()=>{if(document.body.dataset.tab==='tex')sched();},true);
['gclr','p_clear'].forEach(i=>{const e=document.getElementById(i);if(e)e.addEventListener('click',sched);});

let tap=null;
view.addEventListener('pointerdown',e=>{
 if(!TS.on||!TS.klik||e.button>0)return;
 if(document.body.dataset.tab!=='spn'||document.body.classList.contains('closed'))return;
 if(window.SPN&&window.SPN.isBrushing&&window.SPN.isBrushing())return;
 tap={id:e.pointerId,x:e.clientX,y:e.clientY};
});
view.addEventListener('pointerup',e=>{
 if(!tap||e.pointerId!==tap.id)return;
 const d=Math.hypot(e.clientX-tap.x,e.clientY-tap.y);tap=null;
 const T=getT();if(d>6||!T||!T.gMesh||!T.grp)return;
 const r=renderer.domElement.getBoundingClientRect();
 mouse.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);
 ray.setFromCamera(mouse,cam);
 const h=ray.intersectObject(T.grp,true);
 if(h.length){
  const p=h[0].point;
  TS.placed.push({t:TS.pick,x:+p.x.toFixed(3),z:+p.z.toFixed(3),r:(Math.random()*1e7)|0});
  save();tbuild();
 }
});

const ui=document.getElementById('tree-ui');
const syncs=[];
const onl=document.createElement('label');onl.className='chk';onl.innerHTML='<input type="checkbox"> Pohon &amp; aset aktif';
const cb=onl.firstChild;cb.checked=TS.on;cb.onchange=()=>{TS.on=cb.checked;save();sched();};ui.appendChild(onl);

const md=document.createElement('div');md.className='row';
md.innerHTML='<label style="width:auto">Mode</label><select><option value="auto">Auto (bahan)</option><option value="kuas">Kuas (digosok)</option><option value="klik">Klik taruh (1 per 1)</option></select>';
const ms=md.querySelector('select');
const syncModeUI=()=>{ms.value=TS.klik?'klik':window.SPN.mode('tree');mb.hidden=TS.klik||window.SPN.mode('tree')==='kuas';autoTypesBox.hidden=TS.klik;klikBox.hidden=!TS.klik;};
ms.onchange=()=>{if(ms.value==='klik'){TS.klik=true;save();syncModeUI();sched();}else{TS.klik=false;save();window.SPN.setMode('tree',ms.value);syncModeUI();}};
window.SPN.on('tree',()=>{if(!TS.klik)syncModeUI();});
ui.appendChild(md);

const klikBox=document.createElement('div');
const pkRow=document.createElement('div');pkRow.className='row';
pkRow.innerHTML='<label style="width:auto">Tanam</label><select></select>';
const pkSel=pkRow.querySelector('select');
SPECIES.forEach(sp=>pkSel.add(new Option(sp.name,sp.id)));
pkSel.value=TS.pick;pkSel.onchange=()=>{TS.pick=pkSel.value;save();};
klikBox.appendChild(pkRow);
const pkBtns=document.createElement('div');pkBtns.className='row';
pkBtns.innerHTML='<button style="flex:1">Hapus terakhir</button><button style="flex:1">Hapus semua manual</button>';
pkBtns.children[0].onclick=()=>{if(TS.placed.length){TS.placed.pop();save();tbuild();}};
pkBtns.children[1].onclick=()=>{TS.placed=[];save();tbuild();};
klikBox.appendChild(pkBtns);
const pkHint=document.createElement('p');pkHint.className='hint';pkHint.textContent='Ketuk di terrain untuk menanam objek terpilih. Geser layar tetap memutar kamera.';
klikBox.appendChild(pkHint);
ui.appendChild(klikBox);

const autoTypesBox=document.createElement('div');autoTypesBox.innerHTML='<b>Jenis yang disebar</b>';
const typeList=document.createElement('div');typeList.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:2px 6px;margin:4px 0';
SPECIES.forEach(sp=>{
 const l=document.createElement('label');l.className='chk';l.style.margin='2px 0';
 l.innerHTML='<input type="checkbox"> <span></span>';
 const c=l.firstChild;l.lastChild.textContent=sp.name;c.checked=TS.types.includes(sp.id);
 c.onchange=()=>{TS.types=TS.types.filter(x=>x!==sp.id);if(c.checked)TS.types.push(sp.id);save();sched();};
 typeList.appendChild(l);
});
autoTypesBox.appendChild(typeList);ui.appendChild(autoTypesBox);

const mb=document.createElement('div');mb.innerHTML='<b>Tumbuh di bahan</b>';const matbox=document.createElement('div');mb.appendChild(matbox);ui.appendChild(mb);
function drawMats(){const T=getT();if(!T)return;matbox.innerHTML='';T.MID.forEach(id=>{const l=document.createElement('label');l.className='chk';l.innerHTML='<input type="checkbox"> <span></span>';const c=l.firstChild;l.lastChild.textContent=id;c.checked=TS.mats.includes(id);
 c.onchange=()=>{TS.mats=TS.mats.filter(x=>x!==id);if(c.checked)TS.mats.push(id);save();sched();};matbox.appendChild(l);});}

function slider(lbl,key,min,max,step,fmt){
 const d=document.createElement('div');d.innerHTML='<div class="row"><label style="width:auto"></label></div><div class="row"><input type="range"></div>';
 const l=d.querySelector('label'),r=d.querySelector('input');r.min=min;r.max=max;r.step=step;r.value=TS[key];
 const t=()=>{l.textContent=lbl+': '+fmt(TS[key]);};t();syncs.push(()=>{r.value=TS[key];t();});
 r.oninput=()=>{TS[key]=+r.value;t();save();sched();};ui.appendChild(d);
}
slider('Kerapatan (per petak)','dens',.02,.6,.02,v=>v.toFixed(2));
slider('Ukuran','s',.4,3,.05,v=>v.toFixed(2));
slider('Variasi ukuran','sv',0,.6,.05,v=>Math.round(v*100)+'%');
slider('Terbenam di tanah','sink',0,.3,.02,v=>v.toFixed(2)+' m');

const rb=document.createElement('div');rb.className='row';rb.innerHTML='<button>Acak ulang sebaran pohon</button>';
rb.firstChild.onclick=()=>{TS.seed++;save();sched();};ui.appendChild(rb);
const hn=document.createElement('p');hn.className='hint';hn.id='tstat';ui.appendChild(hn);
syncModeUI();drawMats();sched();
})();

// ===== IMPORT 3D ASSET: import .GLB / .GLTF / .OBJ / .FBX dengan Normal Hadap Atas (Zelda/Portia) & sebar di terrain =====
(()=>{
const KEY='chubby_mini_custom';
const CS={on:true,mode:'auto',dens:.25,s:1.0,sv:.3,sink:.04,rotY:true,slope:0,mats:['rumput'],seed:1,pick:'',placed:[]};
try{
 const o=JSON.parse(localStorage.getItem(KEY)||'{}');
 if(o&&typeof o==='object'){
  ['on','mode','dens','s','sv','sink','rotY','slope','seed'].forEach(k=>{if(o[k]!==undefined)CS[k]=o[k];});
  if(Array.isArray(o.mats))CS.mats=o.mats;
 }
}catch(e){}
const save=()=>{
 try{
  localStorage.setItem(KEY,JSON.stringify({on:CS.on,mode:CS.mode,dens:CS.dens,s:CS.s,sv:CS.sv,sink:CS.sink,rotY:CS.rotY,slope:CS.slope,mats:CS.mats,seed:CS.seed}));
 }catch(e){}
};

const rng=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const bs=(A,v)=>{let lo=0,hi=A.length-2;while(lo<hi){const m=(lo+hi+1)>>1;if(A[m]<=v)lo=m;else hi=m-1;}return lo;};

const ASSETS=[]; // [{id,name,on,normalMode,tris,parts:[{geo,origNor,sphereCtr,baseMat,matCache:{},texCanvas}]}]
let activeMeshes=[]; // [{im,name,normalMode,texCanvas}]
let nextAssetId=1,tmr=0,lastMs='';
const CAP=4000;

function imgToCanvas(img){
 if(!img)return null;
 try{
  const w=img.width||img.videoWidth||128,h=img.height||img.videoHeight||128;
  const maxS=512,sc=Math.min(1,maxS/Math.max(w,h));
  const cw=Math.max(2,Math.round(w*sc)),ch=Math.max(2,Math.round(h*sc));
  const cv=document.createElement('canvas');cv.width=cw;cv.height=ch;
  cv.getContext('2d').drawImage(img,0,0,cw,ch);
  return cv;
 }catch(e){return null;}
}

function getStyledMat(part,nMode){
 if(part.matCache[nMode])return part.matCache[nMode];
 const m=part.baseMat.clone();
 m.side=THREE.DoubleSide;
 if(nMode!=='orig'){
  m.customProgramCacheKey=()=>'zelda_norm_'+nMode;
  m.onBeforeCompile=shader=>{
   if(nMode==='terrain'){
    shader.vertexShader='attribute vec3 iTerrN;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace(
     '#include <defaultnormal_vertex>',
     '#include <defaultnormal_vertex>\ntransformedNormal = normalize( normalMatrix * iTerrN );'
    );
   }else if(nMode==='up'){
    shader.vertexShader=shader.vertexShader.replace(
     '#include <defaultnormal_vertex>',
     '#include <defaultnormal_vertex>\ntransformedNormal = normalize( normalMatrix * vec3( 0.0, 1.0, 0.0 ) );'
    );
   }
   shader.fragmentShader=shader.fragmentShader.replace(
    'normal = normal * faceDirection;',
    '/* keep stylized upward/spherical normal on backfaces */'
   );
  };
 }
 part.matCache[nMode]=m;
 return m;
}

function applyNormalModeToPart(part,nMode){
 const g=part.geo,pos=g.attributes.position,nAttr=g.attributes.normal;
 if(!nAttr||!pos)return;
 const dst=nAttr.array,orig=part.origNor;
 if(nMode==='orig'){
  dst.set(orig);
 }else if(nMode==='up'||nMode==='terrain'){
  for(let i=0;i<pos.count;i++){const o=i*3;dst[o]=0;dst[o+1]=1;dst[o+2]=0;}
 }else if(nMode==='sphere'){
  const cx=part.sphereCtr.x,cy=part.sphereCtr.y,cz=part.sphereCtr.z;
  for(let i=0;i<pos.count;i++){
   const dx=pos.getX(i)-cx,dy=pos.getY(i)-cy,dz=pos.getZ(i)-cz;
   const len=Math.hypot(dx,dy,dz)||1;
   const o=i*3;dst[o]=dx/len;dst[o+1]=dy/len;dst[o+2]=dz/len;
  }
 }
 nAttr.needsUpdate=true;
}

function makeAssetFromObject(fileName,root){
 root.updateMatrixWorld(true);
 const box=new THREE.Box3().setFromObject(root);
 if(box.isEmpty())throw new Error('Model tidak memiliki geometri mesh.');
 const sz=box.getSize(new THREE.Vector3()),ctr=box.getCenter(new THREE.Vector3());
 const maxDim=Math.max(sz.x,sz.y,sz.z,1e-4);
 const normScale=1.0/maxDim;
 const shift=new THREE.Matrix4().makeTranslation(-ctr.x*normScale,-box.min.y*normScale,-ctr.z*normScale);
 const scMat=new THREE.Matrix4().makeScale(normScale,normScale,normScale);
 const normM=new THREE.Matrix4().multiplyMatrices(shift,scMat);
 const assetH=sz.y*normScale;
 const sphereCtr=new THREE.Vector3(0,Math.max(0.05,assetH*0.52),0);

 const parts=[];let totalTris=0;
 root.traverse(ch=>{
  if(!ch.isMesh||!ch.geometry||!ch.geometry.attributes.position)return;
  const g=ch.geometry.clone();
  const M=new THREE.Matrix4().multiplyMatrices(normM,ch.matrixWorld);
  g.applyMatrix4(M);
  if(!g.attributes.normal)g.computeVertexNormals();
  const origNor=new Float32Array(g.attributes.normal.array);
  const srcMat=Array.isArray(ch.material)?ch.material[0]:ch.material;
  const hasMap=!!(srcMat&&srcMat.map);
  const hasVCol=!!g.attributes.color;
  const baseMat=new THREE.MeshStandardMaterial({
   color:(srcMat&&srcMat.color)?srcMat.color.clone():new THREE.Color(0xffffff),
   map:hasMap?srcMat.map:null,
   vertexColors:hasVCol,
   roughness:(srcMat&&typeof srcMat.roughness==='number')?Math.max(0.45,srcMat.roughness):0.85,
   metalness:(srcMat&&typeof srcMat.metalness==='number')?Math.min(0.35,srcMat.metalness):0.0,
   alphaTest:(srcMat&&srcMat.alphaTest>0)?srcMat.alphaTest:((srcMat&&srcMat.transparent&&hasMap)?0.35:0),
   side:THREE.DoubleSide
  });
  const ic=g.index?g.index.count:g.attributes.position.count;
  totalTris+=Math.round(ic/3);
  const part={geo:g,origNor,sphereCtr,baseMat,matCache:{},texCanvas:hasMap?imgToCanvas(srcMat.map.image):null};
  parts.push(part);
 });
 if(!parts.length)throw new Error('Tidak ditemukan mesh valid di dalam file.');
 const cleanName=fileName.replace(/\.(glb|gltf|obj|fbx)$/i,'');
 // Default ke normal hadap atas (terrain) untuk model baru agar langsung menyatu bergaya Zelda/Portia
 const defaultMode='terrain';
 parts.forEach(p=>applyNormalModeToPart(p,defaultMode));
 return {id:'ca_'+(nextAssetId++),name:cleanName,on:true,normalMode:defaultMode,tris:totalTris,parts};
}

function clearMeshes(){
 activeMeshes.forEach(item=>{
  if(item.im){scene.remove(item.im);if(item.im.geometry)item.im.geometry.dispose();}
 });
 activeMeshes=[];
}

function cbuild(){
 clearMeshes();
 const T=getT();if(!T)return;
 const {MID,N,PPT,F,gen,paintD,gMesh}=T;
 const ms=MID.join(',');if(ms!==lastMs){lastMs=ms;drawMats();}
 const st=document.getElementById('cstat');
 const activeAssets=ASSETS.filter(a=>a.on);
 if(!CS.on||!gMesh||!activeAssets.length){
  if(st)st.textContent=!CS.on?'Import 3D mati.':(!ASSETS.length?'Belum ada model 3D yang di-import.':'Centang minimal 1 model import.');
  return;
 }

 const GX=F.GX,GZ=F.GZ,Y=F.Y,W=GX.length,x0=GX[0],x1=GX[W-1],z0=GZ[0],z1=GZ[GZ.length-1];
 const surf=(x,z)=>{
  const sx=Math.min(x1-1e-4,Math.max(x0,x)),sz=Math.min(z1-1e-4,Math.max(z0,z));
  const i=bs(GX,sx),j=bs(GZ,sz),xa=GX[i],xb=GX[i+1],za=GZ[j],zb=GZ[j+1],u=(sx-xa)/(xb-xa),v=(sz-za)/(zb-za);
  const ya=Y[j*W+i],yb=Y[j*W+i+1],yc=Y[(j+1)*W+i],yd=Y[(j+1)*W+i+1];
  let y,gx,gz;
  if(u+v<=1){y=ya+u*(yb-ya)+v*(yc-ya);gx=(yb-ya)/(xb-xa);gz=(yc-ya)/(zb-za);}
  else{y=yd+(1-u)*(yc-yd)+(1-v)*(yb-yd);gx=(yd-yc)/(xb-xa);gz=(yd-yb)/(zb-za);}
  const ny=1/Math.sqrt(gx*gx+1+gz*gz);
  return {y,nx:-gx*ny,ny,nz:-gz*ny};
 };

 const perAsset=new Map();activeAssets.forEach(a=>perAsset.set(a.id,[]));
 const d=new THREE.Object3D(),UP=new THREE.Vector3(0,1,0),tn=new THREE.Vector3(),qSl=new THREE.Quaternion(),qY=new THREE.Quaternion();
 const addInst=(asset,x,z,y,nx,ny,nz,sc,yaw)=>{
  d.position.set(x,y-CS.sink*sc,z);
  tn.set(nx,ny,nz).normalize();
  if(CS.slope>0){
   qSl.setFromUnitVectors(UP,tn);
   d.quaternion.identity().slerp(qSl,CS.slope);
  }else{
   d.quaternion.identity();
  }
  qY.setFromAxisAngle(UP,yaw);
  d.quaternion.multiply(qY);
  d.scale.setScalar(sc);
  d.updateMatrix();
  perAsset.get(asset.id).push({mat:d.matrix.clone(),tnx:tn.x,tny:tn.y,tnz:tn.z});
 };

 if(CS.mode==='klik'){
  CS.placed.forEach((p,idx)=>{
   const asset=ASSETS.find(a=>a.id===p.id)||activeAssets[0];
   if(!asset||!perAsset.has(asset.id))return;
   const sf=surf(p.x,p.z);
   addInst(asset,p.x,p.z,sf.y,sf.nx,sf.ny,sf.nz,CS.s*(p.sv||1),CS.rotY?(p.yaw||0):0);
  });
 }else{
  const tg=new Set(CS.mats.map(id=>MID.indexOf(id)).filter(i=>i>=0));
  const kM=CS.mode==='kuas',mk=kM?window.SPN.mask('custom'):null;
  if(!tg.size&&!kM){if(st)st.textContent='Centang minimal satu bahan.';return;}
  const top=Math.max(0,MID.indexOf(gen.top)),topT=tg.has(top),Wp=N*PPT;
  const wOf=(x,z)=>{
   const px=Math.min(Wp-1,Math.floor((x+N/2)*PPT)),pz=Math.min(Wp-1,Math.floor((z+N/2)*PPT)),o=(pz*Wp+px)*4,pid=paintD[o]-1,al=paintD[o+1]/255;
   return kM?mk[pz*Wp+px]/255:((pid>=0&&al>0)?((tg.has(pid)?al:0)+(topT?1-al:0)):(topT?1:0));
  };
  let total=0;
  for(let cz=0;cz<N;cz++)for(let cx=0;cx<N;cx++){
   const r=rng(Math.imul(cz*N+cx+1,2654435761)^(CS.seed*4999));
   const cnt=Math.floor(CS.dens)+(r()<CS.dens%1?1:0);
   for(let q=0;q<cnt;q++){
    if(total>=CAP)break;
    const rx=r(),rz=r(),rk=r(),rs=r(),ra=r(),rt=r();
    const x=Math.min(x1-1e-4,Math.max(x0,cx-N/2+rx)),z=Math.min(z1-1e-4,Math.max(z0,cz-N/2+rz));
    if(rk>=wOf(x,z))continue;
    const sf=surf(x,z);
    if(sf.ny<.65)continue;
    const asset=activeAssets[Math.min(activeAssets.length-1,Math.floor(rt*activeAssets.length))];
    const sc=CS.s*(1-CS.sv+2*CS.sv*rs);
    addInst(asset,x,z,sf.y,sf.nx,sf.ny,sf.nz,sc,CS.rotY?ra*Math.PI*2:0);
    total++;
   }
  }
 }

 let totInst=0,totTri=0;
 for(const asset of activeAssets){
  const list=perAsset.get(asset.id);
  if(!list||!list.length)continue;
  totInst+=list.length;
  totTri+=list.length*asset.tris;
  const tArr=new Float32Array(list.length*3);
  for(let i=0;i<list.length;i++){const o=i*3;tArr[o]=list[i].tnx;tArr[o+1]=list[i].tny;tArr[o+2]=list[i].tnz;}
  asset.parts.forEach((part,pIdx)=>{
   applyNormalModeToPart(part,asset.normalMode);
   const instGeo=part.geo.clone();
   instGeo.setAttribute('iTerrN',new THREE.InstancedBufferAttribute(tArr,3));
   const mat=getStyledMat(part,asset.normalMode);
   const im=new THREE.InstancedMesh(instGeo,mat,list.length);
   im.castShadow=true;im.receiveShadow=true;im.frustumCulled=false;
   for(let i=0;i<list.length;i++)im.setMatrixAt(i,list[i].mat);
   im.instanceMatrix.needsUpdate=true;
   scene.add(im);
   activeMeshes.push({
    im,
    name:asset.parts.length>1?(asset.name+'_'+(pIdx+1)):asset.name,
    normalMode:asset.normalMode,
    texCanvas:part.texCanvas
   });
  });
 }
 if(st)st.textContent=totInst+' objek import, ~'+totTri.toLocaleString('id-ID')+' segitiga.';
}

const sched=()=>{clearTimeout(tmr);tmr=setTimeout(cbuild,120);};
window.__customAssets=sched;
window.__getCustomAssetExport=()=>activeMeshes;
window.addEventListener('pointerup',()=>{if(document.body.dataset.tab==='tex'&&CS.mode==='auto')sched();},true);
window.SPN.on('custom',()=>{CS.mode=window.SPN.mode('custom');save();syncModeUI();sched();});

// Klik-taruh di terrain saat mode klik aktif di sub-tab Import 3D
let cDown=null;
view.addEventListener('pointerdown',e=>{
 if(e.button!==0||CS.mode!=='klik'||document.body.dataset.tab!=='spn'||document.body.classList.contains('closed')||(window.SPN.isBrushing&&window.SPN.isBrushing()))return;
 const pPane=document.getElementById('spn-pane-custom');if(!pPane||pPane.hidden)return;
 cDown={x:e.clientX,y:e.clientY,t:performance.now()};
},true);
view.addEventListener('pointerup',e=>{
 if(!cDown||e.button!==0||CS.mode!=='klik'||document.body.dataset.tab!=='spn'||document.body.classList.contains('closed'))return;
 const pPane=document.getElementById('spn-pane-custom');if(!pPane||pPane.hidden){cDown=null;return;}
 const dx=e.clientX-cDown.x,dy=e.clientY-cDown.y,dt=performance.now()-cDown.t;cDown=null;
 if(dx*dx+dy*dy>36||dt>450)return;
 const T=getT();if(!T||!T.grp||!ASSETS.length)return;
 const r=renderer.domElement.getBoundingClientRect();
 mouse.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);
 ray.setFromCamera(mouse,cam);
 const h=ray.intersectObject(T.grp,true);if(!h.length)return;
 const pt=h[0].point;
 const id=CS.pick||ASSETS[0].id;
 const k=Math.imul(Math.round(pt.x*100),73856093)^Math.imul(Math.round(pt.z*100),19349663)^(CS.placed.length*83492791);
 const rr=rng(k);
 CS.placed.push({id,x:pt.x,z:pt.z,sv:1-CS.sv+2*CS.sv*rr(),yaw:rr()*Math.PI*2});
 sched();
},true);

const ui=document.getElementById('custom-ui');
if(!ui)return;
const h0=document.createElement('p');h0.className='hint';
h0.textContent='Import model 3D (.glb, .gltf, .obj, .fbx) dan aktifkan normal hadap atas gaya Zelda / My Time at Portia.';
ui.appendChild(h0);

const fileIn=document.createElement('input');fileIn.type='file';fileIn.accept='.glb,.gltf,.obj,.fbx';fileIn.multiple=true;fileIn.hidden=true;
ui.appendChild(fileIn);
const upRow=document.createElement('div');upRow.className='row';
const upBtn=document.createElement('button');upBtn.textContent='+ Import Model 3D (.glb/.obj/.fbx)';upBtn.style.cssText='width:100%;font-weight:600';
upBtn.onclick=()=>fileIn.click();
upRow.appendChild(upBtn);ui.appendChild(upRow);
const impMsg=document.createElement('p');impMsg.className='hint';ui.appendChild(impMsg);

const libBox=document.createElement('div');ui.appendChild(libBox);

function parseModelFile(file){
 return new Promise((res,rej)=>{
  const ext=(file.name.split('.').pop()||'').toLowerCase();
  const reader=new FileReader();
  reader.onerror=()=>rej(new Error('Gagal membaca file '+file.name));
  if(ext==='obj'){
   reader.onload=()=>{
    try{
     if(!THREE.OBJLoader)throw new Error('OBJLoader belum termuat.');
     res(new THREE.OBJLoader().parse(reader.result));
    }catch(err){rej(err);}
   };
   reader.readAsText(file);
  }else if(ext==='glb'||ext==='gltf'){
   reader.onload=()=>{
    try{
     if(!THREE.GLTFLoader)throw new Error('GLTFLoader belum termuat.');
     new THREE.GLTFLoader().parse(reader.result,'',gltf=>res(gltf.scene||gltf.scenes[0]),err=>rej(err));
    }catch(err){rej(err);}
   };
   reader.readAsArrayBuffer(file);
  }else if(ext==='fbx'){
   reader.onload=()=>{
    try{
     if(!THREE.FBXLoader)throw new Error('FBXLoader belum termuat.');
     res(new THREE.FBXLoader().parse(reader.result,''));
    }catch(err){rej(err);}
   };
   reader.readAsArrayBuffer(file);
  }else{
   rej(new Error('Format tidak didukung: .'+ext));
  }
 });
}

fileIn.onchange=async()=>{
 const files=Array.from(fileIn.files||[]);fileIn.value='';
 if(!files.length)return;
 impMsg.textContent='Memuat '+files.length+' model...';
 let ok=0;
 for(const f of files){
  try{
   const obj=await parseModelFile(f);
   const asset=makeAssetFromObject(f.name,obj);
   ASSETS.push(asset);
   if(!CS.pick)CS.pick=asset.id;
   ok++;
  }catch(err){
   console.error(err);
   impMsg.textContent='Gagal import '+f.name+': '+(err.message||err);
  }
 }
 if(ok){
  impMsg.textContent='Berhasil import '+ok+' model 3D (normal Zelda/Portia aktif).';
  renderLib();sched();
 }
};

const onl=document.createElement('label');onl.className='chk';onl.innerHTML='<input type="checkbox"> Model import aktif';
const cb=onl.firstChild;cb.checked=CS.on;cb.onchange=()=>{CS.on=cb.checked;save();sched();};ui.appendChild(onl);

const md=document.createElement('div');md.className='row';
md.innerHTML='<label style="width:auto">Mode</label><select><option value="auto">Auto (bahan)</option><option value="kuas">Kuas (digosok)</option><option value="klik">Klik taruh (manual)</option></select>';
const ms=md.querySelector('select');ms.value=CS.mode;
const klikBox=document.createElement('div');
const autoBox=document.createElement('div');
function syncModeUI(){
 ms.value=CS.mode;
 autoBox.hidden=(CS.mode!=='auto');
 klikBox.hidden=(CS.mode!=='klik');
}
ms.onchange=()=>{
 CS.mode=ms.value;save();syncModeUI();
 if(CS.mode==='auto'||CS.mode==='kuas')window.SPN.setMode('custom',CS.mode);
 else sched();
};
ui.appendChild(md);

const pkRow=document.createElement('div');pkRow.className='row';
pkRow.innerHTML='<label style="width:auto">Tanam</label><select></select>';
const pkSel=pkRow.querySelector('select');
pkSel.onchange=()=>{CS.pick=pkSel.value;};
klikBox.appendChild(pkRow);
const pkBtns=document.createElement('div');pkBtns.className='row';
pkBtns.innerHTML='<button style="flex:1">Hapus terakhir</button><button style="flex:1">Hapus semua manual</button>';
pkBtns.children[0].onclick=()=>{if(CS.placed.length){CS.placed.pop();cbuild();}};
pkBtns.children[1].onclick=()=>{CS.placed=[];cbuild();};
klikBox.appendChild(pkBtns);
const pkHint=document.createElement('p');pkHint.className='hint';pkHint.textContent='Ketuk di terrain untuk menanam model import terpilih.';
klikBox.appendChild(pkHint);
ui.appendChild(klikBox);

const mb=document.createElement('div');mb.innerHTML='<b>Tumbuh di bahan</b>';const matbox=document.createElement('div');mb.appendChild(matbox);autoBox.appendChild(mb);
ui.appendChild(autoBox);

function renderLib(){
 libBox.innerHTML='';
 pkSel.innerHTML='';
 ASSETS.forEach(a=>pkSel.add(new Option(a.name,a.id)));
 if(CS.pick&&ASSETS.some(a=>a.id===CS.pick))pkSel.value=CS.pick;
 else if(ASSETS.length){CS.pick=ASSETS[0].id;pkSel.value=CS.pick;}
 if(!ASSETS.length)return;
 ASSETS.forEach((a,idx)=>{
  const card=document.createElement('div');
  card.style.cssText='border:1px solid var(--line);border-radius:8px;padding:6px 8px;margin:6px 0;background:color-mix(in srgb,var(--bg) 55%,transparent)';
  const rTop=document.createElement('div');rTop.className='row';rTop.style.margin='0 0 4px';
  const chk=document.createElement('label');chk.className='chk';chk.style.cssText='flex:1;margin:0;min-width:0';
  chk.innerHTML='<input type="checkbox"> <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>';
  chk.firstChild.checked=a.on;chk.lastChild.textContent=a.name+' ('+a.tris+' tri)';
  chk.firstChild.onchange=()=>{a.on=chk.firstChild.checked;sched();};
  const del=document.createElement('button');del.textContent='Hapus';del.style.cssText='min-height:24px;padding:2px 8px;font-size:11px';
  del.onclick=()=>{
   a.parts.forEach(p=>{p.geo.dispose();p.baseMat.dispose();Object.values(p.matCache).forEach(m=>m.dispose());});
   ASSETS.splice(idx,1);
   CS.placed=CS.placed.filter(pl=>pl.id!==a.id);
   renderLib();sched();
  };
  rTop.appendChild(chk);rTop.appendChild(del);card.appendChild(rTop);
  const rN=document.createElement('div');rN.className='row';rN.style.margin='0';
  rN.innerHTML='<label style="width:auto;font-size:11px">Normal</label><select style="font-size:11px"><option value="terrain">Hadap atas ikut terrain (Zelda)</option><option value="up">Hadap atas lurus (0,1,0)</option><option value="sphere">Bulat keluar (Pohon/Semak)</option><option value="orig">Asli model</option></select>';
  const ns=rN.querySelector('select');ns.value=a.normalMode;
  ns.onchange=()=>{a.normalMode=ns.value;cbuild();};
  card.appendChild(rN);
  libBox.appendChild(card);
 });
}

function drawMats(){const T=getT();if(!T)return;matbox.innerHTML='';T.MID.forEach(id=>{const l=document.createElement('label');l.className='chk';l.innerHTML='<input type="checkbox"> <span></span>';const c=l.firstChild;l.lastChild.textContent=id;c.checked=CS.mats.includes(id);
 c.onchange=()=>{CS.mats=CS.mats.filter(x=>x!==id);if(c.checked)CS.mats.push(id);save();sched();};matbox.appendChild(l);});}
function slider(lbl,key,min,max,step,fmt){
 const d=document.createElement('div');d.innerHTML='<div class="row"><label style="width:auto"></label></div><div class="row"><input type="range"></div>';
 const l=d.querySelector('label'),r=d.querySelector('input');r.min=min;r.max=max;r.step=step;r.value=CS[key];
 const t=()=>{l.textContent=lbl+': '+fmt(CS[key]);};t();
 r.oninput=()=>{CS[key]=+r.value;t();save();sched();};ui.appendChild(d);
}
slider('Kerapatan (per petak)','dens',.02,2,.02,v=>v.toFixed(2));
slider('Ukuran','s',.2,4,.05,v=>v.toFixed(2)+'x');
slider('Variasi ukuran','sv',0,.6,.05,v=>Math.round(v*100)+'%');
slider('Terbenam di tanah','sink',0,.3,.02,v=>v.toFixed(2)+' m');
slider('Ikut lereng terrain','slope',0,1,.05,v=>Math.round(v*100)+'%');

const rl=document.createElement('label');rl.className='chk';rl.innerHTML='<input type="checkbox"> Putar acak (Y)';
rl.firstChild.checked=CS.rotY;rl.firstChild.onchange=()=>{CS.rotY=rl.firstChild.checked;save();sched();};ui.appendChild(rl);
const rb=document.createElement('div');rb.className='row';rb.innerHTML='<button>Acak ulang sebaran</button>';
rb.firstChild.onclick=()=>{CS.seed++;save();sched();};ui.appendChild(rb);
const hn=document.createElement('p');hn.className='hint';hn.id='cstat';ui.appendChild(hn);
syncModeUI();renderLib();drawMats();sched();
})();

['gclr','p_clear'].forEach(i=>{const e=document.getElementById(i);if(e)e.addEventListener('click',()=>{window.__grass&&window.__grass();window.__trees&&window.__trees();window.__customAssets&&window.__customAssets();});});
})();
