/**
 * Flavor Engine 1.0  •  drop-in 2D animation for an HTML canvas
 *
 *   <canvas id="taste" width="960" height="540"></canvas>
 *   // Load flavor-engine.js in a script tag after this canvas, then run
 *     const taste = FlavorEngine.create(document.querySelector('#taste'));
 *     taste.play(); // the dark chocolate preset, looping
 *
 *     // Call this with your classifier or agent's parsed JSON and an independent color.
 *     function showFlavor(flags, color = '#582816') {
 *       taste.setProfile({ ...flags, color });
 *       taste.play({loop:false});
 *     }
 *
 * Keys: sweet, tart, bitter, rich, crunchy, creamy, fizzy, chewy.
 * Pass actual booleans. Each setProfile call replaces all eight flags.
 * A missing flag is false. An empty mix renders black. Color and seed persist
 * between mixes unless supplied. The seed is an optional unsigned 32-bit integer.
 * Use a 16:9 canvas. Set its drawing dimensions separately from CSS sizing.
 *
 *   taste.setColor('#85402b');         // color only, at the current playback time
 *   taste.pause(); taste.seek(4.5);    // seconds from the black opening
 *   taste.resume();                    // play() alone restarts at zero
 *   taste.draw(2.5);                   // render a single frame without moving the playhead
 *   taste.destroy();                   // stop the animation on component unmount
 *
 *   const blob = await FlavorEngine.record(taste.profile, {width:960, fps:30});
 *   // Record one silent, 12-second pass in real time. Keep the tab foregrounded.
 *   // Blob type is video/webm or video/mp4. Use URL.createObjectURL(blob) to preview.
 *   // The browser must provide MediaRecorder and HTMLCanvasElement.captureStream.
 *   // Optional record settings: signal (AbortSignal), onProgress (0 to 1).
 *
 * The renderer is deterministic and does not contact any external service.
 */
