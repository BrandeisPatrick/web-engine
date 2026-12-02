import{W as e,q as i,s,cx as o,cy as r,w as n,u as c,v as l,t as p}from"./MapWorld-DuP4f7YP.js";const h=`
.ui-flash{position:absolute;z-index:3;left:50%;top:24%;transform:translate(-50%,-50%);font-size:28px;font-weight:300;
  letter-spacing:.35em;text-transform:uppercase;white-space:nowrap;opacity:0;text-shadow:0 2px 20px rgba(0,0,0,.6);pointer-events:none}
.ui-flash::after{content:"";display:block;height:2px;margin:10px auto 0;width:60%;background:var(--ui-accent);border-radius:1px}
.ui-flash.show{animation:uiFlash 2.1s cubic-bezier(.2,.8,.2,1) forwards}
@keyframes uiFlash{0%{opacity:0;transform:translate(-50%,-40%) scale(.96);letter-spacing:.6em}
  12%{opacity:1;transform:translate(-50%,-50%) scale(1);letter-spacing:.35em}
  75%{opacity:1}100%{opacity:0;transform:translate(-50%,-56%)}}
`;class u extends e{constructor(t={}){super(t),i("ui-flash",h),this.el=s("div",`ui-w ui-flash${t.className?` ${t.className}`:""}`),this.mountTo(t.parent)}show(t){const a=this.el;a.textContent=String(t),a.classList.remove("show"),a.offsetWidth,a.classList.add("show")}}const d=Object.freeze({el:s,svgEl:p,polar:l,arcPath:c,clamp:n,host:r,SVGNS:o});export{u as F,d as U};
