(function () {
  'use strict';
  const clamp = x => Math.min(1,Math.max(0,x));
  const smooth = x => clamp(x)**2*(3-2*clamp(x));
  // Use wall-clock time only. The window is an artistic light source and
  // never requests the visitor's position or the owner's local weather.
  function sky(hour) {
    const daylight = smooth((hour-5.5)/3)*smooth((20.5-hour)/3.25);
    const sun = Math.max(0,Math.sin((hour-6)*Math.PI/14));
    return { daylight: .045+.955*daylight, lamps:.62+.22*(1-daylight), bathroom:.76+.21*daylight,
      warmth:.36+.50*(1-sun), slope:.29+.55*sun, drift:.23+.52*smooth((hour-7)/12) };
  }
  function month(date) {
    const y=date.getFullYear(), m=date.getMonth();
    return { name: date.toLocaleDateString('en-US',{month:'long', year:'numeric'}),
      start:(new Date(y,m,1).getDay()+6)%7, count:new Date(y,m+1,0).getDate(), today:date.getDate() };
  }
  function calendar(gl, meshes) {
    const plate = meshes.find(m => m.name === 'Calendar black backing');
    const print = meshes.find(m => m.name === 'Calendar lettering');
    if (!plate || !print) return () => {};
    print.hidden = true;
    plate.fillMode = 51;
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
    canvas.width=1024; canvas.height=864;
    const texture=gl.createTexture();
    plate.material = { ...plate.material, maps:[texture],mapMask:0 };
    let previous;
    return date => {
      if (date.toDateString()===previous) return;
      previous=date.toDateString();
      const {name,start,count,today}=month(date);
      ctx.fillStyle='#211f1d';ctx.fillRect(0,0,1024,864);
      ctx.fillStyle='#eee8de';ctx.textAlign='left';ctx.font='500 55px Georgia';
      ctx.fillText(name,58,87);
      ctx.fillStyle='#756e62';ctx.fillRect(56,122,912,2);
      const x=i=>112+133*(i%7);
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='500 30px system-ui';
      ctx.fillStyle='#c3b7a7';
      [...'MTWTFSS'].forEach((d,i)=>ctx.fillText(d,x(i),179));
      const row=596/Math.ceil((count+start)/7);
      ctx.font='400 62px system-ui';
      for(let d=1;d<=count;d++){
        const i=start+d-1, y=230+row*(Math.floor(i/7)+.5);
        if (d===today) {
          ctx.fillStyle='#e5b786';ctx.beginPath();ctx.arc(x(i),y,46,0,Math.PI*2);ctx.fill();
        }
        ctx.fillStyle=d===today?'#1a110d':'#faf5eb';ctx.fillText(String(d),x(i),y-1);
      }
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindTexture(gl.TEXTURE_2D,null);
    };
  }

  // Gently filtered wind only after an explicit window gesture. No sound
  // on first load or when a different tab owns the foreground.
  function breeze() {
    let ctx, gain;
    return (open) => {
      if (!window.AudioContext || (!open && !ctx)) return;
      try {
        if (!ctx) {
          ctx=new AudioContext();
          const buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate);
          const data=buffer.getChannelData(0);
          let low=0;
          for(let i=0;i<data.length;i++) {
            low=.93*low+.07*(Math.random()*2-1);
            data[i]=low*(.75-.22*Math.cos(i/data.length*4*Math.PI));
          }
          const source=ctx.createBufferSource();
          source.buffer=buffer;source.loop=true;
          const filter=ctx.createBiquadFilter();filter.type='lowpass'; filter.frequency.value=910;
          gain=ctx.createGain(); gain.gain.value=0;
          source.connect(filter).connect(gain).connect(ctx.destination);
          source.start();
        }
        if (open) ctx.resume().catch(()=>{});
        gain.gain.setTargetAtTime(open ? .085 : 0,ctx.currentTime,.22);
        if (!open) {
          const previous=ctx;
          ctx=null;
          setTimeout(()=>previous.close().catch(()=>{}),1100);
        }
      } catch (_) { /* Private browsing may reject audio. */ }
    };
  }

  // A single batch of backlit particles within the open pane's beam.
  // Seed the positions so they stay put during a resize or mirror capture.
  function dust(api) {
    const positions=[], seeds=[], indices=[];
    for (let i=0; i<80; i++) {
      const x=.51+1.71*((i*.618034)%1);
      positions.push(x,1.41+.75*((i*.367879)%1),-1.65-.39*((i*.141593)%1));
      seeds.push(i*.31, .5+(i*.23)%1, 1);
      indices.push(i);
    }
    const cloud=api.geometry('Window | Sunlit air',positions,seeds,indices,[1,.92,.81,.25],{unlit:true});
    cloud.fillMode=54;
    cloud.hidden=true;
    // Bound the entire possible range of sun angles for view culling.
    cloud.center=[1.35,1.1,-2.36];
    cloud.cullRadius=1.94;
    return cloud;
  }

  function atmosphere(api) {
    const { gl, camera, desk, meshes, place, rotationY, multiply, nodeMatrix, box, lighting } = api;
    const slide = (x,y,z) => nodeMatrix({translation:[x,y,z]});
    const pivot = (deg,x,z) => multiply(rotationY(deg,[x,0,z]),slide(-x,0,-z));
    const drawCalendar=calendar(gl,meshes);
    const wind=breeze(), cloud=dust(api);
    let date, clock, fanTime=0, phase=0;
    const value = { blinds:0, window:0, fan:0, bedside:1, shelf:1, panel:1, corner:1, vanity:1 };
    const goal = {...value};
    const lights=['bedside','shelf','panel','corner','vanity'];
    function reset() { for (const name of lights) goal[name]=1; }
    function refresh() {
      date=new Date();
      clock=sky(date.getHours()+date.getMinutes()/60);
      if (lighting.preset==='auto') {
        Object.assign(lighting,clock);
        window.dispatchEvent(new CustomEvent('lighting:state',{detail:{...lighting}}));
      }
      drawCalendar(date);
      api.invalidate();
    }
    refresh();
    const timer=setInterval(()=>{ if (!document.hidden) refresh(); },60000);
    window.addEventListener('pagehide',e=>{if (!e.persisted) clearInterval(timer);wind(false);});
    document.addEventListener('visibilitychange',()=>{
      if (!document.hidden) refresh();
      else wind(false);
    });
    for (const mesh of meshes) {
      if (mesh.name==='Plants' && /leaf/i.test(mesh.materialName)) mesh.fillMode=52;
      if (mesh.name==='Circular video panel diffuser') mesh.switch='panel';
      if (mesh.name==='Walnut | Bedside') mesh.switch='bedside';
      if (mesh.name==='Walnut | Corner light') mesh.switch='corner';
      if (mesh.name==='Walnut | Slats and shelf light' || mesh.name==='Desk accessories') mesh.switch='shelf';
      if (mesh.name==='Bath | Vanity light') mesh.switch='vanity';
    }
    // The original louvres were joined into a single mesh. Each group of
    // thirty vertices is a vertical blade pivoting on the head rail.
    const blinds=meshes.find(m=>m.name==='Window blinds');
    const blades=[];
    if (blinds) {
      const {index}=blinds.geometry;
      for(let i=0;i<16;i++){
        const indices=[];
        for(let k=0;k<index.length;k+=3){
          if(Math.floor(index[k]/30)===i) indices.push(index[k],index[k+1],index[k+2]);
        }
        const mesh=api.subset(blinds,indices);
        const z=mesh.center[2];
        blades.push({mesh,z});
      }
      blinds.hidden=true;
    }
    const reveal=box('Window | Distant trees',[-.134,1.55,-1.54],[.004,1.5,1.235],[1,1,1]);
    reveal.fillMode=53;
    const sash=[];
    const trim=[.59,.56,.50];
    for (const z of [-1.543,-2.073]) sash.push(box('Window | Sash',[-.048,1.55,z],[.027,1.37,.032],trim));
    for (const y of [.879,2.22]) sash.push(box('Window | Rail',[-.048,y,-1.807],[.027,.025,.56],trim));
    sash.push(box('Window | Latch',[-.021,1.689,-1.551],[.032,.139,.022],[.19,.16,.115],{metallic:.69}));
    box('Window | Fixed rail',[-.092,1.55,-1.543],[.015,1.37,.029],trim);
    const fan=meshes.find(m=>m.name==='Bladeless fan oval');
    const angles = () => lighting.preset==='auto'?clock:{slope:lighting.preset==='warm' ? .38 : .69,drift:.60};
    function toggle(id) {
      goal[id]=1-goal[id];
      if (id==='window') wind(goal.window);
      if (id==='blinds' && !goal.blinds && goal.window) { goal.window=0; wind(false); }
    }
    function targets() {
      const t=[];
      const add=(id,min,max)=>t.push({id,min,max,act:()=>toggle(id)});
      const h=desk.height-.998;
      add('bedside',[1.738,.773,-3.974],[1.974,1.027,-3.728]);
      add('shelf',[2.17,1.955,-4.18],[3.826,2.109,-3.93]);
      add('panel',[3.56,1.72+h,-3.84],[4.09,2.26+h,-3.79]);
      // Keep the slim bar separate from its foot. One large box would
      // intercept taps on the small wall figures beside the passage.
      add('corner',[3.94,.168,-4.006],[4.003,1.624,-3.963]);
      add('corner',[3.905,.002,-4.054],[4.053,.177,-3.906]);
      if (camera.x>4.8) add('vanity',[6.8,1.88,-4.56],[7.04,2.106,-3.695]);
      if (camera.x<3) {
        add('blinds',[-.015,.873,-2.108+.526*value.blinds],[.065,2.235,-.954]);
        if(goal.blinds) add('window',[-.105,.86,-2.10],[.025,2.224,-1.59]);
        add('fan',[.67,.034,-1.22],[.965,.89,-1.05]);
      }
      return t;
    }
    function step(dt,reduced) {
      let moving=false;
      for(const key in goal) {
        if (value[key]===goal[key]) continue;
        const rate=key==='blinds' ? .99 : key==='window' ? .69 : .32;
        value[key]+=Math.sign(goal[key]-value[key])*Math.min(Math.abs(goal[key]-value[key]),reduced?1:dt/rate);
        moving=true;
        if(key==='blinds') {
          const p=value.blinds;
          for (const {mesh,z} of blades) {
            const angle=-37*smooth(p*2.6);
            place(mesh,multiply(slide(0,0,(-.982-z)*.493*smooth((p-.22)/.78)),pivot(angle,.02,z)));
          }
        }
        if(key==='window') for(const mesh of sash) place(mesh,slide(0,0,.487*smooth(value.window)));
      }
      if(fan && (value.fan || fanTime)) {
        fanTime=value.fan&&!reduced?fanTime+dt:0;
        place(fan,pivot(reduced?0:33*Math.sin(fanTime*1.16)*value.fan,.815,-1.14));
      }
      const visibleWind=camera.x<4 && (value.fan || value.window) && !reduced && !document.querySelector('dialog[open]');
      cloud.hidden= !visibleWind || !value.window || lighting.daylight<.15;
      if(visibleWind) phase+=dt;
      return !!(visibleWind || moving);
    }
    function state() {return {...value,phase, ...angles(), date:date.toDateString()};}
    return { state, targets, step, reset, refresh, lights:value };
  }
  atmosphere.sky=sky;
  atmosphere.month=month;
  if (typeof window!=='undefined') window.RoomAtmosphere=atmosphere;
  if (typeof module!=='undefined'&&module.exports) module.exports={sky,month};
}());

