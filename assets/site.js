{
const root=document.documentElement; root.classList.add('js');
const still=matchMedia('(prefers-reduced-motion: reduce)');
const hosted=!!window.claude||/claude/.test(location.hostname);
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const hex=c=>[1,3,5].map(i=>parseInt(c.trim().slice(i,i+2),16)/255);

/* ---------- the river: simulation frames drawn as two flat inks ---------- */
const VS='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS=`#extension GL_OES_standard_derivatives:enable
precision highp float;uniform sampler2D t;uniform vec2 res,atlas;uniform float f,n,drift,angle,span,cut,shift;uniform vec3 A,B;
float tx(vec2 q,float k){float c=mod(k,4.),r=floor(k/4.);vec2 o=vec2(c*516.+2.,r*132.+2.);return texture2D(t,(o+q)/atlas).r;}
float cub(vec2 uv,float k){vec2 q=vec2(fract(uv.x)*512.,clamp(uv.y,0.,1.)*128.);q=clamp(q,vec2(-.5),vec2(512.5,128.5));
 vec2 i=floor(q-.5)+.5,d=q-i;vec2 w0=(1.-d)*(1.-d)*(1.-d)/6.,w1=(4.-6.*d*d+3.*d*d*d)/6.,w3=d*d*d/6.,w2=1.-w0-w1-w3;
 vec2 g0=w0+w1,g1=w2+w3,h0=i-1.+w1/g0,h1=i+1.+w3/g1;
 return g0.y*(g0.x*tx(h0,k)+g1.x*tx(vec2(h1.x,h0.y),k))+g1.y*(g0.x*tx(vec2(h0.x,h1.y),k)+g1.x*tx(h1,k));}
void main(){vec2 p=(gl_FragCoord.xy-.5*res)/min(res.x,res.y*1.15);p.y=-p.y;float s=sin(angle),c=cos(angle);
 float u=p.x*s+p.y*c,v=p.x*c-p.y*s;v-=shift;
 vec2 uv=vec2(u*span+drift,.5+v*span*4.);
 float k=floor(f),m=f-k;float d=mix(cub(uv,k),cub(uv,min(k+1.,n-1.)),m)-cut;
 float a=smoothstep(-1.,1.,d/max(fwidth(d),1e-4)*1.1);
 gl_FragColor=vec4(mix(A,B,a),1.);}`;
let atlasImg;
const atlas=()=>atlasImg||(atlasImg=new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=no;i.src=window.RIVER.src}));
class River{
  constructor(el){this.el=el;this.k=el.dataset;this.f=+this.k.from||6;this.tf=this.f;this.shift=0;this.ts=0;this.drift=+this.k.drift||.1;
    this.angle=(+this.k.angle||0)*Math.PI/180;this.span=+this.k.span||.3;this.dir=1;this.vis=true;this.setColours(true);this.init().catch(()=>{});}
  read(){const s=getComputedStyle(this.el);return[hex(s.getPropertyValue('--ca')||'#7b1420'),hex(s.getPropertyValue('--cb')||'#b9ccd3')]}
  setColours(now){const[a,b]=this.read();this.ta=a;this.tb=b;if(now){this.a=[...a];this.b=[...b]}}
  async init(){const img=await atlas();const c=document.createElement('canvas');c.setAttribute('aria-hidden','true');
    const g=c.getContext('webgl',{antialias:false,alpha:false});if(!g||!g.getExtension('OES_standard_derivatives'))return;
    const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS))throw g.getShaderInfoLog(o);return o};
    const P=g.createProgram();g.attachShader(P,sh(g.VERTEX_SHADER,VS));g.attachShader(P,sh(g.FRAGMENT_SHADER,FS));g.linkProgram(P);g.useProgram(P);
    g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);const l=g.getAttribLocation(P,'p');g.enableVertexAttribArray(l);g.vertexAttribPointer(l,2,g.FLOAT,false,0,0);
    g.bindTexture(g.TEXTURE_2D,g.createTexture());g.texImage2D(g.TEXTURE_2D,0,g.LUMINANCE,g.LUMINANCE,g.UNSIGNED_BYTE,img);
    for(const[k,v]of[[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,k,v);
    this.g=g;this.c=c;this.u=n=>g.getUniformLocation(P,n);this.U={};for(const n of['res','atlas','f','n','drift','angle','span','cut','shift','A','B'])this.U[n]=this.u(n);
    this.el.append(c);this.el.classList.add('on');
    this.ro=new ResizeObserver(()=>{const r=Math.min(devicePixelRatio||1,1.5);c.width=Math.max(1,this.el.clientWidth*r);c.height=Math.max(1,this.el.clientHeight*r);this.draw()});this.ro.observe(this.el);
    this.io=new IntersectionObserver(e=>{this.vis=e[0].isIntersecting});this.io.observe(this.el);this.draw();}
  tick(dt){if(!this.g||!this.vis)return;
    if(this.k.mode!=='scroll'&&!still.matches){this.tf+=dt*this.dir*2.1;const hi=+this.k.to||44,lo=+this.k.from||6;if(this.tf>hi)this.dir=-1;if(this.tf<lo)this.dir=1;this.drift+=dt*.0035}
    const e=still.matches?1:1-Math.exp(-dt*5);this.f=lerp(this.f,this.tf,e);this.shift=lerp(this.shift,this.ts,still.matches?1:1-Math.exp(-dt*2.6));
    for(let i=0;i<3;i++){this.a[i]=lerp(this.a[i],this.ta[i],e);this.b[i]=lerp(this.b[i],this.tb[i],e)}this.draw()}
  draw(){const g=this.g;if(!g)return;const U=this.U;g.viewport(0,0,this.c.width,this.c.height);g.uniform2f(U.res,this.c.width,this.c.height);g.uniform2f(U.atlas,RIVER.w,RIVER.h);
    g.uniform1f(U.n,RIVER.n);g.uniform1f(U.f,clamp(this.f,0,RIVER.n-1));g.uniform1f(U.drift,this.drift);g.uniform1f(U.angle,this.angle);g.uniform1f(U.span,this.span*(this.c.width<this.c.height?.8:1));g.uniform1f(U.cut,.5);g.uniform1f(U.shift,this.shift+(this.k.mode!=='scroll'&&this.c.width<this.c.height?(this.el.clientWidth>600?-.27:-.15):0));
    g.uniform3fv(U.A,this.a);g.uniform3fv(U.B,this.b);g.drawArrays(g.TRIANGLES,0,3)}
  end(){this.ro?.disconnect();this.io?.disconnect();this.g?.getExtension('WEBGL_lose_context')?.loseContext()}
}

/* ---------- per page ---------- */
const top=document.querySelector('.top');let lastY=0;
let rivers=[],timers=[],watch=[];
const $=(s,e=document)=>e.querySelector(s),$$=(s,e=document)=>[...e.querySelectorAll(s)];
function boot(){
  rivers=$$('.river').map(e=>(e.river=new River(e)));
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.15});
  $$('.rise,.routes li').forEach(e=>io.observe(e));watch.push(io);
  $$('button.bottle').forEach(b=>b.addEventListener('click',()=>{const s=['','l','r','l r'],c=((+b.dataset.s||0)+1)%4;b.dataset.s=c;b.classList.remove('l','r');s[c]&&b.classList.add(...s[c].split(' '))}));
  const h=$('.hero[data-cycle]');if(h)hero(h);
  const w=$('.wear');if(w)$$('button',w).forEach(b=>b.addEventListener('click',()=>{const v=b.dataset.v,bt=$('.phero .bottle'),r=$('.phero .river').river;
    $$('button',w).forEach(x=>x.setAttribute('aria-pressed',x===b));bt.classList.toggle('l',v!=='r');bt.classList.toggle('r',v!=='l');r.ts=v==='l'?.42:v==='r'?-.42:0;$('.said').textContent=b.dataset.t}));
  scroll();
}
function hero(h){
  const P=JSON.parse($('#pairs').textContent),B=$$('.pick button',h);let at=0;
  const show=(i,user)=>{if(i===at)return;at=i;h.classList.add('swap');B.forEach((b,k)=>b.setAttribute('aria-pressed',k===i));
    const p=P[i];['--a','--b','--ai','--bi'].forEach((k,n)=>h.style.setProperty(k,p.c[n]));const r=$('.river',h);top.style.setProperty('--l',p.c[2]);top.style.setProperty('--r',p.c[3]);r.style.setProperty('--ca',p.c[0]);r.style.setProperty('--cb',p.c[1]);r.river.setColours();
    timers.push(setTimeout(()=>{const im=$$('.bottle img',h);im[0].src=`assets/b${i}.webp`;im[1].src=im[2].src=`assets/c${i}.webp`;$('.bottle',h).classList.remove('l','r');
      $$('.script',h).forEach((e,k)=>{e.textContent=p.s[k];e.lang=p.g[k]});$$('.nm',h).forEach((e,k)=>e.textContent=p.n[k]);$('.bottle',h).setAttribute('aria-label',`${p.n.join(' and ')} bottle, tap to lift the caps`);h.classList.remove('swap')},still.matches?0:380));
    if(user)clearInterval(iv)};
  B.forEach((b,i)=>b.addEventListener('click',()=>show(i,true)));
  P.forEach((_,i)=>{for(const k of'bc')new Image().src=`assets/${k}${i}.webp`});
  const iv=still.matches?0:setInterval(()=>{if(!document.hidden&&scrollY<innerHeight*.5)show((at+1)%4)},5200);timers.push(iv);
  $('.bottle',h).addEventListener('click',()=>clearInterval(iv));
}
function scroll(){
  const y=scrollY;if(Math.abs(y-lastY)>6||y<10){top.classList.toggle('gone',y>lastY&&y>120);top.classList.toggle('solid',y>40||!!$('.full'));lastY=y}
  const f=$('.film');if(f){const r=f.getBoundingClientRect(),t=clamp(-r.top/(r.height-innerHeight)),rv=$('.river',f).river;rv.tf=lerp(0,53,t);rv.drift=.62+t*.12;const p=$$('p',f),k=Math.min(p.length-1,Math.floor(t*p.length));p.forEach((e,i)=>e.classList.toggle('on',i===k&&r.top<innerHeight*.4))}
  const o=$('.open');if(o){const r=o.getBoundingClientRect(),t=clamp((-r.top/(r.height-innerHeight)-.12)/.6),e=t*t*(3-2*t);$('.carton',o).style.setProperty('--k',e);const b=$('.bottle',o);b.classList.toggle('l',t>.95);b.classList.toggle('r',t>.95)}
}
addEventListener('scroll',scroll,{passive:true});addEventListener('resize',scroll);
let last=performance.now();(function loop(t){const dt=Math.min(.05,Math.max(0,(t-last)/1000));last=t;rivers.forEach(r=>r.tick(dt));requestAnimationFrame(loop)})(last);

/* ---------- menu and page changes ---------- */
const bg=$('.burger'),gate=$('.gate');
const menu=v=>{top.classList.toggle('menu',v);bg.setAttribute('aria-expanded',v);bg.textContent=v?'Close':'Menu'};
bg.addEventListener('click',()=>menu(!top.classList.contains('menu')));addEventListener('keydown',e=>e.key==='Escape'&&menu(false));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const name=u=>(u.pathname.split('/').pop()||'index.html').replace('.html','')||'index';
let here=hosted?'index':name(new URL(location.href)),busy=false;
async function go(page,push=true){
  if(busy)return;busy=true;menu(false);
  try{const res=fetch(page+'.html').then(r=>{if(!r.ok)throw 0;return r.text()});
    if(!still.matches){gate.classList.add('shut')}const[html]=await Promise.all([res,wait(still.matches?0:600)]);
    const d=new DOMParser().parseFromString(html,'text/html'),m=d.querySelector('main');if(!m)throw 0;
    rivers.forEach(r=>r.end());timers.forEach(t=>{clearTimeout(t);clearInterval(t)});watch.forEach(w=>w.disconnect());timers=[];watch=[];
    $('main').replaceWith(m);document.title=d.title;here=page;top.setAttribute('style',d.querySelector('.top').getAttribute('style'));$$('.top nav a').forEach(a=>{a.getAttribute('href')===page+'.html'?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')});
    if(push)hosted?(location.hash=page==='index'?'home':page):history.pushState({},'',page+'.html');
    root.style.scrollBehavior='auto';scrollTo(0,0);root.style.scrollBehavior='';boot();m.focus({preventScroll:true});await wait(60);
  }catch(e){if(!hosted){location.href=page+'.html';return}}
  gate.classList.remove('shut');busy=false}
document.addEventListener('click',e=>{const a=e.target.closest('a[href$=".html"]');if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.button)return;const p=a.getAttribute('href').replace('.html','');
  if(location.protocol==='file:')return;e.preventDefault();if(p===here){menu(false);scrollTo(0,0);return}go(p)});
addEventListener('popstate',()=>{if(!hosted)go(name(new URL(location.href)),false)});
const fromHash=()=>{const h=location.hash.slice(1),p=h==='home'||!h?'index':h;if(hosted&&p!==here&&/^[a-z-]+$/.test(p))go(p,false)};
addEventListener('hashchange',fromHash);
boot();if(hosted)fromHash();
}