(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FlavorEngine = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
'use strict';
const KEYS = Object.freeze(['sweet','tart','bitter','rich','crunchy','creamy','fizzy','chewy']);
const DARK = Object.freeze({sweet:false,tart:false,bitter:true,rich:true,crunchy:true,
  creamy:true,fizzy:false,chewy:false,color:'#582816',seed:47});
const DURATION=12, ON=.45;
const {min,max,sin,cos,exp,abs,pow,floor,PI,sqrt}=Math, TAU=2*PI;
const sat=x=>min(1,max(0,x)), mix=(a,b,p)=>a+(b-a)*p;
function sm(a,b,x){let s=sat((x-a)/(b-a));return s*s*(3-2*s)}
const win=(t,a,b,c,d)=>sm(a,b,t)*(1-sm(c,d,t));
function check(input) {
  if (!input || Array.isArray(input) || typeof input!=='object') throw TypeError('Expected a flavor object');
  const out={};
  for (const k of KEYS) {
    if (input[k]!==undefined && typeof input[k]!=='boolean') throw TypeError(k+' must be a Boolean');
    out[k]=input[k]===true;
  }
  out.color=input.color===undefined ? DARK.color : input.color;
  if (typeof out.color!=='string' || !/^#[0-9a-f]{6}$/i.test(out.color)) throw TypeError('Use a six-digit #RRGGBB color');
  out.seed=input.seed===undefined ? DARK.seed : input.seed;
  if (!Number.isInteger(out.seed) || out.seed<0 || out.seed>4294967295) throw RangeError('seed must be a uint32');
  return Object.freeze(out);
}
function rng(seed) {
  let a=seed|0;
  return function(){
    a=(a+0x6D2B79F5)|0;
    let z=Math.imul(a^(a>>>15),a|1);
    z^=z+Math.imul(z^(z>>>7),z|61);
    return ((z^(z>>>14))>>>0)/4294967296;
  };
}
// Hue follows the base color. Lighter tints lean toward warm ivory, shadows toward plum.
function palette(hex) {
  const [r,g,b]=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255);
  const hi=max(r,g,b),lo=min(r,g,b),v=hi-lo,l=(hi+lo)/2;
  let hue=v===0 ? 0 : 60*(hi===r ? (g-b)/v : hi===g ? 2+(b-r)/v : 4+(r-g)/v);
  const chroma=v===0 ? 0 : v/(1-abs(l*2-1));
  function h(offset,s,L) {
    const d=L/100, H=((hue+offset)%360+360)%360;
    const light=d+(.52-d)*min(1,d*2.8)*(l-.216)*.46+.115*(l-.216)*sin(d*PI);
    const a=min(light,1-light)*min(.99,s/100*min(1.15,chroma/.6));
    const channel=n=>{const k=(n+H/30)%12;return Math.round(255*(light-a*max(-1,min(k-3,9-k,1))))};
    return '#'+[channel(0),channel(8),channel(4)].map(x=>x.toString(16).padStart(2,'0')).join('');
  }
  return [h(-23,49,2.8),h(-12,68,6),h(-13,62,10),h(-7,60,15),hex,
    h(-1,67,30),h(2,70,41),h(7,73,52),h(14,84,64),h(19,91,77),h(23,96,89),
    h(-42,53,13),h(-38,58,22),h(-32,59,34),h(-26,68,53),h(-18,86,73)];
}
function create(canvas,input=DARK,options={}) {
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx) throw Error('A 2D canvas is required');
  let p, C, grain, count, animation=0;
  const makeCanvas=options.makeCanvas||((w,h)=>{
    if (typeof document==='undefined' && typeof OffscreenCanvas==='undefined') return new canvas.constructor(w,h);
    const c=typeof document!=='undefined'?document.createElement('canvas'):new OffscreenCanvas(w,h);
    c.width=w;c.height=h;return c;
  });
  const setProfile=spec=>{p=check(spec); C=palette(p.color);count=KEYS.filter(k=>p[k]).length;grain=null;return p;};
  setProfile(input);
  const seed=n=>rng(p.seed+Math.imul(n,0x45d9f3b));
  function texture(){
    if(options.grain===false)return;
    if(!grain){
      const s=350,noise=makeCanvas(s,s),cc=noise.getContext('2d'),q=cc.createImageData(s,s),z=q.data,R=seed(29);
      for(let i=0;i<z.length;i+=4){
        const v=R(); z[i]=v>.61?255:10;z[i+1]=v>.61?219:2;z[i+2]=v>.61?170:2;
        z[i+3]=floor(1+R()**2*(v>.61?17:37));
      }
      cc.putImageData(q,0,0);grain=ctx.createPattern(noise,'repeat');
    }
    ctx.fillStyle=grain;ctx.fillRect(-805,-455,1610,910);
  }
  const alpha=(col,a)=>col+Math.round(255*sat(a)).toString(16).padStart(2,'0');
  function grad(x1,y1,x2,y2,list) {
    const g=ctx.createLinearGradient(x1,y1,x2,y2);
    list.forEach((v,i)=>g.addColorStop(i/(list.length-1),typeof v==='number'?C[v]:v));return g;
  }
  function haze(x,y,r,c,a=1,scale=1,rot=0) {
    if(a<=.001||r<.2)return;
    ctx.save(); ctx.translate(x,y);ctx.rotate(rot);ctx.scale(1,scale);ctx.globalAlpha*=sat(a);
    const g=ctx.createRadialGradient(0,0,0,0,0,r);
    g.addColorStop(0,c);g.addColorStop(.44,alpha(c,.52));g.addColorStop(1,alpha(c,0));
    ctx.fillStyle=g;ctx.fillRect(-r,-r,2*r,2*r);ctx.restore();
  }
  function dot(x,y,r,col){
    if(r<=0)return;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=col;ctx.fill();
  }
  function path(pts,col,w=0,close=false){
    if(!pts.length)return;
    ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
    for(let j=1;j<pts.length;j++)ctx.lineTo(pts[j][0],pts[j][1]);
    if(close)ctx.closePath();
    if(w){ctx.lineWidth=w;ctx.strokeStyle=col;ctx.stroke()}
    else {ctx.fillStyle=col;ctx.fill()}
  }
  function glint(x,y,s,col,rot=0){
    ctx.save();ctx.translate(x,y);ctx.rotate(rot);
    ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(0,-s);
    ctx.quadraticCurveTo(.05*s,-.04*s,.71*s,0);ctx.quadraticCurveTo(.05*s,.04*s,0,s);
    ctx.quadraticCurveTo(-.05*s,.04*s,-.71*s,0);ctx.quadraticCurveTo(-.05*s,-.04*s,0,-s);
    ctx.fill();ctx.restore();
  }
  function diamond(x,y,a,w,h,col,line=0){
    const dx=cos(a)*w,dy=sin(a)*w,fx=-sin(a)*h,fy=cos(a)*h;
    path([[x+dx,y+dy],[x+fx,y+fy],[x-dx,y-dy],[x-fx,y-fy]],col,line,true);
  }
  function field(t){
    const R=seed(1), x=290*sin(t*.87), y=144*cos(t*.94);
    ctx.fillStyle=C[0];ctx.fillRect(-810,-460,1620,920);
    haze(x,y,930,p.rich?C[4]:C[3],.84,.83,-.3);
    haze(-x-210,-y,745,C[12],.58,.6,.2);
    haze(530,165*sin(t+.5),552,C[5],.5,.79,-.45);
    // Particles on counter-rotating currents. The opening pushes the field out from the center.
    for (let i=0;i<960;i++){
      const z=R(),b=R()*TAU, a=b+(.06+.19*z)*t*(i%2?1:-1);
      const d=(.13+R()**.65)*828*(1-.78*exp(-t*8)),s=R()**4*3.6+.52;
      const px=cos(a)*d+65*sin(t*.69+b*9),py=sin(a)*d*.63+52*cos(t*.93+b*5);
      if(abs(px)>805||abs(py)>455)continue;
      ctx.globalAlpha=(.17+.54*z)*(.74+.25*sin(t*2.9+i*29));
      if(i%23===0)glint(px,py,s*3,C[9],.45*sin(t+b));
      else dot(px,py,s,C[i%3===0?8:6]);
    }
    ctx.globalAlpha=1;
  }
  // Layered, irregular contours of a moving field. All rings share a deforming center.
  function velvet(t){
    const R=seed(234);
    const v=sm(.18,2.28,t),x=186*sin(.86*t-.66),y=85*sin(1.43*t-1.7);
    ctx.save();ctx.translate(x,y);ctx.rotate(-.28+.26*sin(t*.81));ctx.scale(1,.72);
    ctx.globalAlpha=.85;
    for(let j=11;j>=0;j--){
      const r=(j+1)*83*(.64+.36*v)+28*sin(j*.8-t*2);
      const pts=[];
      for(let i=0;i<=180;i++){
        const a=TAU*i/180, phi=a+.28*t-j*.235;
        const rho=r*(1+.14*sin(phi*3+t*.67)+.085*cos(phi*4-t*.45)+.09*sin(a*2-2*t+j*.64));
        pts.push([rho*cos(a),rho*sin(a)]);
      }
      const c=[[3,2,5,2],[1,4,3,11],[5,3,11,4],[12,2,3,5],[4,1,3,2]][j%5];
      path(pts,grad(-r,-r*.7,r,r*.56,c));
      if(j%3!==1)path(pts,grad(-r,0,r,0,[2,6,4,7,2]),1.6);
      for(let l=0;l<2;l++){
        const k=floor(R()*126);
        path(pts.slice(k,k+15+floor(R()*34)).map(([a,b])=>[a*.974,b*.974]),alpha(C[8],.55),1.15);
      }
    }
    ctx.restore();
    haze(x,y,560,C[1],.62,.77);
  }
  // Local shock: splinters have a hard leading point, a second face and their own spin.
  function snap(age,cx,cy,S,id,angle) {
    if(age<0 || age>3.55)return;
    const R=seed(100+id), punch=1-exp(-22*(age+.028)),decay=1-sm(1.23,3.55,age);
    const d0=1-exp(-3.7*(age+.05));
    ctx.save();ctx.translate(cx,cy);ctx.scale(S,S);ctx.rotate(angle);
    haze(0,0,850*punch,C[7],.66*exp(-age*1.6),.72);
    // Angular silhouettes, expanding almost immediately and falling away in staggered layers.
    for(let k=0;k<5;k++){
      const R=seed(1310+id*6+k);
      const aa=age-k*.031;if(aa<0)continue;
      const size=(1-exp(-21*(aa+.035)))*(1+aa*.19)*(1-sm(.31+.055*k,1.45+.09*k,aa));
      if(size<.002)continue;
      ctx.save();ctx.rotate((k%2?1:-1)*(.045+aa*.14));
      ctx.scale(size,size);
      const pts=[],n=[34,21,27,17,13][k];
      const radius=[690,559,397,258,141][k];
      for(let i=0;i<n;i++) {
        let a=(i+.6*R())*TAU/n,r=radius*(.47+.72*R());
        pts.push([r*cos(a)*1.37,r*sin(a)]);
        a+=R()*TAU/n*.36;r*=.16+.32*R();
        pts.push([r*cos(a),r*sin(a)]);
      }
      const cols=[[12,6,5,13],[1,3,1,4],[5,8,6,13],[2,4,1,3],[9,10,7,8]][k];
      path(pts,grad(-radius*.93,-radius*.55,radius,radius*.4,cols));
      if(k===1||k===3)path(pts,C[8],1.5,true);
      ctx.restore();
    }
    for(let i=0;i<158;i++){
      const a=R()*TAU,amp=R(),f=R(),speed=(.24+.8*amp),delay=f*.13;
      const u=max(0,age-delay),d=(160+speed*610)*(1-exp(-4.6*u))+u*(f*118+18);
      const x=1.28*d*cos(a+.1*u),y=d*sin(a+.1*u)+u*u*24;
      const len=(21+98*R()**2)*(1-.72*sm(.28,1.48,u)),w=(3+R()*14)*(.6+f);
      const theta=a+u*2.4*(R()-.5),dx=cos(theta),dy=sin(theta),q=.1+.78*R();
      const cc=[8,7,5,10,1,13,6,9][i%8];
      if(age<=delay)continue;
      ctx.globalAlpha=decay*(1-sm(1.1+f,3.18+f,u));
      const p1=[x+dx*len,y+dy*len],p2=[x-dy*w,y+dx*w],p3=[x-dx*len*.49+dy*w*.5,y-dy*len*.49-dx*w*.5];
      if(i%6===0)path([p1,p2,p3],C[8],2.5,true);
      else {
        path([p1,p2,p3],C[cc]);
        if(i%3===0)path([p1,p3,[x+dy*w*q,y-dx*w*q]],C[i%2?4:6]);
      }
    }
    for(let i=0;i<465;i++){
      const a=R()*TAU, speed=R(),phase=R()*6,s=1.1+R()**4*7.4;
      const d=(58+820*speed)*d0+(.34+speed)*92*age;
      const x=1.19*d*cos(a+age*.07),y=d*sin(a+age*.07)*.84+age*age*20;
      ctx.globalAlpha=decay*(.46+.52*(sin(phase+age*2.4)**2));
      if(i%8===0)path([[x,y],[x-cos(a)*(s*5+66*exp(-age*5)),y-sin(a)*(s*5+66*exp(-age*5))]],C[9],1.9);
      else if(i%4===0)diamond(x,y,a+age,s*1.6,s*.68,C[8]);
      else dot(x,y,s,C[i%3===0?10:7]);
    }
    ctx.restore();
  }
  // A curving saw edge. Peaks cut across the prevailing flow and leave fine dry hatching.
  function cut(t,start,end,x,y,r,angle,side,id){
    const u=t-start,T=end-start;if(u<=0||u>=T)return;
    const R=seed(200+id), inTime=min(.81,T*.28);
    const power=win(u,0,.32,T-.79,T),head=-1.1+2.3*sm(0,inTime,u),tail=-1.12+2.2*sm(T-1.12,T,u);
    const along=u/T;
    ctx.save();ctx.translate(x+70*sin(u+id),y+side*(along-.54)*100);
    ctx.rotate(angle+.16*sin(u*1.4+id));ctx.scale(r,side*r);
    const mid=v=>128*cos(v*2.9+u*1.33+id*.2)+59*sin(u-v*5);
    const env=v=>pow(sat(1-v*v),.63);
    const a=[],b=[],spine=[],teeth=[];
    for(let i=0;i<=40;i++){
      let v=(i-20)/20,xx=v*837,yy=mid(v);
      const h=(75+295*R()**1.7)*(1+.18*sin(7*v+3*u))*power*env(v)*sm(tail-.18,tail+.03,v)*sm(head+.18,head-.03,v);
      const lean=(R()*.45+.3)*h;
      const pt=[xx+lean,yy-h],root=[xx,yy],valley=[xx+12,yy-h*.095];
      const sample=R();
      if(v<tail-.05||v>head+.05)continue;
      a.push(root,pt,valley);b.unshift([xx,yy+122*env(v)*power]);
      spine.push([xx,yy+32*env(v)*power]);teeth.push([xx,yy,lean,h,sample]);
    }
    if(teeth.length>1){
      ctx.globalAlpha=power;
      path(a.filter((pt,j)=>j%3===0).concat(b),grad(-780,-34,811,0,[11,1,2,0,11]));
      for(const [xx,yy,l,h,q] of teeth){
        if(h<5) continue;
        path([[xx,yy+8],[xx+l,yy-h],[xx+37,yy+12]],C[q>.58?1:2]);
      }
      path(a,grad(-773,0,720,0,[3,7,13,8,4]),2.6);
      for(const [xx,yy,l,h,q] of teeth){
        if(h<9)continue;
        path([[xx,yy],[xx+l,yy-h],[xx+l*.48+11,yy-h*.42]],C[q>.74?12:3]);
        if(q>.48)path([[xx+21,yy-16],[xx+l*1.18+23,yy-h*1.2]],C[q>.72?8:6],q>.81?2.2:1.2);
        if(q<.24)path([[xx-18,yy-4],[xx+l*1.27-12,yy-h*1.3],[xx+l*.53-25,yy-h*.61]],C[13]);
        if(q>.72) {
          for(let j=0;j<5;j++) {
            const f=.38+.052*j;
            path([[xx+l*f-1,yy-h*f],[xx+l*f+13-1.9*j,yy-h*f+6]],C[7],1.35);
          }
        }
      }
      path(spine,grad(-820,0,731,0,[2,5,4,13,2]),2.2);
      ctx.globalAlpha=.68*power;
      for(let j=0;j<330;j++){
        const v=R()*2-1,s=R()**4*3+.54,ds=R()*132;
        if(v<tail||v>head)continue;
        const xx=v*837+ds*.85,yy=mid(v)-ds*env(v)-5-24*sin(u*1.8+j);
        dot(xx,yy,s,C[j%4?6:9]);
      }
    }
    ctx.restore();
  }
  function bite(t) {
    cut(t,.25,4.76,-205,196,1.07,-.37,1,1);
    cut(t,.85,4.27,230,-191,.96,-.54,-1,7);
    cut(t,3.91,7.15,281,322,.83,.33,1,2);
    cut(t,5.67,8.75,-329,-218,.86,.29,-1,11);
    cut(t,7.23,11.28,-55,143,1.22,.08,1,3);
    cut(t,8.13,11.48,250,-248,.76,-.42,-1,5);
  }
  // Variable-width strokes along a double spiral. Tangent and normal offsets keep bands
  // continuous as tension, curl radius and thickness all change.
  function silk(t,start,end,x,y,scale,angle,twist,kind,id) {
    const u=t-start,T=end-start;if(u<=0||u>=T)return;
    const R=seed(345+id),vel=kind===0;
    const fade=win(u,0,.44,T-.97,T),motion=u*.94+id*1.772;
    const endU=-1+2*sm(0,vel?1.34:1.73,u),beginU=-1+2*sm(T-1.83,T,u);
    const swell=.93+.13*sin(u*1.95+id);
    ctx.save();ctx.globalAlpha=fade;ctx.translate(x+134*sin(motion*.85),y+71*cos(motion*.78));
    ctx.rotate(angle+.24*sin(motion*.93)+.21*(u/T-.5));ctx.scale(scale*swell,scale*twist);
    const n=275, pts=[], K=10.2+1.94*sin(motion*1.22);
    for(let i=0;i<=n;i++){
      const v=mix(beginU,endU,i/n),d=abs(v),sgn=v<0?-1:1;
      const theta=K*(d*(d*d+.014)**.305*.88+.12*d)+.12*sin(d*6-2*u)*d;
      const rad=(1-d)**1.38*(1+.08*sin(v*8+motion));
      const X=sgn*(1-rad*cos(theta))*486,Y=sgn*rad*sin(theta)*491+54*sin(5*v+motion);
      const w=(vel?148:79)*(1.00125-sqrt(d*d+.0025))**.79*(.84+.34*cos(8*v-2.2*u+id)+.16*sin(v*12+motion))*
        (.28+sm(0,.13,i/n)*.72)*sm(1,.89,i/n);
      pts.push({x:X,y:Y,w:w,v:v});
    }
    // Average small tangent changes where the two halves meet, keeping the tips sharp.
    const base=pts.slice();
    const reach=min(44,Math.ceil(.15*n/(endU-beginU)));
    for(let j=0;j<=n;j++){
      const f=sm(.36,.07,base[j].v);
      if(!f) continue;
      let x=0,y=0,w=0,weight=0;
      for(let k=-reach;k<=reach;k++){
        const pt=base[max(0,min(n,j+k))],factor=1+cos(k*PI/reach);
        x+=factor*pt.x;y+=factor*pt.y;w+=factor*pt.w;weight+=factor;
      }
      pts[j]={x:mix(base[j].x,x/weight,f),y:mix(base[j].y,y/weight,f),w:mix(base[j].w,w/weight,f),v:base[j].v};
    }
    for(let j=0;j<=n;j++){
      const p0=pts[max(j-1,0)],p1=pts[min(j+1,n)],dx=p1.x-p0.x,dy=p1.y-p0.y;
      const length=sqrt(dx*dx+dy*dy)||1;
      pts[j].nx=-dy/length;pts[j].ny=dx/length;
    }
    const edge=(pt,k)=>[pt.x+pt.nx*k*pt.w,pt.y+pt.ny*k*pt.w];
    const line=k=>pts.map(pt=>edge(pt,k));
    const strip=(a,b,col)=>path(line(a).concat(line(b).reverse()),col);
    const h=138*sin(u*1.54+id);
    strip(-1.03,1.19,grad(-530,0,516,0,vel?[1,2,11,0,3]:[2,4,2,5,1]));
    const g=stops=>grad(-598+h,-139,602+h,171,stops);
    strip(-1,1,g(vel?[11,5,3,12,4,6,2,11]:[4,6,8,4,6,8,5,3]));
    strip(-.99,-.38,g(vel?[4,6,13,3,5,4,12]:[6,8,7,5,8,9,7,4]));
    strip(-.995,-.89,g(vel?[5,7,5,8,5,6]:[10,9,10,8,9,10]));
    strip(.34,.99,g(vel?[1,4,2,5,3,1]:[4,6,5,3,6,7,4,3]));
    strip(.82,1,g(vel?[11,12,3,2,4]:[12,4,3,4,6,13,3]));
    for(let j=0;j<9;j++){
      const k= -.77+j*.21, wave=.13*sin(motion+j*.4);
      const begin=floor(n*(.08+.08*cos(motion+j))),last=floor(n*(.86+.14*sin(motion*.68+j)));
      const list=pts.slice(begin,last).map(pt=>edge(pt,k+wave*sin(pt.v*6-motion)));
      path(list,alpha(C[vel?(j%3===0?7:6):(j%3===0?10:8)],j%4===0?.87:.48),j%4===0?2.3:1.2);
    }
    for(let j=0;j<4;j++){
      const k=(j%2===0?1:-1)*(1.31+.36*floor(j/2)+.14*cos(motion*1.91+j));
      path(line(k),g(vel?[4,6,3,7,4]:[5,9,7,10,5]),j?1.4:2.4);
    }
    // Loose flecks clustered along the outer edge, with smaller grains toward the interior.
    const m=vel?280:570;
    for(let j=0;j<m;j++){
      const f=(R()+u*(.076+.073*R()))%1;
      const pt=pts[floor(f*n)],v=R(),k=(j%4===0?1:-1)*(1+.62*v*v+.16*sin(motion+f*11));
      const rr=R()**4*(vel?3:5)+.52;
      const [x0,y0]=edge(pt,k),[x1,y1]=edge(pts[floor(f*n)+1],k);
      const px=mix(x0,x1,f*n%1),py=mix(y0,y1,f*n%1);
      const xx=px+(R()-.5)*36,yy=py+(R()-.5)*29;
      ctx.globalAlpha=fade*sm(0,.48,endU-beginU)*sm(0,.09,f)*sm(1,.91,f)*(.4+.56*v);
      if(j%67===0&&!vel)glint(xx,yy,8+8*sin(motion*2+j)**2,C[10],.24*sin(motion));
      else dot(xx,yy,rr,C[vel?(j%3?6:8):(j%4?9:10)]);
    }
    ctx.restore();
  }
  // A last dark note interrupts the smooth stroke. The fine outlines linger as the center fades.
  function echo(t){
    const u=t-7.31;if(u<=0||u>3.95)return;
    const R=seed(1102), f=win(u,0,.14,1.84,3.94), bloom=(1-exp(-u*8.5));
    ctx.save();ctx.translate(33+116*sin(u*.83),7-84*sin(.85*u));ctx.rotate(u*.27);
    ctx.scale(bloom*.9,bloom*.84);ctx.globalAlpha=f;
    const n=97,outer=[],inner=[],lines=[],edge=[],moon=[];
    for(let j=0;j<n;j++){
      const a=TAU*j/n,rad=(107+53*sqrt(u))*(1+.21*sin(3*a-u*1.8)+.1*cos(5*a+u*3));
      const r=rad*(1+.13*R()),r2=r+(14+R()**3*(225+55*sin(u*5+j)))*(1-.71*sm(.9,2.83,u));
      const pt=(r,a)=>[r*cos(a),r*sin(a)];
      outer.push(pt(r,a),pt(r2,a+.105+.04*sin(u*4+j)));
      const v=pt(rad*.94,a);
      inner.push(v);lines.push([pt(r+8,a),pt(r2*1.26,a+.14)]);
      edge.push(pt(r2,a+.105+.04*sin(u*4+j)));
      moon.push(pt(.68*rad,a));
    }
    ctx.globalAlpha=f*(1-sm(.57,2.2,u));
    path(outer,grad(-168,-155,228,120,[0,2,0,1,0]));
    path(inner,C[0]);
    path(moon,grad(-110,-140,122,102,[2,1,0,11]));
    ctx.globalAlpha=f;
    for(let j=1;j<=5;j++){
      const s=.15+j*.128,phi=u*.43-.21*j;
      const lens=moon.map(([x,y])=>[s*(x*cos(phi)-y*sin(phi)),s*(x*sin(phi)+y*cos(phi))]);
      path(lens,grad(-130,-42,80,103,[4,6,3,12,5]),j%2?1.8:3,true);
    }
    glint(0,0,19+9*sin(u*4),C[9],u*.67);
    path(outer,grad(-220,-60,215,78,[5,13,6,8,4]),1.83,true);
    path(inner,grad(-201,-171,176,168,[13,4,9,12]),2,true);
    for(let j=0;j<n;j++){
      const [[a,b],[x,y]]=lines[j];
      if(j%3===1)path([[a,b],[x,y]],C[j%2?8:6],1.3);
      if(j%4===0)diamond(x,y,TAU*j/n,6,2,C[9]);
      const [dx,dy]=edge[j];
      for(let k=0;k<4;k++){
        const q=1+.23*R()+u*.15;
        dot(dx*q+R()*17,dy*q+R()*17,.8+R()**3*3.4,C[k?7:9]);
      }
    }
    ctx.restore();
  }
  // A mixed bag of candy can have multiple shell colors.
  const accents = (options.accents || []).filter(c => /^#[0-9a-f]{6}$/i.test(c)).map(palette);
  function blossoms(t) {
    const R=seed(412);
    for(let i=0;i<29;i++){
      const a=i*2.4,x=i===0?0:721*cos(a)*(.42+.72*R()),y=i===0?0:436*sin(a)*(.39+.75*R());
      let age=(t-i*.338),r=(78+R()*116),phase=R()*TAU;
      if(age<0||age>4.4)continue;
      const f=win(age,0,.35,2.52,4.4);
      ctx.save();ctx.globalAlpha=f;ctx.translate(x+age*32*sin(a),y-56*age);ctx.rotate(phase+age*.38);
      r*=.61+.55*(1-exp(-age*3))+.07*sin(5*age);
      const tint = accents.length && (!options.accentBase || options.accentBase === p.color)
        ? accents[i % accents.length] : C;
      haze(0,0,r*1.7,tint[14],.7);
      for(let j=0;j<4;j++){
        const pts=[];
        for(let k=0;k<101;k++){
          let th=TAU*k/100,l=r*(1+.134*sin(th*5+age))*(.93-j*.224);
          pts.push([l*cos(th),l*sin(th)]);
        }
        path(pts,grad(-r,0,r,r,[ [13,15,14],[14,9,15],[15,14,7],[10,9,15]][j].map(index => tint[index])));
      }
      glint(0,0,r*.24,C[10]);glint(-r*.53,-r*.55,r*.21,C[10],.43);ctx.restore();
    }
  }
  function fizz(t){
    const R=seed(863);
    for(let i=0;i<270;i++){
      let speed=106+R()*235,base=R()*1200, y=611-(base+t*speed)%1200, x=R()*1690-845+38*sin(i+t*2.72);
      let radius=R()**4*51+3, popping=sm(-329,-565,y),r=radius*(1+.64*popping);
      ctx.save();ctx.globalAlpha=(1-popping)*(.5+.5*R());
      if(r>18)haze(x,y,r*1.4,C[8],.24);
      ctx.lineWidth=r>24?3.2:1.85;
      ctx.strokeStyle=grad(x-r,y-r,x+r,y+r,[10,8,6,9]);ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.stroke();
      if(r>13){ctx.beginPath();ctx.arc(x,y,r*.78,3.66,4.62);ctx.strokeStyle=C[10];ctx.stroke();dot(x+r*.5,y+r*.47,r*.071,C[10]);}
      if(popping>0)for(let j=0;j<8;j++)dot(x+cos(j*PI/4)*r*1.6,y+sin(j*PI/4)*r*1.6,2.8,C[9]);
      ctx.restore();
    }
  }
  function tang(t){
    const R=seed(2110);
    for(let i=0;i<26;i++){
      const u=t-i*.418,r=154+203*R(),x=i?R()*1160-580:0,y=i?R()*560-280:0;
      if(u<0||u>1.92)continue;
      const f=win(u,-.05,.16,.84,1.92);
      ctx.save();ctx.translate(x,y);ctx.rotate(2.39*i+u*.88);ctx.globalAlpha=f;
      for(let j=0;j<4;j++){
        const h=(1-exp(-10*u))*r*(1-j*.135),d=36*j+11*sin(u*12+j);
        const pts=[[-h,d],[-.2*h,d-h*.56],[-.3*h,d],[.52*h,d-h*.8],[.36*h,d-h*.19],[h,d-h*.58]];
        path(pts,C[j===0?9:j===1?7:14],j===0?17:4);
      }
      for(let j=0;j<8;j++){
        const g=j*.7854+u*1.2;
        ctx.strokeStyle=C[j%2?10:8];ctx.lineWidth=j%2?2.4:8;
        ctx.beginPath();ctx.arc(0,0,r*(.32+.72*u),g,g+.37);ctx.stroke();
      }
      ctx.restore();
    }
  }
  function stretch(t){
    for(let i=0;i<6;i++){
      const u=t-.19*i;if(u<=0)continue;
      const angle=i*1.3+.58*sin(t*.83),phase=i*1.58+u*2.2;
      ctx.save();ctx.translate(431*cos(i*1.7+t*.64),253*sin(i*1.7+t*.64));ctx.rotate(angle);
      const f=sm(0,.46,u),dx=f*(236+158*sin(phase)),dy=f*(44+75*(1-sin(phase))*.5);
      ctx.globalAlpha=f;
      for(let j=0;j<3;j++){
        ctx.beginPath();ctx.moveTo(-dx,0);
        ctx.bezierCurveTo(-dx,dy*2.33,dx,-dy*2.33,dx,0);
        ctx.bezierCurveTo(dx,dy*2.33,-dx,-dy*2.33,-dx,0);
        ctx.lineWidth=dy*[.92,.66,.14][j];ctx.strokeStyle=grad(-dx,0,dx,0,[[3,4,12],[6,8,13],[9,10,8]][j]);ctx.stroke();
      }
      for(const s of [-1,1]){
        dot(dx*s,0,dy*.63,C[7]);dot(dx*s-dy*.2,-dy*.25,dy*.16,C[9]);
      }
      ctx.restore();
    }
  }
  function draw(seconds){
    if(!Number.isFinite(seconds))throw TypeError('draw expects seconds');
    const w=canvas.width,h=canvas.height,t=seconds-ON;
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);
    if(seconds<0 || seconds>=DURATION || !count){ctx.restore();return;}
    ctx.setTransform(w/1600,0,0,h/900,w*.5,h*.5);
    ctx.lineJoin='round';ctx.lineCap='round';
    // Let the opening sound swell before the first impact.
    if(t<0){
      field(0);ctx.globalAlpha=1-sm(0,ON,seconds);ctx.fillStyle='#000';
      ctx.fillRect(-808,-458,1616,916);ctx.restore();return;
    }
    field(t);
    if(p.rich) {
      velvet(t);
      silk(t,-.74,5.61,65,-86,1.62,-.46,-1,0,3);
      silk(t,1.29,8.04,-192,-237,1.42,.39,1,0,5);
      silk(t,3.26,10.19,62,146,1.59,-.48,1,0,12);
      silk(t,6.46,12.96,-40,-91,1.71,.16,-1,0,17);
    }
    if(p.bitter)bite(t);
    if(p.chewy)stretch(t);
    if(p.sweet)blossoms(t);
    if(p.creamy){
      silk(t,p.crunchy ? .67 : -.45,4.92,48,113,1.16,-.48,1,1,10);
      silk(t,2.01,6.81,43,-83,1.28,.39,-1,1,2);
      silk(t,4.04,8.84,-74,-86,1.49,-.35,1,1,9);
      silk(t,6.63,11.11,10,31,1.09,.74,1,1,7);
      silk(t,8.07,12.44,108,203,1.47,-.36,-1,1,13);
    }
    if(p.tart)tang(t);
    if(p.fizzy)fizz(t);
    if(p.crunchy){
      snap(t,0,-16,1.12,0,-.17);
      snap(t-.655,405,-172,.55,1,.06);
      snap(t-1.187,-451,84,.43,2,-.41);
      snap(t-3.68,-389,-141,.39,3,.15);
      snap(t-5.4,498,191,.46,4,-.09);
      snap(t-7.23,33,7,.9,5,-.35);
      snap(t-7.72,-520,-228,.38,6,.15);
      snap(t-9.245,370,-120,.32,7,.26);
      if(count<3){
        snap(t-2.29,163,-86,.81,8,-.18);
        snap(t-4.67,2,111,.64,9,.33);
        snap(t-6.34,-417,67,.6,10,-.22);
        snap(t-8.71,326,134,.55,11,.28);
        snap(t-10.25,-266,-49,.64,12,-.1);
      }
    }
    if(p.bitter)echo(t);
    texture();
    const fade=sm(10.37,DURATION-ON,t);
    if(fade>0){ctx.globalAlpha=fade;ctx.fillStyle='#000';ctx.fillRect(-808,-458,1616,916)}
    ctx.restore();
  }
  // Wall-clock playback is separate from deterministic frame rendering.
  let cursor=0, looping=true, playing=false;
  function pause(){
    if(animation)cancelAnimationFrame(animation);
    animation=0; playing=false;
    return cursor;
  }
  function seek(seconds) {
    if(!Number.isFinite(seconds))throw TypeError('seek expects seconds');
    const wasPlaying=playing;
    pause();cursor=min(DURATION,max(0,seconds));draw(cursor);
    if(wasPlaying)play({loop:looping,from:cursor});
  }
  function play({loop=true,from=0}={}){
    if(!Number.isFinite(from))throw TypeError('from must be seconds');
    pause();playing=true;looping=!!loop;
    cursor=min(DURATION,max(0,from));
    const start=performance.now()-cursor*1000;
    function tick(now){
      if(!playing)return;
      const t=max(0,(now-start)*.001);
      cursor=looping?t%DURATION:min(DURATION,t);
      draw(cursor);
      if(looping||t<DURATION)animation=requestAnimationFrame(tick);else pause();
    }
    tick(performance.now());
  }
  function update(spec){
    // Replace all flags. Keep color and seed unless explicitly supplied.
    const next=check(spec);
    setProfile({...next,color:spec.color===undefined?p.color:next.color,seed:spec.seed===undefined?p.seed:next.seed});
    if(!playing)draw(cursor);
    return p;
  }
  function setColor(color){
    if(typeof color!=='string')throw TypeError('Use a six-digit #RRGGBB color');
    return update({...p,color});
  }
  return {
    draw,play,pause,seek,
    resume:()=>play({from:cursor===DURATION?0:cursor,loop:looping}),
    setProfile:update,setColor,destroy:pause,
    get currentTime(){return cursor},get playing(){return playing},
    get profile(){return p},duration:DURATION
  };
}

