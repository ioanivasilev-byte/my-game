const B={venue:'beach',palette:'ivory',altar:'pavilion',chair:'chiavari',linen:'white',center:'tall'};
const cer={...B,mode:'ceremony',light:'golden',items:{}},ni={...B,mode:'reception',light:'night',items:{dance:1,cake:1,tower:1,piano:1}};
exports.B=B;exports.cer=cer;exports.ni=ni;
exports.test=()=>[
 {s:cer,p:[0,9,32],t:[0,2,-14]},{s:cer,p:[0,1.6,10],t:[0,1.9,-14.5]},{s:cer,p:[0,1.7,-7],t:[0,2,-16]},
 {s:ni,p:[-15,8,17],t:[0,1,-4]},{s:ni,p:[-6,3,9],t:[1,1,-6]},{s:ni,p:[3.2,1.7,4.6],t:[6.6,1,-4]},{s:ni,p:[0,1.7,5],t:[0,1.5,-10]},
 {s:{...ni,venue:'hall'},p:[0,2.2,14],t:[0,2.4,-8]}];
const cr=(a,b,c,d,t)=>a.map((_,i)=>.5*(2*b[i]+(c[i]-a[i])*t+(2*a[i]-5*b[i]+4*c[i]-d[i])*t*t+(3*b[i]-a[i]-3*c[i]+d[i])*t**3));
const run=(s,K,n,fov)=>Array.from({length:n},(_,i)=>{const u=i/(n-1)*(K.length-1),k=Math.min(K.length-2,Math.floor(u)),q=j=>K[Math.max(0,Math.min(K.length-1,j))].flat(),v=cr(q(k-1),q(k),q(k+1),q(k+2),u-k);return{s,p:v.slice(0,3),t:v.slice(3,6),thr:Math.round(v[6]),fov}});
const A=[[[0,8,31],[0,2.4,-14],235],[[0,3.4,20],[0,2.2,-14.5],215],[[0,1.75,11.5],[0,2,-14.5],170],[[0,1.65,3.5],[0,2,-14.5],160],[[0,1.7,-4.5],[0,2.1,-16],160],[[0,1.85,-12.6],[0,2.2,-30],200]];
const N=[[[-16,9,18],[0,1,-4],160],[[-9.5,5.2,14],[0,1.2,-5],165],[[-2.5,2.7,10],[0,1.6,-8],170],[[0,1.75,6.4],[0,1.8,-10],185],[[1.2,1.6,4.6],[3.2,1.5,-6],180],[[3,1.6,4.1],[6.4,1.05,-4],170]];
exports.run=o=>[...run(cer,A,50,o=='portrait'?60:42),...run(ni,N,58,o=='portrait'?60:42)];
const TP={seaset:['beach','golden','blush','pavilion','round',10,'cross','ivory','low'],vine:['vineyard','golden','wine','boho','long',12,'cross','ivory','candle'],hall:['hall','day','ivory','moon','round',10,'chiavari','white','tall'],pine:['mountain','day','ivory','boho','long',10,'cross','white','low'],azure:['beach','day','sea','pavilion','round',8,'white','white','low'],lav:['vineyard','day','lilac','moon','round',10,'chiavari','ivory','low'],stars:['mountain','night','sunset','moon','round',10,'cross','sage','candle'],ball:['hall','night','wine','pavilion','round',12,'chiavari','rose','tall']};
const mk=(a,mode,items)=>{const [venue,light,palette,altar,table,size,chair,linen,center]=a;return{venue,light,palette,altar,table,size,chair,linen,center,mode,items}};
const I0={dance:1,cake:1,tower:1,dj:1,speaker:2};
exports.still=()=>[...Object.entries(TP).map(([k,a])=>({n:'t-'+k,s:mk(a,'reception',I0),p:[-5.2,2.7,8.6],t:[1.2,1.3,-6],w:1280,h:800,fov:46,thr:170})),
 ...['beach','vineyard','mountain','hall'].map(v=>({n:'v-'+v,s:{...B,venue:v,mode:'ceremony',light:v=='mountain'||v=='hall'?'day':'golden',items:{}},p:[0,2.6,9],t:[0,2.2,-14],w:960,h:600,fov:46,thr:180})),
 {n:'h-cer',s:mk(['vineyard','golden','wine','pavilion','long',12,'chiavari','ivory','tall'],'ceremony',{}),p:[-4.5,3.6,13.5],t:[.3,1.6,-8],w:1800,h:1013,fov:46,thr:185},
 {n:'h-rec',s:mk(['vineyard','night','wine','pavilion','long',12,'chiavari','ivory','tall'],'reception',{dance:1,cake:1,tower:1,piano:1}),p:[-4.5,3.6,13.5],t:[.3,1.6,-8],w:1800,h:1013,fov:46,thr:185},
 {n:'h-table',s:mk(['hall','night','wine','pavilion','round',10,'chiavari','ivory','tall'],'reception',I0),p:[4.1,1.65,-.5],t:[7,1.05,-4.6],w:1800,h:1100,fov:46,thr:110},
 {n:'h-extra',s:mk(['vineyard','night','sunset','moon','round',10,'chiavari','ivory','candle'],'reception',{dance:1,cake:1,band:1,letters:1,sparks:4,balloons:1,firepit:1,bar:1}),p:[-3.4,2.3,8.5],t:[1.2,1.5,-6],w:1800,h:1100,fov:50,thr:185}];
