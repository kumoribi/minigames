'use strict';
// Row-major sheets. The last cell in each sheet is intentionally unused.
const DuelArt=(()=>{
  const columns=8,rows=5;
  const frames=new Map();
  for(const [first,last,kind] of [[43,81,'unit'],[82,120,'spell']]){
    for(let id=first;id<=last;id++){
      const i=id-first;
      frames.set(id,{kind,col:i%columns,row:Math.floor(i/columns)});
    }
  }
  function paint(c,sheet,id,x,y,side,flip=false){
    const frame=frames.get(id);
    if(!frame||!sheet.complete||!sheet.naturalWidth)return false;
    const w=sheet.naturalWidth/columns,h=sheet.naturalHeight/rows;
    c.save();
    c.translate(x,y);
    if(flip)c.scale(-1,1);
    // The outermost pixel is padding against sampling the adjacent tile.
    c.drawImage(sheet,w*frame.col+1,h*frame.row+1,w-2,h-2,-side/2,-side/2,side,side);
    c.restore();
    return true;
  }

  // Accumulate distance actually travelled. A blocked order, a pause or a
  // teleport must not leave a trail. No visual state is stored in the battle.
  const tracks=new WeakMap();
  const floaters=new Set([53,60,66,71,78]);
  function motion(u,t,paused,reduced,flying){
    let track=tracks.get(u);
    if(!track){
      track={x:u.x,y:u.y,t,phase:0,flip:!!u.s,lift:0,moving:false};
      tracks.set(u,track);
    }
    const dx=u.x-track.x,dy=u.y-track.y,d=Math.hypot(dx,dy);
    const elapsed=t-track.t;
    track.x=u.x;track.y=u.y;track.t=t;
    const target=u.windup;
    if(target&&Math.abs(target.x-u.x)>.08)track.flip=target.x<u.x;
    if(!paused&&!reduced&&!target&&elapsed===0&&d===0)return track;
    track.moving=!paused&&!reduced&&elapsed>0&&d>1e-6&&d<.3&&!target;
    track.lift=0;
    if(!track.moving)return track;
    if(Math.abs(dx)>.12*d)track.flip=dx<0;
    track.dx=dx/d;track.dy=dy/d;
    track.hover=!flying&&floaters.has(u.id);
    track.air=flying;
    track.phase=(track.phase+d*(flying?5:9))%(Math.PI*2);
    if(flying)track.lift=.048+.033*Math.sin(track.phase);
    else if(track.hover)track.lift=.02+.018*Math.sin(track.phase);
    else if(u.id!==73){
      const hop=u.id===43||u.id===58;
      track.lift=(hop ? .072 : .034)*Math.abs(Math.sin(track.phase));
    }
    return track;
  }
  function trail(c,track,x,y,size){
    if(!track.moving||track.hover)return;
    const {dx,dy,phase,air}=track;
    c.save();c.translate(x,y);c.scale(size,size);
    if(air){
      // Two short slipstreams behind a flying unit.
      c.rotate(Math.atan2(dy,dx));c.lineWidth=.025;c.lineCap='round';
      c.strokeStyle='#e0ffffc9';
      for(const sign of [-1,1]){
        c.beginPath();c.moveTo(-.15,sign*.21);
        c.quadraticCurveTo(-.35,sign*.28,-.48-.055*Math.cos(phase),sign*.19);c.stroke();
      }
    }else{
      const k=(phase%Math.PI)/Math.PI,foot=phase<Math.PI?1:-1;
      c.fillStyle='#fff1c3';c.globalAlpha=.72*(1-k);
      for(let i=0;i<2;i++){
        c.beginPath();c.ellipse(foot*(.16+.07*i)-dx*k*.19,.33-dy*k*.12-.05*i,.047+k*.04,.038,0,0,2*Math.PI);c.fill();
      }
    }
    c.restore();
  }
  // Close attacks sweep across the point of contact. A ranged shot traces
  // the line to its target. Both use the snapshots from the actual strike.
  function strike(c,fromX,fromY,x,y,size,age,ranged,color){
    if(age<0||age>=280)return;
    const k=age/280;
    c.save();c.translate(x,y);c.rotate(Math.atan2(y-fromY,x-fromX));
    c.scale(size,size);c.globalAlpha=1-k*k;c.lineCap='round';
    c.beginPath();
    if(ranged){
      const d=Math.hypot(x-fromX,y-fromY)/size;
      c.moveTo(-Math.max(0,d-.3)*(1-k)**2,0);c.lineTo(0,0);
      c.moveTo(-.16,-.09);c.lineTo(0,0);c.lineTo(-.16,.09);
    }else{
      c.rotate(-.6+1.1*k);c.moveTo(-.32,-.34);
      c.quadraticCurveTo(.19,-.16,.08,.31);
    }
    for(const [stroke,width] of [['#322536',.105],[color,.074],['white',.024]]){
      c.strokeStyle=stroke;c.lineWidth=width;c.stroke();
    }
    c.restore();
  }
  return {frames,columns,rows,paint,motion,trail,strike};
})();
if(typeof module!=='undefined')module.exports=DuelArt;