// All lighting calculations here use metres in the same frame as the room.
// The beam's footprint follows the aperture and direction, never the camera.
if (typeof window !== 'undefined') window.ROOM_AIR_GLSL = `
  uniform vec4 uSun, uFixtures;
  uniform float uAdapt;
  float r2(vec2 a) {return dot(a,a);}
  float beam(vec3 p,vec3 n) {
    float dist = p.x-.02;
    vec2 ray = vec2(uSun.x,uSun.y);
    vec2 hit = p.yz+dist*ray;
    float blur = .003+.008*max(0.,dist);
    vec2 extent = vec2(.66,.548)-abs(hit-vec2(1.544,-1.535));
    float aperture = smoothstep(-blur,blur,min(extent.x,extent.y));
    aperture *= smoothstep(.011,.034+blur,abs(hit.y+1.54));
    // The printer and its upper spools shadow the bottom half of the pane.
    vec2 shelf = p.yz+(dist-.348)*ray;
    float spool = (1.-smoothstep(1.22,1.245,shelf.x))*(1.-smoothstep(.173,.19,abs(shelf.y+1.733)));
    float cabinet = (1.-smoothstep(.83,.857,shelf.x))*(1.-smoothstep(.355,.394,abs(shelf.y+1.607)));
    aperture *= 1.-max(spool,cabinet)*smoothstep(.38,.41,p.x);
    float open = uSun.z;
    float gap = mix(.0724,.0367,open);
    float slat = abs(fract((hit.y+.986)/gap+.5)-.5);
    float louvre = smoothstep(.195,.42,slat);
    louvre = mix(louvre,.41,smoothstep(.004,.022,max(fwidth(hit.y),blur)));
    float uncovered = 1.-smoothstep(-2.12+.55*open-blur,-2.12+.55*open+blur,hit.y);
    float side = max(0.,dot(n,normalize(vec3(-1.,ray))));
    return aperture * mix(.1+.74*louvre,1.,uncovered) * side * smoothstep(.38,.495,p.x);
  }
  vec3 horizon(vec3 ray) {
    vec2 p = ray.zy/max(.24,-ray.x);
    // Diffused canopy and a distant tree line behind privacy glass. A
    // direction, rather than window UVs, keeps the skyline at infinity.
    vec3 a = texture(uInteriorTexture,p*.17+.37,1.8).rgb;
    vec3 b = texture(uInteriorTexture,p*.51,2.2).rgb;
    float edge = p.y+.18+.062*sin(7.*p.x)+.14*sin(p.x*3.7);
    float leaf = a.b*.55+a.r*.27+b.g*.18;
    float canopy = 1.-smoothstep(-.04,.08,edge+.37*(leaf-.5));
    vec3 trees = mix(vec3(.072,.108,.065),vec3(.46,.57,.253),smoothstep(.28,.75,leaf));
    vec3 sky = mix(vec3(1.7,1.71,1.65),vec3(.42,.73,1.2),smoothstep(.0,.55,p.y));
    sky = mix(sky,vec3(1.65,.78,.36),uRoomLight.w*(1.-smoothstep(.0,.51,abs(p.y-.03))));
    float day = smoothstep(.07,.91,uRoomLight.x);
    vec3 outside = mix(vec3(.009,.023,.053),sky,day);
    return mix(outside,trees*(.025+day),canopy) * (1.+uSun.w*.22);
  }
  vec3 practicals(vec3 lit,vec3 p) {
    // Remove the part of the baked indirect fill supplied by each switched
    // fixture, retaining sky light and the bounce from neighbouring fixtures.
    float bed = exp(-2.45*dot(p-vec3(1.85,.966,-3.85),p-vec3(1.85,.966,-3.85)));
    vec3 key = p-vec3(3.74,uDeskHeight+.88,-3.74);
    float softbox = exp(-1.09*dot(key,key));
    float tape = exp(-r2(vec2(p.y-2.04,p.z+4.104))*7.2)*(1.-smoothstep(.71,.97,abs(p.x-3.)));
    float bar = exp(-5.*r2(p.xz-vec2(3.973,-3.97)));
    float loss = dot(1.-uFixtures,vec4(.87*bed,.89*tape,.69*softbox,.80*bar));
    return lit*exp(-1.94*loss*vec3(1.,.87,.67));
  }
`;
