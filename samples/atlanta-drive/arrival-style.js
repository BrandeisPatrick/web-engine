// The in-game view stays sharp. Keep gradients behind the controls and leave
// the whole right side of the screen to the street and selected car.
export const arrivalStyle = `
.ui-loading.at-loading{--gold:#ffb366;--ui-accent:var(--gold);
  --inset:max(5.7vw,calc(18px + env(safe-area-inset-left,0px)));
  align-items:flex-start;color:#fffcf6;padding:0 var(--inset);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
  background:linear-gradient(90deg,#061017f7,#051019b8 24%,transparent 66%),
    linear-gradient(0deg,#030a11e8,transparent 19%),var(--sky) 60% center/cover no-repeat #071019}
.at-loading .at-skyline{color:var(--gold);height:clamp(22px,3.15vw,52px)}
.at-loading .bar.comp{height:3px;width:clamp(230px,28vw,490px);max-width:100%;background:#ffffff42;margin-top:clamp(16px,3.9vh,54px)}
.at-loading small{opacity:1;color:#f4f5f4;font-size:clamp(13px,1.08vw,19px);max-width:100%;overflow-wrap:anywhere}
.at-loading .ui-shell-snd{font-weight:450;color:#d6dee5}
.at-loading footer{position:absolute;left:var(--inset);right:max(4vw,env(safe-area-inset-right,0px));
  bottom:max(4vh,calc(10px + env(safe-area-inset-bottom,0px)));
  display:flex;justify-content:space-between;gap:4px;flex-wrap:wrap;align-items:baseline;
  font-size:clamp(12px,1vw,18px);font-weight:540;letter-spacing:.01em}
.at-loading footer span{font-size:clamp(11px,.77vw,14px);font-weight:400;color:#e5e8ea}
@media (orientation:portrait){
  .ui-loading.at-loading{background:linear-gradient(0deg,#030a11eb,transparent 81%),var(--sky) 67% center/cover no-repeat #071019}
}
body.at-title .at-instruments > :not(.at-credit){visibility:hidden}
body.at-title .at-instruments{z-index:65}
body.at-title .at-credit{color:#fff;display:block;left:auto;right:max(16px,env(safe-area-inset-right));bottom:max(10px,env(safe-area-inset-bottom));
  background:#03101a8c;padding:4px 7px;border-radius:5px;transform:none;font-size:11px}
body.at-title canvas.ui-shell-veil:not(.paused){filter:none;transform:none;transition:none}
body.at-title .ui-shell.open{padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);
  background:linear-gradient(90deg,#061017f7 0%,#051019db 22%,#050e1873 40%,transparent 66%),
  linear-gradient(0deg,#030a11a6,transparent 23%)}
.ui-shell .at-arrival-card:not(.show){display:none}
.ui-shell .ui-shell-card.at-arrival-card.show{--gold:#ffb366;--left:clamp(36px,5.7vw,130px);
  --width:clamp(360px,30vw,522px);position:relative;isolation:isolate;justify-self:start;text-align:left;
  width:calc(var(--width) + var(--left) + 12px);height:100%;overflow:auto;max-height:100%;overscroll-behavior:contain;
  padding:clamp(26px,5vh,66px) 12px clamp(32px,6vh,82px) var(--left);
  color:#f8f8f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
  display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;
  background:transparent;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;
  border:0;outline:0;border-radius:0;transition:none}
.at-arrival-card.show>*{flex-shrink:0}
.at-arrival-card .at-skyline{color:var(--gold);margin-top:auto;height:clamp(26px,3.15vw,52px)}
.at-skyline svg{height:100%;display:block}
.ui-loading.at-loading h2,.ui-shell .at-arrival-card h1{position:relative;display:flex;align-items:baseline;gap:.125em;
  font-size:clamp(74px,6.64vw,115px);font-weight:780;letter-spacing:-.049em;line-height:1.04;text-transform:none;color:#fffcf6;
  margin:4px 0 0 -.046em}
.at-loading h2 span,.at-arrival-card h1 span{font-size:.241em;letter-spacing:.13em;text-transform:uppercase;color:var(--gold);font-weight:670}
.ui-loading.at-loading h2{font-size:clamp(43px,min(10vw,15vh),115px)}
.at-arrival-card .ui-shell-sub{margin:13px 0 0;display:flex;align-items:center;gap:7px;
  font-size:clamp(16px,1.36vw,21px);font-weight:500;line-height:1.25;color:#f3f4f4;letter-spacing:.005em}
.at-arrival-card .ui-shell-sub svg{width:1.13em;height:1.13em;color:var(--gold);flex:none}
.ui-shell-card.at-arrival-card>.ui-shell-side{flex:0 0 auto;overflow:visible;padding:0;margin:clamp(30px,5vh,62px) 0 0}
.ui-shell .at-arrival-card .city-cars:has(>.city-car){display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:0}
.at-arrival-card .city-car{min-height:74px;padding:10px 4px 9px;align-items:center;justify-content:center;
  cursor:pointer;gap:7px;border:1px solid #c3dbea42;border-radius:10px;
  background:linear-gradient(145deg,#24313fc4,#101a25d4);color:#c6d1da;transition:border-color .15s}
.at-arrival-card .city-car:hover{border-color:#d8e8f1aa}
.at-arrival-card .city-car[aria-checked=true]{border-color:var(--gold);background:linear-gradient(140deg,#754526ab,#251a14ed);color:#ffbf7f}
.at-arrival-card .city-car b{font-size:clamp(12px,.93vw,15px);letter-spacing:0;font-weight:600;color:inherit}
.at-arrival-card .city-car span{display:none}
.at-arrival-card .city-car svg{width:80%;max-width:79px}
.at-arrival-card .at-car-note{font-size:14px;line-height:1.4;color:#c8d1d7;margin:13px 0 0}
.at-arrival-card .ui-shell-side>.ui-shell-rows{margin:13px 0 0}
.at-arrival-card .ui-shell-row{border:none;padding:7px 0;font-size:15px;color:#ecf2f6;font-weight:510}
.at-arrival-card .ui-shell-row select{font-size:14px;min-height:44px;max-width:68%;color:#f9f9fa;
  cursor:pointer;background-color:#0c1822cd;padding:7px 13px;border-radius:9px;border-color:#bcd5e238;color-scheme:dark}
.at-arrival-card .at-go{display:flex;align-items:center;gap:6%;margin:18px 0 0}
.at-arrival-card .ui-shell-btn{width:54%;min-height:56px;display:flex;align-items:center;justify-content:space-between;
  margin:0;padding:14px 21px;color:#111c23;letter-spacing:-.02em;text-transform:none;font-size:19px;font-weight:675;
  background:var(--gold);border:none;border-radius:11px;box-shadow:0 6px 16px #0002}
.at-arrival-card .ui-shell-btn svg{width:21px}
.at-arrival-card .ui-shell-btn:hover{background:#ffca90}
.at-arrival-card .ui-shell-btn:focus-visible{outline:2px solid #fff9;outline-offset:4px}
.at-arrival-card .ui-shell-snd{margin:0;color:#c1ccd6;font-size:12px;font-weight:450}
.at-arrival-card .ui-shell-help{order:10;justify-content:flex-start;gap:7px 12px;margin:auto 0 0;padding-top:26px;
  color:#d1dce3;font-weight:450;font-size:12px;line-height:1.6}
.at-arrival-card .ui-shell-help kbd{background:#121e2b94;color:#fff}
@media (max-width:1080px) and (orientation:landscape){
  .ui-shell .ui-shell-card.at-arrival-card.show{--width:clamp(263px,39vw,367px);--left:max(7px,4vw - env(safe-area-inset-left,0px))}
  .ui-shell .at-arrival-card h1{font-size:clamp(58px,8vw,79px)}
  body.at-title .ui-shell.open{background:linear-gradient(90deg,#05101afc,#05111dcc 30%,#030b1524 59%,transparent 76%)}
  .at-arrival-card .city-car{min-height:60px;padding:6px 2px}
  .at-arrival-card .at-car-note{font-size:13px}
  .at-arrival-card .ui-shell-snd{font-size:11px}
}
@media (max-height:700px) and (orientation:landscape){
  .ui-shell .ui-shell-card.at-arrival-card.show{padding-block:14px 18px}
  .at-arrival-card .at-skyline{height:24px}
  .ui-shell .at-arrival-card h1{font-size:min(8vw,10.5vh)}
  .at-arrival-card .ui-shell-sub{font-size:15px;margin:7px 0 0}
  .ui-shell-card.at-arrival-card>.ui-shell-side{margin-top:clamp(13px,3vh,28px)}
  .at-arrival-card .ui-shell-side>.ui-shell-rows{margin-top:8px}
  .at-arrival-card .at-go{margin-top:10px}
  .at-arrival-card .ui-shell-help{padding-top:14px;line-height:1.4}
  .at-arrival-card .ui-shell-btn{min-height:47px;padding:10px 18px;font-size:17px}
}
@media (max-height:520px) and (orientation:landscape){
  .at-arrival-card .at-skyline,.at-arrival-card .at-car-note{display:none}
  .ui-shell .at-arrival-card h1{margin-top:auto;font-size:min(6.35vw,13.8vh)}
  .at-arrival-card .city-car{padding:5px 1px;min-height:48px;gap:3px}
  .at-arrival-card .city-car svg{width:54px}
  .at-arrival-card .city-car b{font-size:11px}
  .at-arrival-card .ui-shell-row{padding:0;font-size:14px}
  .at-arrival-card .ui-shell-row select{font-size:13px;padding:5px 8px}
  .at-arrival-card .ui-shell-help{font-size:11px;gap:4px 9px;padding-top:10px}
  .at-arrival-card .ui-shell-snd{font-size:11px;text-align:left;line-height:1.25}
}
@media (orientation:portrait){
  body.at-title .ui-shell.open{background:linear-gradient(0deg,#06101afc 1%,#06101af5 37%,transparent 62%),
    linear-gradient(180deg,#040c16aa,transparent 18%)}
  .ui-shell .ui-shell-card.at-arrival-card.show{width:min(100%,550px);padding:16px max(18px,6vw) max(32px,env(safe-area-inset-bottom));
    justify-self:center}
  .at-arrival-card .at-skyline{display:none}
  .ui-shell .at-arrival-card h1{font-size:clamp(40px,min(13vw,6.9vh),68px);margin-top:max(4px,env(safe-area-inset-top))}
  .at-arrival-card .ui-shell-sub{font-size:15px;margin:5px 0 0}
  .ui-shell-card.at-arrival-card>.ui-shell-side{margin-top:auto;padding-top:21px}
  .at-arrival-card .city-car{min-height:59px;padding:8px 2px}
  .at-arrival-card .city-car b{font-size:11.5px}
  .at-arrival-card .at-car-note{font-size:12px;margin-top:8px}
  .at-arrival-card .ui-shell-side>.ui-shell-rows{margin-top:10px}
  .at-arrival-card .at-go{margin-top:10px}
  .at-arrival-card .ui-shell-btn{min-height:50px;padding:11px 17px}
  .at-arrival-card .ui-shell-help{margin-top:0;padding-top:16px}
  .at-arrival-card .ui-shell-snd{font-size:11px}
}
@media (max-width:370px),(max-height:355px){
  .ui-shell .at-arrival-card .city-cars:has(>.city-car){gap:4px}
  .at-arrival-card .city-car b{font-size:10.5px}
  .at-arrival-card .ui-shell-help{font-size:10.5px}
  .at-arrival-card .at-car-note{display:none}
}
@media (orientation:landscape) and (max-height:345px){
  .ui-shell .ui-shell-card.at-arrival-card.show{padding-block:7px 10px}
  .at-arrival-card .ui-shell-help{padding-top:6px}
}
@media (orientation:portrait) and (max-width:360px) {
  .ui-shell .ui-shell-card.at-arrival-card.show{padding-inline:min(13px,3vw)}
  .ui-shell .at-arrival-card h1{font-size:min(36px,11vw)}
  .ui-shell .at-arrival-card .city-cars:has(>.city-car){grid-template-columns:repeat(2,minmax(0,1fr))}
  .at-arrival-card .city-car{min-height:44px;flex-direction:row;gap:4px;padding:4px}
  .at-arrival-card .city-car svg{width:29px}
  .at-arrival-card .ui-shell-row{gap:5px;font-size:12px}
  .at-arrival-card .ui-shell-row select{min-width:0;font-size:12px;padding:5px}
  .at-arrival-card .ui-shell-btn{padding:10px 12px}
  .at-arrival-card .ui-shell-sub{font-size:14px}
}
`;