// Record one pass on an independent canvas. Preserve the profile even if the UI changes.
// Use the browser's actual container, which can be WebM or MP4.
async function record(input=DARK,{width=960,fps=30,signal,onProgress}={}){
  const snapshot=check(input);
  if(!Number.isInteger(width)||width<160||width>3840||width%32)
    throw RangeError('Use a width divisible by 32 between 160 and 3840');
  if(!Number.isFinite(fps)||fps<1||fps>60)throw RangeError('Use 1 to 60 frames per second');
  if(typeof document==='undefined'||typeof MediaRecorder==='undefined')
    throw Error('Video recording needs a browser with MediaRecorder and canvas.captureStream');
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  const surface=document.createElement('canvas');
  surface.width=width;surface.height=width*9/16;
  if(!surface.captureStream)throw Error('This browser cannot capture canvas video');
  const engine=create(surface,snapshot),parts=[];
  const type=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/mp4','video/webm']
    .find(m=>MediaRecorder.isTypeSupported(m));
  if(!type)throw Error('This browser has no supported video encoder');
  engine.draw(0);
  const stream=surface.captureStream(fps);
  let frame,rec,abort;
  try {
    rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:Math.round(width*width*6.5)});
    return await new Promise((resolve,reject)=>{
      abort=()=>reject(new DOMException('Cancelled','AbortError'));
      signal?.addEventListener('abort',abort,{once:true});
      rec.ondataavailable=event=>{if(event.data.size)parts.push(event.data)};
      rec.onerror=event=>reject(event.error||Error('Recording failed'));
      rec.onstop=()=>{
        if(!parts.length){reject(Error('The encoder returned an empty video'));return;}
        resolve(new Blob(parts,{type:(rec.mimeType||type).split(';')[0]}));
      };
      rec.start();
      const start=performance.now();
      let last=-1;
      function advance(now){
        try{
          const t=max(0,(now-start)/1000),index=floor(t*fps);
          if(index!==last){engine.draw(t);last=index;onProgress?.(sat(t/DURATION));}
          if(t<DURATION)frame=requestAnimationFrame(advance);
          else rec.stop();
        }catch(err){reject(err)}
      }
      advance(start);
    });
  }finally{
    if(frame)cancelAnimationFrame(frame);
    signal?.removeEventListener('abort',abort);
    if(rec&&rec.state!=='inactive')rec.stop();
    stream.getTracks().forEach(track=>track.stop());engine.destroy();
  }
}
return Object.freeze({create,check,record,KEYS,DARK,DURATION,ON});
});
