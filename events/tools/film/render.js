// node film.js test|run part parts landscape|portrait
const S='/tmp/claude-0/s/991573286937/scratchpad/',fs=require('fs');const [mode,i,n,o]=process.argv.slice(2);
const J=require(S+'film/path.js');
require(S+'shoth.js')(async p=>{await p.evaluate(()=>{location.hash='planner'});await p.waitForFunction('window.__app',null,{timeout:20000});
 p.setDefaultTimeout(600000);
 await p.evaluate(async()=>{const T=await import('/vendor/three.module.min.js');window.T=T;window.cur='';
  window.setup=async s=>{const k=JSON.stringify(s);if(k===cur)return;cur=k;const D=__app.D,z=Object.fromEntries(Object.keys(D.ITEMS).map(k=>[k,0]));__app.commit({guests:140,moved:{},tables:null,table:'round',size:10,...s,items:{...z,...s.items}});await new Promise(r=>setTimeout(r,1700))};
  window.snap=(c,w,h,fov)=>{const d=__app.scene.debug,{camera,controls,scene}=d;controls.enabled=false;const f0=camera.fov;camera.fov=fov;camera.position.set(...c.p);controls.target.set(...c.t);camera.lookAt(...c.t);const a=__app.scene.snapshot(w,h,false);
   const f=scene.fog;scene.overrideMaterial=new T.MeshBasicMaterial({color:'#000',toneMapped:false,side:2});scene.fog=new T.Fog('#fff',.5,c.far||40);const hid=[];scene.traverse(x=>{if((x.isPoints||x.isLight)&&x.visible&&x.isPoints){x.visible=false;hid.push(x)}});const b=__app.scene.snapshot(w,h,false);hid.forEach(x=>x.visible=true);scene.overrideMaterial=null;scene.fog=f;camera.fov=f0;return [a,b]}});
 const all=J[mode](o),my=all.map((s,k)=>({...s,k})).filter(s=>s.k%n==i).sort((a,b)=>JSON.stringify(a.s)<JSON.stringify(b.s)?-1:1);
 for(const s of my){await p.evaluate(s=>setup(s),s.s);const r=await p.evaluate(([c,w,h,f])=>snap(c,w,h,f),[s,...(mode=='still'?[1800,Math.round(1800*s.h/s.w)]:o=='portrait'?[960,1600]:[1920,1080]),s.fov||42]);
  r.forEach((u,j)=>fs.writeFileSync(`${S}film/${mode=='run'?o:mode=='still'?'still':'t'}/${(s.n||String(s.k).padStart(3,'0'))}${'ab'[j]}.jpg`,Buffer.from(u.split(',')[1],'base64')))}
},{viewport:{width:480,height:270}});
