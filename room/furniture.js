(function () {
  'use strict';

  const mix = (a,b,t) => a+(b-a)*t;
  function ease(value, min=0, max=1) {
    const t = Math.max(0,Math.min(1,(value-min)/(max-min)));
    return t*t*(3-2*t);
  }
  function approach(value, target, by) {
    return value < target ? Math.min(value+by,target) : Math.max(value-by,target);
  }

  // Only the visible device needs a lit display. Paint the glass when it wakes
  // or receives a keystroke and share its texture among the three surfaces.
  function panel(gl,width,height,paint) {
    const texture = gl.createTexture(), canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    function update(...args) {
      ctx.save();
      paint(ctx,...args);
      ctx.restore();
      const flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,flip);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindTexture(gl.TEXTURE_2D,null);
    }
    return { update, options: {mapMask:1,maps:[texture],roughness:.19} };
  }

  function wallpaper(ctx,tablet,quote) {
    const date = new Date();
    const gradient = ctx.createLinearGradient(0,0,520,480);
    const colors = tablet ? ['#323265','#457ebf','#7ae4ec','#ecfaf1'] : ['#23183d','#9c4a72','#fd8867','#ffeac2'];
    colors.forEach((color,i) => gradient.addColorStop(i/3,color));
    ctx.fillStyle = gradient;
    ctx.fillRect(0,0,768,512);
    for (let i=0;i<7;i++) {
      ctx.fillStyle = tablet ? '#1517474a' : '#14103257';
      ctx.beginPath(); ctx.moveTo(0,238+i*38);
      ctx.bezierCurveTo(340,136+i*48,424,530-i*7,768,180+i*39);
      ctx.lineTo(768,512); ctx.lineTo(0,512); ctx.fill();
    }
    ctx.textAlign = 'center';
    if (quote) {
      ctx.fillStyle='#131321e0';
      ctx.beginPath(); ctx.roundRect(53,101,662,298,20); ctx.fill();
      ['#fe775e','#fbd64a','#57ce65'].forEach((color,i)=>{
        ctx.fillStyle=color;
        ctx.beginPath(); ctx.arc(85+26*i,132,8,0,Math.PI*2); ctx.fill();
      });
      ctx.fillStyle='#efedf7'; ctx.font='bold 51px monospace';
      ctx.fillText(quote,384,271,592);
    } else {
      ctx.fillStyle='#fff';
      ctx.font='500 26px system-ui';
      ctx.fillText(date.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'}),384,116);
      ctx.font='500 108px system-ui';
      ctx.fillText(date.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}).split(' ')[0],384,211);
    }
    if (tablet) {
      ctx.fillStyle='#fafafa'; ctx.fillRect(307,492,154,6);
    } else {
      ctx.fillStyle='#0b0a12'; ctx.beginPath(); ctx.roundRect(344,-8,80,24,8); ctx.fill();
      ctx.fillStyle='#211e34'; ctx.beginPath(); ctx.arc(384,6,6,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#7a8398'; ctx.beginPath(); ctx.arc(385,4,2,0,Math.PI*2); ctx.fill();
    }
  }

  function keycaps(ctx) {
    ctx.fillStyle='#111116'; ctx.fillRect(0,0,768,312);
    const lettering=['1234567890−=','QWERTYUIOP[]','ASDFGHJKL;\'','ZXCVBNM,./'];
    for (let i=0;i<6;i++) for (let j=0;j<14;j++) {
      if (i===5 && j>4 && j<10) continue;
      const x=j*54+7, y=i*51+4;
      ctx.fillStyle='#35353c';
      ctx.beginPath(); ctx.roundRect(x,y,i===5 && j===4 ? 319 : 49,46,7); ctx.fill();
      ctx.font='500 18px system-ui'; ctx.fillStyle='#fff';
      ctx.fillText(lettering[i-1]?.[j-1] || '·',x+16,y+28);
    }
  }

  window.RoomFurniture = function (api) {
    const { gl, box, meshes, desk, place, nodeMatrix, multiply } = api;
    const translate = (x,y,z) => nodeMatrix({translation:[x,y,z]});
    function rotate(axis,angle) {
      const r = angle*Math.PI/360;
      const rotation=[0,0,0,Math.cos(r)]; rotation[axis]=Math.sin(r);
      return nodeMatrix({rotation});
    }
    const chain = (...matrices) => matrices.reduce(multiply);
    const named = name => meshes.filter(m=>m.name===name);
    const extract = (sources,test) => sources.map(m=>api.split(m,test)).filter(Boolean);
    const chair = named('Atelier | Chair');
    const swivel = [...extract(chair,([,y])=>y>.363), ...named('Atelier | Suspension')];
    const footprint = api.config.obstacles.find(o=>o.name==='Chair');
    const chairEdge = footprint.maxZ;
    let pulled = false, pull = 0;
    function resetChair() { pulled=false; }
    function useChair() {
      const {x,z}=api.camera;
      const close=x>footprint.minX-.10 && x<footprint.maxX+.10 && z<chairEdge+.315;
      if (pulled || close) { resetChair(); api.sit('chair'); }
      else pulled=true;
    }
    function roll(next) {
      pull=next;
      const t=ease(pull), rotation=api.rotationY(-52*ease(pull,.18,1),[0,0,0]);
      const travel=translate(0,0,.21*t);
      for (const mesh of chair) place(mesh,travel);
      const pose=chain(travel,translate(2.96,0,-3.06),rotation,translate(-2.96,0,3.06));
      for (const mesh of swivel) place(mesh,pose);
      footprint.maxZ=chairEdge+.21*t;
    }

    // The original cabinet sits 32 mm behind the end of the mirror.
    // Centre it in the open bay with 18 mm clearance for the runners.
    const cabinet = named('Walnut | Project trays'), shift=.05;
    const drawers=[];
    function drawer(z,bottom,top,front,back) {
      const parts=extract(cabinet,([,y,w],a,b,c) =>
        y>bottom && y<top && Math.abs(w-z)<.172 &&
        [a,b,c].every(p=>p[1]>bottom && p[1]<top && Math.abs(p[2]-z)<.172));
      drawers.push({z,bottom,top,front,back,parts,progress:0});
    }
    // The three pale ply trays already include coiled leads, boards and tools.
    for (let i=0;i<3;i++) drawer(-1.536,.717+i*.112,.812+i*.112,4.058,4.422);
    drawer(-1.914,.7161,.889,4.045,4.135);
    drawer(-1.914,.891,1.066,4.045,4.135);
    for (const mesh of cabinet) place(mesh,translate(0,0,shift));
    for (let i=3;i<5;i++) {
      // Reuse the textured organisers behind both deep graphite fronts.
      const d=drawers[i];
      d.inset=translate(.05,d.bottom-.644-(i-3)*.112,-.378);
      d.parts.push(box('Drawer base',[4.296,d.bottom+.04,d.z],[.322,.072,.328],[.052,.041,.032]));
      d.contents=drawers[i-3].parts.map(m=>api.subset(m,m.geometry.index));
      d.parts.push(box('Drawer back',[4.458,d.bottom+.073,d.z],[.014,.14,.328],[.074,.06,.05]));
      for (const side of [-1,1]) d.parts.push(box('Drawer side',[4.296,d.bottom+.074,d.z+side*.165],
        [.322,.142,.009],[.052,.041,.032]));
    }
    function slide(d,next) {
      d.progress=next;
      d.x=-.269*ease(next);
      const shiftDrawer=translate(d.x,0,shift);
      for (const mesh of d.parts) place(mesh,shiftDrawer);
      if (d.contents) for (const m of d.contents) place(m,multiply(shiftDrawer,d.inset));
    }
    let opened=null;
    function useDrawer(d) {
      if (opened===d) { opened=null; return; }
      // The totes on the entrance door obstruct the right pair of runners.
      // Stow them first. Never move the visitor to make room for the door.
      if (d.z>-1.7 && api.doors.state.open) {
        if (!api.canSwing(0)) return;
        if (!api.toggleDoor('door') || api.doors.state.open) return;
      }
      opened=d;
    }
    function resetDrawers() {
      opened=null;
      for (const d of drawers) if (d.progress) slide(d,0);
    }
    drawers.forEach(d=>slide(d,0));

    const desktop=named('Workbench | Desktop kit');
    const board=[...named('Keyboard keys'), ...named('Keyboard base')];
    const screen=panel(gl,768,512,wallpaper), keys=panel(gl,768,312,keycaps);
    let keysPainted=false;
    const carbon=[.008,.008,.01], white=[1,1,1];
    const devices = [
      {id:'laptop',x:2.174,width:.351,depth:.242,thickness:.020,tint:[.15,.155,.15]},
      {id:'notebook',x:2.216,width:.308,depth:.219,thickness:.017,tint:[.62,.61,.59]},
      {id:'ipad',x:2.253,width:.252,depth:.182,thickness:.009,tablet:true}
    ];
    const backlight={...screen.options,unlit:true,cutoff:.5};
    for (const d of devices) {
      const {width:w,depth:h,thickness:t,x}=d;
      d.y=1.012+w/2;
      d.parts=extract(desktop,(_,a,b,c)=>[a,b,c].every(([u,y])=>Math.abs(u-x)<=t/2+.003 && y>1.0119));
      // The source model put the ports along the long edge. Move them to
      // the short edge so they sit beside the keys when the lid is open.
      if (!d.tablet) {
        d.ports=extract(d.parts,([u,,z],a,b,c)=>Math.abs(u-x)<.004 && z>-3.922+h/2-.001 &&
          [a,b,c].every(p=>Math.abs(p[0]-x)<.004));
        d.portPose=chain(translate(x,d.y+w/2,-3.922),rotate(0,-90),translate(-x,-1.14,3.922-h/2));
      }
      d.display=box('Device display',[0,h/2,0],[w-.018,h-.02,.0003],white,backlight);
      d.bezel=box('Device bezel',[0,h/2,-.001],[w-.004,h-.004,.0016],carbon,{roughness:.19});
      if (d.tablet) {
        d.stand=box('Tablet folio',[0,0,-.044],[.183,.002,.088],carbon,{roughness:.72});
      } else {
        d.lid=box('Laptop lid',[0,h/2,-.0035],[w,h,.0034],d.tint,{metallic:.58,roughness:.3});
        d.keys=box('Laptop keys',[0,0,0],[w-.054,h*.47,.0009],white,keys.options);
        d.pad=box('Laptop trackpad',[0,.0003,h*.255],[w*.448,.001,h*.39],d.tint,{metallic:.23});
        d.seam=box('Trackpad inset',[0,.0002,h*.255],[w*.456,.0009,h*.397],carbon);
        d.barrel=box('Display hinge',[0,0,-h/2],[w*.92,.004,.006],carbon);
      }
      d.progress=0;
      d.fittings=[d.lid,d.keys,d.pad,d.display,d.bezel,d.seam,d.barrel,d.stand].filter(Boolean);
      for (const part of d.fittings) part.hidden=true;
    }
    let selected=null, desired=null, previousHeight=NaN, greeting=-1, typed=0, painted='';
    const lines=['Hello, world.', 'I’m Isaac.', 'Welcome in.'];
    function type() {
      if (!desired || desired.tablet) desired=devices[0];
      greeting=(greeting+1)%lines.length; typed=0;
    }
    function select(d) {
      desired=desired===d ? null : d;
      greeting=-1;
    }
    function deploy(d,p) {
      d.progress=p;
      const {depth:h,thickness:t,tablet}=d;
      if (p && !tablet && !keysPainted) {
        keys.update();
        keysPainted=true;
      }
      for (const part of d.fittings) part.hidden=p===0;
      if (!p) {
        const offset=translate(0,desk.height-desk.initial,0);
        for (const part of d.parts) place(part,offset);
        if (d.ports) for (const part of d.ports) place(part,multiply(offset,d.portPose));
        return;
      }
      // Lift over the rack, clear its neighbours, turn parallel to the mat,
      // then open around the physical hinge. Reverse the same path on return.
      const travel=ease(p,.265,.692), laid=ease(p,.65,.71), lid=ease(p,.71,1);
      const x=mix(d.x,2.997,travel), z=mix(-3.922,-3.626,ease(p,.046,.28));
      const height=d.y-desk.initial+.082*ease(p,0,.105);
      const y=desk.height+mix(height,.014+t/2,ease(p,.436,.71));
      const pose=chain(translate(x,y,z),rotate(2,90*(1-travel)));
      const thickness=tablet ? t : t-.006;
      const hinge=chain(pose,translate(0,0,h/2),rotate(0,47*lid),translate(0,0,-h/2));
      const root=tablet ? hinge : pose;
      const body=chain(root,translate(0,(thickness-t)/2,0),rotate(2,-90),
        nodeMatrix({scale:[thickness/t,1,1]}),translate(-d.x,-d.y,3.922));
      for (const part of d.parts) place(part,body);
      if (d.ports) for (const part of d.ports) place(part,multiply(body,d.portPose));
      const deck=multiply(root,translate(0,thickness-t/2,0));
      if (tablet) {
        // A folding folio supports the glass. Solve its angle against the mat
        // rather than allowing the foot to dip through as the display lifts.
        const mount=translate(0,-.0055,h/2-.088);
        const pivot=chain(hinge,mount);
        const drop=pivot[13]-desk.height-.014;
        const tilt=-Math.asin(Math.max(0,Math.min(1,drop/.088)))*180/Math.PI;
        place(d.stand,chain(translate(pivot[12],pivot[13],pivot[14]),rotate(0,tilt)));
        d.stand.hidden=!lid;
      } else {
        place(d.barrel,deck);
        place(d.seam,deck);
        place(d.keys,chain(deck,translate(0,.0006,-h*.222),rotate(0,-90)));
        place(d.pad,deck);
      }
      const face=tablet ? chain(deck,translate(0,.002,h/2),rotate(0,-90)) :
        chain(deck,translate(0,.0016,-h/2),rotate(0,90-109*lid));
      if (d.lid) place(d.lid,face);
      place(d.bezel,face);
      place(d.display,face);
      d.display.hidden=tablet ? !laid : lid<.11;
    }

    function step(dt,reduced) {
      let moving=false;
      if (+pulled!==pull) {
        roll(approach(pull,+pulled,reduced?1:dt/.62));
        moving=true;
      }
      if (api.doors.state.offset>0 && opened) resetDrawers();
      for (const d of drawers) {
        const target=+(d===opened && !api.doors.moving);
        if (target===d.progress) continue;
        slide(d,approach(d.progress,target,reduced?1:dt/.44));
        moving=true;
      }
      const heightChanged=desk.height!==previousHeight;
      previousHeight=desk.height;
      if (!selected) selected=desired;
      if (selected) {
        const target=+(selected===desired);
        if (selected.progress!==target) {
          deploy(selected,approach(selected.progress,target,reduced?1:dt/1.06));
          moving=true;
        }
        if (!selected.progress) {
          selected=desired;
          if (selected && reduced) deploy(selected,1);
        }
      }
      if (heightChanged) for (const d of devices) deploy(d,d.progress);
      if (moving || heightChanged) {
        const offset=translate(0,desk.height-desk.initial,-.216*ease(selected?.progress || 0,0,.51));
        for (const mesh of board) place(mesh,offset);
      }
      if (selected) {
        let text='';
        if (greeting>=0 && selected===desired && selected.progress===1) {
          const line=lines[greeting];
          typed=reduced ? line.length : Math.min(line.length,typed+dt*18);
          text=line.slice(0,Math.floor(typed))+'▏';
          moving ||= typed<line.length;
        }
        const stamp=selected.id+Math.floor(Date.now()/60000)+text;
        if (painted!==stamp) {
          painted=stamp;
          screen.update(selected.tablet,text);
          moving=true;
        }
      }
      return moving;
    }

    function targets() {
      const items=[];
      function add(id,min,max,act) { items.push({id,min,max,act}); }
      if (api.seated()!=='chair') {
        const z=-3.06+.21*ease(pull);
        add('chair',[2.65,.36,z-.24],[3.27,1.105,z+.33],useChair);
      }
      if (!api.doors.moving && !api.doors.state.right) drawers.forEach((d,i)=>{
        add('drawer-'+(i+1),[d.front+d.x,d.bottom,d.z+shift-.17],[d.back+d.x,d.top,d.z+shift+.17],
          ()=>useDrawer(d));
      });
      for (const d of devices) {
        if (d.progress) {
          for (const part of [d.display,...d.parts]) if (!part.hidden) add(d.id,part.bounds.min,part.bounds.max,()=>select(d));
        } else {
          const h=desk.height;
          const lo=d.x-(d.tablet ? .018 : .021), hi=d.x+(d.tablet ? .032 : .021);
          add(d.id,[lo,h+.014,-3.922-d.depth/2],[hi,h+.014+d.width,-3.922+d.depth/2],()=>select(d));
        }
      }
      for (const mesh of board) add('keyboard',mesh.bounds.min,mesh.bounds.max,type);
      if (selected && !selected.tablet && selected.progress===1) {
        const m=selected.keys;
        add('keyboard',m.bounds.min,m.bounds.max,type);
      }
      return items;
    }
    return { step,targets,resetChair,resetDrawers,travel:()=>.21*ease(pull),
      state:()=>({chair:pull,drawers:drawers.map(d=>d.progress),device:selected?.id||null,progress:selected?.progress||0,
        greeting:greeting>=0?lines[greeting].slice(0,Math.floor(typed)):null}) };
  };
}());
