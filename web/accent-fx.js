'use strict';
// Per-cut accents run on the edited clock. Everything, including the particles,
// is a function of the current frame, so scrubbing never needs a warm-up.
window.AccentFX=(()=>{
  const tau=2*Math.PI;
  const ease=t=>1-(1-t)**3;
  const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
  const surfaces=new WeakMap();
  // Snapshot only for effects that resample pixels. Never draw a canvas into
  // itself for each tap and never ask the GPU for a CPU pixel readback.
  function snapshot(c,w,h){
    let ref=surfaces.get(c);
    if(!ref){
      const layer=typeof OffscreenCanvas==='function'?new OffscreenCanvas(w,h):document.createElement('canvas');
      ref=layer.getContext('2d',{alpha:false});
      if(!ref)return null;
      surfaces.set(c,ref);
    }
    const a=ref.canvas;
    if(a.width!==w||a.height!==h){a.width=w;a.height=h;}
    ref.drawImage(c.canvas,0,0);
    return a;
  }
  function ramp(gradient,stops){
    for(const [at,color] of stops)gradient.addColorStop(at,color);
    return gradient;
  }
  function ring(c,x,y,r,width,color,alpha){
    c.lineWidth=width;c.strokeStyle=color;c.globalAlpha=alpha;
    c.beginPath();c.arc(x,y,r,0,tau);c.stroke();
  }
  function hit(c,w,h,d,u,k){
    const frame=snapshot(c,w,h);
    if(!frame)return;
    const pressure=k*(.28+.72*smooth(u/.09))*(1-smooth((u-.09)/.9));
    const z=1+pressure*(.089+.025*Math.cos(u*13));
    const dx=w*.011*Math.sin(u*21)*pressure,dy=h*.01*Math.cos(u*25)*pressure;
    c.translate(w/2+dx,h/2+dy);
    c.drawImage(frame,-w*z/2,-h*z/2,w*z,h*z);
    // Short concentric exposures give the edges a soft radial streak.
    for(let i=1;i<=3;i++){
      const size=z+i*.023*pressure;
      c.globalAlpha=pressure*(.22-i*.037);
      c.drawImage(frame,-w*size/2,-h*size/2,w*size,h*size);
    }
    const radius=Math.hypot(w,h)/2;
    c.fillStyle=ramp(c.createRadialGradient(0,0,d*.25,0,0,radius),
      [[0,'#120b2200'],[.62,'#150e3059'],[1,'#130b2be6']]);
    c.globalAlpha=.63*pressure;
    c.fillRect(-w,-h,w*2,h*2);
  }
  function sweep(c,w,h,d,u,k){
    const a=.29,reach=w+h*Math.tan(a),phase=u*(1.9-.9*u);
    const x=-h*Math.tan(a)/2+reach*(phase*1.36-.18);
    const energy=k*smooth((u+.05)/.18)*smooth((1-u)/.34);
    c.translate(x,h/2);c.rotate(a);
    c.globalCompositeOperation='screen';
    const width=d*.43;
    c.fillStyle=ramp(c.createLinearGradient(-width,0,width*.6,0),[
      [0,'#286aff00'],[.32,'#316ff752'],[.55,'#4dc3f9a8'],[.618,'#afffeacb'],
      [.625,'#edfffcff'],[.65,'#a7ffeeaf'],[.76,'#ffce8f54'],[1,'#ff8f8300']
    ]);
    c.globalAlpha=.68*energy;
    c.fillRect(-width,-h,width*1.6,2*h);
    for(let i=0;i<7;i++){
      const offset=d*(.135-i*.050),length=h*(.17+.07*(i%3));
      const top=h*(.62-((i*17)%11)*.075-u*.9);
      c.fillStyle=ramp(c.createLinearGradient(0,top,0,top+length),
        [[0,'#fff0'],[.48,i%2?'#ffdcaf':'#cefffc'],[1,'#fff0']]);
      c.globalAlpha=energy*(.8-i*.07);
      c.fillRect(offset,top,d*(i%2?.002:.006),length);
    }
  }
  function click(c,w,h,d,u,k){
    const snap=smooth(u/.21),release=smooth((u-.55)/.45);
    const strength=k*(1-release),lock=1-snap+.5*release;
    const x=w*(.28+.11*lock),y=h*(.245+.10*lock);
    c.translate(w/2,h*.46);
    const veil=ramp(c.createRadialGradient(0,0,d*.29,0,0,Math.hypot(w,h)*.62),
      [[0,'#07122700'],[.53,'#0712277a'],[1,'#071227ed']]);
    c.fillStyle=veil;c.globalAlpha=.64*strength;
    c.fillRect(-w,-h,2*w,2*h);
    // Four focus brackets close in, then drift out. No full-frame flash.
    c.lineJoin='round';
    const arm=d*(.097-.027*snap);
    for(const sign of [-1,1])for(const side of [-1,1]){
      c.beginPath();c.moveTo(side*(x-arm),sign*y);c.lineTo(side*x,sign*y);
      c.lineTo(side*x,sign*(y-arm));
      c.lineWidth=d*.011;c.strokeStyle='#061633';c.globalAlpha=strength*.53;c.stroke();
      c.lineWidth=d*.0055;c.strokeStyle=snap<.99?'#ffffff':'#b3fff2';c.globalAlpha=strength;c.stroke();
    }
    c.globalCompositeOperation='screen';
    c.fillStyle='#c8edff';c.globalAlpha=.115*strength*(1-smooth(u/.47));
    c.fillRect(-x,-y,x*2,y*2);
  }
  function pop(c,w,h,d,u,k){
    const r=d*(.034+.435*ease(u)),energy=k*(1-smooth((u-.16)/.84));
    c.translate(w*.5,h*.51);
    c.globalCompositeOperation='screen';
    ring(c,0,0,r,d*(.019-.017*u),'#ffb7be',energy*.84);
    ring(c,0,0,r*.85,d*.004,'#fff4ce',energy*.8);
    for(let i=0;i<20;i++){
      const a=tau*i/20+.07*Math.cos(8*i),size=d*(.006+.015*((17*i)%11)/10);
      const spread=r*(1.02+.44*((i*7)%12)/12);
      const x=spread*Math.cos(a),y=spread*Math.sin(a)-d*.22*u*u;
      c.globalAlpha=energy*(.95-i%4*.095);
      const color=['#ffb1ce','#ffe294','#abeefc','#ffead4'][i%4];
      if(i%3===0){
        c.beginPath();c.moveTo(x*.89,y*.89);c.lineTo(x,y);
        c.strokeStyle=color;c.lineWidth=size*.57;c.lineCap='round';c.stroke();
      }else{
        ring(c,x,y,size,size*.24,color,energy);
        c.fillStyle=color;c.globalAlpha=energy*.28;c.fill();
        c.fillStyle='#fff';c.globalAlpha=energy;
        c.beginPath();c.arc(x-size*.33,y-size*.32,size*.26,0,tau);c.fill();
      }
    }
  }
  function flick(c,w,h,d,u,k){
    const frame=snapshot(c,w,h);
    if(!frame)return;
    const strength=k*smooth((1-u)/.24),width=d*.205;
    // Slide the fold across the image on a slant. Clip a reflected strip
    // to the moving edge, with shadow on one side and bright paper on top.
    const x=w+width*.92-(w+2.2*width)*(.46*u+.54*ease(u));
    const tilt=.19*d/h;
    c.transform(1,0,tilt,1,x-tilt*h/2,0);
    c.fillStyle=ramp(c.createLinearGradient(-width,0,width*.13,0),
      [[0,'#140d1800'],[.78,'#0d08215e'],[1,'#0f0b21cf']]);
    c.globalAlpha=.76*strength;c.fillRect(-width,0,1.13*width,h);
    c.save();
    try{
      c.beginPath();c.rect(0,0,width,h);c.clip();
      c.transform(-.62,0,tilt*.62,1,(x-tilt*h/2)*.62,0);
      c.globalAlpha=.86*strength;c.drawImage(frame,0,0);
    }finally{c.restore();}
    c.fillStyle=ramp(c.createLinearGradient(0,0,width,0),[
      [0,'#ffe6beec'],[.028,'#fffffeff'],[.10,'#ffefd7e3'],[.56,'#ffecd786'],
      [.84,'#edeaf823'],[1,'#ffffff00']
    ]);
    c.globalAlpha=strength;c.fillRect(0,0,width,h);
  }
  function pulse(c,w,h,d,u,k){
    const frame=snapshot(c,w,h);
    if(!frame)return;
    c.translate(w/2,h*.475);
    // Refraction is local to each moving annulus. The center and the rest
    // of the original shot stay sharp even while the ripples overlap.
    for(let i=0;i<3;i++){
      const delay=[0,.111,.227][i]/.8,p=(u-delay)/(1-delay);
      if(p<0)continue;
      const r=d*(.033+.75*(1-(1-p)**1.6)),width=d*(.03+p*.027);
      const strength=k*(1-i*.18)*(1-smooth((p-.12)/.88));
      const z=1+strength*.069;
      c.save();
      try{
        c.beginPath();c.arc(0,0,r+width,0,tau);
        c.moveTo(r-width,0);c.arc(0,0,r-width,0,tau,true);
        c.clip('evenodd');
        c.globalAlpha=strength;
        c.drawImage(frame,-w*z/2,-h*.475*z,w*z,h*z);
      }finally{c.restore();}
      c.globalCompositeOperation='screen';
      ring(c,0,0,r,width*1.6,'#9486ff',strength*.18);
      ring(c,0,0,r+width*.76,d*.004,'#bdefff',strength*.79);
      ring(c,0,0,r-width*.89,d*.002,'#ffcfff',strength*.71);
      c.globalCompositeOperation='source-over';
    }
  }
  const styles=[
    ['hit','冲击推镜','镜头猛推一下，迅速回稳。','#ffab73',.52,hit],
    ['sweep','掠光','一道冷光从左往右扫过。','#70ead7',.60,sweep],
    ['click','快门','取景框一收，锁住重点。','#9acfff',.58,click],
    ['pop','气泡','小气泡从画面中央弹开。','#ff99c3',.76,pop],
    ['flick','翻页','亮边和倒影从右向左翻过。','#ffdb91',.54,flick],
    ['pulse','回声波纹','三圈波纹依次向外扩散。','#c4acff',.80,pulse]
  ];
  const effects=styles.map(([id,label,desc,color])=>({id,label,desc,color}));
  const modes=new Map(styles.map(([id,,,,length,paint])=>[id,{length,paint}]));
  function render(ctx,elapsed,map,marks){
    if(!Array.isArray(marks)||!marks.length||!Number.isFinite(elapsed)||!map?.outputAt)return;
    const {width:w,height:h}=ctx.canvas;
    const d=Math.min(w,h);
    if(!d)return;
    const active=[];
    let load=0;
    for(const mark of marks){
      const m=modes.get(mark?.kind);
      if(!m||!Number.isFinite(mark.t)||mark.t<0||mark.t>map.duration||
         !Number.isFinite(mark.power)||mark.power<=0)continue;
      const delta=elapsed-map.outputAt(mark.t);
      if(!(delta>=-1e-8&&delta<m.length))continue;
      const u=Math.max(0,delta/m.length),power=Math.min(1,mark.power/100);
      load+=power*smooth((1-u)/.4);
      active.push({paint:m.paint,u,power});
    }
    // Taper the older layers out of the shared budget as they fade.
    const scale=Math.min(1,1.48/load);
    for(const {paint,u,power} of active){
      ctx.save();
      try{
        ctx.resetTransform();ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
        if('filter' in ctx)ctx.filter='none';
        paint(ctx,w,h,d,u,power*scale);
      }finally{ctx.restore();}
    }
  }
  return {effects,render};
})();
