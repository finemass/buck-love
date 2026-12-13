/* A responsive stage built exclusively from the app's original 2560 × 1504 room.
   Work in source pixels. Never stretch, mirror or redraw either amplifier. */
(() => {
  const room = document.querySelector('.room');
  const photo = room.querySelector('img');
  const canvas = room.querySelector('canvas');
  const ctx = canvas.getContext('2d', {alpha:false});
  const surface = document.createElement('canvas');
  const plane = surface.getContext('2d', {alpha:false});
  const strip = document.createElement('canvas');
  const brush = strip.getContext('2d');
  const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
  const mix = (x,y,t) => x+(y-x)*t;

  // Add whole acoustic slats. Cuts follow the two recessed black channels.
  function wall(x0,x1) {
    const runs = Math.round((x1-x0)/98);
    const stock = [1133,1329,1231,1133,1231,1329,1133,1329,1231,1329,1133,1231,1133,1329,1231,1133];
    const edges = i => Math.round(mix(x0,x1,i/runs));
    for(let i=0;i<runs;++i){
      const x=edges(i),w=edges(i+1)-x;
      const sx=stock[i%stock.length];
      const reverse = (i%4===1 || i%5===2);
      // Only the middle board is visible all the way down to its lower lip.
      plane.drawImage(photo,1231,0,98,877,x,0,w,877);
      strip.width=w;strip.height=746;
      brush.save();
      if(reverse){brush.translate(w,0);brush.scale(-1,1)}
      const top=(i*29)%76;
      brush.drawImage(photo,sx,top,98,746-top,0,0,w,746);
      brush.restore();
      const fade=brush.createLinearGradient(0,576,0,746);
      fade.addColorStop(0,'black');fade.addColorStop(1,'transparent');
      brush.globalCompositeOperation='destination-in';
      brush.fillStyle=fade;brush.fillRect(0,0,w,746);
      plane.drawImage(strip,x,0);
    }
  }
  // Keep the horizontal trim, plaster and baseboard at their source elevations.
  function molding(x0,x1) {
    const n=Math.max(3,Math.round((x1-x0)/215)|1);
    const edge=i=>Math.round(mix(x0,x1,i/n));
    for(let i=0;i<n;i++){
      const w=edge(i+1)-edge(i);
      plane.save();
      plane.translate(i%2?edge(i+1):edge(i),0);
      if(i%2)plane.scale(-1,1);
      plane.drawImage(photo,1210,877,140,279,0,877,w,279);
      plane.restore();
    }
  }
  // A board lane has one vanishing point for the entire frame. Use clear
  // foreground boards for the new floor, with narrower planks at the rear.
  function floor(x0,x1){
    const w=x1-x0, h=1504-1156;
    strip.width=w;strip.height=h;
    for(let y=0;y<h;y++){
      const z=(y+658)/1006;
      const span=w/z*.94;
      const sy=y<138?1334+y*1.209:1501-(y-138)*.803;
      const mid=y<138?1190:1410;
      brush.drawImage(photo,mid-span/2,sy,span,1,0,y,w,1);
    }
    const light=brush.createLinearGradient(0,0,0,h);
    light.addColorStop(0,'rgba(24,10,3,.54)');
    light.addColorStop(.33,'rgba(24,10,3,.29)');
    light.addColorStop(.7,'rgba(24,10,3,.06)');
    light.addColorStop(1,'rgba(24,10,3,.14)');
    brush.fillStyle=light;brush.fillRect(0,0,w,h);
    const mask=brush.createLinearGradient(0,0,w,0);
    mask.addColorStop(0,'transparent');mask.addColorStop(78/w,'black');
    mask.addColorStop(1-78/w,'black');mask.addColorStop(1,'transparent');
    brush.globalCompositeOperation='destination-in';
    brush.fillStyle=mask;brush.fillRect(0,0,w,h);
    plane.drawImage(strip,x0,1156);
  }
  function compose(w,edge){
    surface.width=w;surface.height=1504;
    const left=edge-1188, right=w-edge-1372;
    // Lock both inner cabinet edges. The directly copied regions include
    // handles, controls, all cabinet edges, feet and their original shadows.
    plane.drawImage(photo,0,0,1280,1504,left,0,1280,1504);
    plane.drawImage(photo,1280,0,1280,1504,right+1280,0,1280,1504);
    wall(left+1231,right+1329);
    molding(left+1210,right+1350);
    floor(left+1194,right+1366);
  }

  // Continue the floor below the original contact shadows. The projection
  // expands the board widths and distances as they approach the camera.
  function foreground(top,h){
    const {width,height}=canvas;
    const scale=h/1504;
    const start=top+1333*scale;
    if(start>=height)return;
    const limit=Math.min(width/scale,2560);
    const runs=[1280,1120,1430,1030,1410,970];
    const horizon=506;
    const depth=1333-horizon;
    const stop=Math.max(0,Math.ceil(start));
    for(let y=stop;y<height;y++){
      const z=(y-start)/scale;
      const f=depth/(depth+z);
      const dist=depth*(1-f);
      const run=Math.floor(dist/164);
      const span=limit*f;
      const center=clamp(runs[run],span/2,2560-span/2);
      const row=1335+dist%164;
      const sample=Math.min(1504-row,Math.max(.8,f*f/scale));
      ctx.globalAlpha=clamp(z/115,0,1);
      ctx.drawImage(photo,center-span/2,row,span,sample,0,y,width,1);
    }
    ctx.globalAlpha=1;
    const fade=ctx.createLinearGradient(0,start,0,height);
    fade.addColorStop(0,'rgba(19,10,5,0)');
    fade.addColorStop(.23,'rgba(19,10,5,.19)');
    fade.addColorStop(.58,'rgba(22,15,11,.58)');
    fade.addColorStop(1,'#160f0b');
    ctx.fillStyle=fade;
    ctx.fillRect(0,stop,width,height-stop);
  }

  let last='', queued=false;
  function render(){
    queued=false;
    if(!photo.complete || !photo.naturalWidth || !room.clientWidth)return;
    const width=room.clientWidth,height=room.clientHeight;
    const frame=photo.offsetWidth, axis=photo.offsetTop;
    const amp=Number.parseFloat(getComputedStyle(room).getPropertyValue('--side-amp'))/100;
    const w=2*Math.round(1280*width/frame);
    const edge=Math.round(w*amp);
    const key=[width,height,w,edge,axis,devicePixelRatio].join('/');
    if(last===key)return;
    compose(w,edge);
    const ratio=Math.min(devicePixelRatio*1.5,w/width,3700/height);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    const cw=canvas.width,ch=canvas.height;
    const h=Math.round(cw*1504/w);
    const top=Math.round(axis*ch/height-.566*h);
    
    ctx.imageSmoothingQuality='high';
    ctx.fillStyle='#160f0b';ctx.fillRect(0,0,cw,ch);
    // Carry the same wall grain up and extend perspective under the feet.
    if(top>0){
      ctx.save();ctx.translate(0,top);ctx.scale(1,-1);
      ctx.drawImage(surface,0,0,w,Math.min(218,Math.ceil(top*w/cw)),0,0,cw,top+1);
      ctx.restore();
      const roof=ctx.createLinearGradient(0,0,0,top);
      roof.addColorStop(0,'rgba(8,5,3,.73)');roof.addColorStop(1,'transparent');
      ctx.fillStyle=roof;ctx.fillRect(0,0,cw,top);
    }
    ctx.drawImage(surface,0,top,cw,h);
    foreground(top,h);
    surface.width=strip.width=1;
    last=key;
  }
  function schedule(){if(!queued){queued=true;requestAnimationFrame(render)}}
  photo.addEventListener('load',schedule,{once:true});
  new ResizeObserver(schedule).observe(room);
  window.addEventListener('resize',schedule,{passive:true});
  render();
})();
