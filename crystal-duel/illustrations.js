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
  // The pose sheet has two rows for each actor: five rest/action poses and five
  // locomotion poses. Use the battle clock so pausing freezes the current cel.
  const poseRows=new Map([[1,0],[2,2],[5,4],[4,6]]);
  // The second sheet is 18 × 16 cells. Each group of six cells represents
  // rest, three strides, preparation and impact. Three characters share a row.
  const sizes={21:.76,22:.74,43:1,57:1,59:1.12,65:1.12,75:1.12};
  const styles={
    bounce:{stride:.42,reach:.15,arc:.082},
    bird:{stride:.52,reach:.11,beat:1.12},
    dragon:{stride:.65,reach:.09,beat:.74},
    heavy:{stride:.26,reach:.13,arc:.022},
    run:{stride:.54,reach:.175,arc:.061},
    float:{stride:.50,reach:.09},
    bow:{stride:.39,reach:.038,arc:.03},
    walk:{stride:.38,reach:.124,arc:.034},
    cast:{stride:.36,reach:.065,arc:.018},
    snake:{stride:.56,reach:.18}
  };
  const roster=new Map([
    [0,'bounce'],[3,'bird'],[6,'heavy'],[19,'bounce'],[39,'run'],[40,'float'],
    [20,'bounce'],[43,'bounce'],[44,'run'],[45,'bird'],[22,'float'],[48,'bow'],
    [46,'bird'],[49,'heavy'],[50,'bow'],[52,'heavy'],[53,'float'],[55,'run'],
    [47,'dragon'],[51,'walk'],[54,'cast'],[57,'run'],[58,'bounce'],[59,'heavy'],
    [56,'dragon'],[60,'float'],[62,'walk'],[63,'bird'],[64,'bounce'],[65,'heavy'],
    [61,'dragon'],[66,'float'],[67,'run'],[68,'cast'],[69,'bird'],[70,'heavy'],
    [21,'bounce'],[71,'float'],[72,'walk'],[73,'snake'],[74,'run'],[75,'heavy'],
    [76,'dragon'],[77,'cast'],[78,'float'],[79,'cast'],[80,'run'],[81,'bird']
  ].map(([id,style],i)=>[id,{start:i*6,style,...styles[style]}]));
  const gait=[1,2,3,2],bound=[0,1,2,3],drift=[0,1,0,3];
  function locomotion(a,profile,cycle){
    const {beat,arc,style}=profile;
    if(beat){
      const phase=cycle*beat+a.wing;
      a.frame=gait[Math.floor(phase*4)%4];
      a.lift=.045*Math.sin(phase*2*Math.PI-.8);
    }else if(style==='float'){
      const phase=cycle*.68;
      a.frame=a.walk?gait[Math.floor(a.step*4)]:drift[Math.floor(phase*4)%4];
      a.lift=.041*Math.sin(phase*2*Math.PI);
    }else if(a.walk){
      const spring=style==='bounce'||style==='run';
      a.frame=(spring?bound:gait)[Math.floor(a.step*4)];
      if(style==='snake')a.dx=(a.flip?-1:1)*.032*Math.cos(a.step*2*Math.PI);
      else a.lift=arc*Math.sin(a.step*Math.PI*(spring?1:2))**2;
    }else{
      // Resting weight shifts never advance the stride or move a blocked unit.
      if(style==='snake')a.frame=cycle%3.6<.75?2:0;
      else if(style==='bounce')a.frame=cycle%3.4<.32?1:0;
      else if(style==='cast')a.frame=cycle%4.5<.9?2:0;
      else a.lift=.009*Math.sin(cycle*3.2);
    }
  }
  const actors=new WeakMap();
  const wingBeat=[5,6,7,8,7,9],hover=[1,6,7,8,7,9];
  function actor(u){
    let a=actors.get(u);
    if(!a){
      a={x:u.x,y:u.y,t:-1,step:0,wing:0,flip:!!u.s,frame:0,lift:0,dx:0,dy:0,hit:-1,action:-1};
      actors.set(u,a);
    }
    return a;
  }
  function cue(units,e,t){
    // A heal from a crystal or passive regeneration is not a fairy cast.
    const hit=e.type==='hit',source=hit?e:e.from;
    if(source?.kind!=='unit'||(!poseRows.has(source.id)&&!roster.has(source.id)))return;
    const heal=e.type==='heal'&&source.id===4;
    if(!hit&&!heal&&e.type!=='strike')return;
    const u=units.find(v=>v.key===source.key);
    if(!u)return;
    const a=actor(u);
    if(hit){a.hit=t;return}
    if(!heal&&a.heal&&t-a.action<.29)return;
    a.heal=heal;a.action=t;
    const dx=e.x-source.x,dy=e.y-source.y,d=Math.hypot(dx,dy)||1;
    a.ax=dx/d;a.ay=dy/d;
    if(Math.abs(dx)>.08)a.flip=dx<0;
    return a.flip;
  }
  function actorPose(u,t,reduced){
    const profile=roster.get(u.id);
    if(u.type!=='unit'||(!profile&&!poseRows.has(u.id)))return null;
    const a=actor(u),dx=u.x-a.x,dy=u.y-a.y,dist=Math.hypot(dx,dy);
    const elapsed=t-a.t,first=a.t<0;
    a.x=u.x;a.y=u.y;a.t=t;
    if(first||elapsed!==0||dist>0){
      a.walk=!first&&elapsed>0&&dist>1e-6&&dist<.3&&!u.windup&&!(u.bound>t);
      if(a.walk){
        if(u.id===5)a.wing=(a.wing+elapsed*.98)%1;
        else if(profile?.beat)a.wing=(a.wing+elapsed*.68)%1;
        const stride=profile?.stride??(u.id===2 ? .24 : .43);
        a.step=(a.step+dist/stride)%1;
        if(Math.abs(dx)>.12*dist)a.flip=dx<0;
      }else if(dist>=.3||dist>0&&elapsed===0)a.step=0;
    }
    a.frame=0;a.lift=a.dx=a.dy=0;
    if(reduced||u.bound>t)return a;
    const age=t-a.action,air=u.id===5,leaf=u.id===4;
    const cycle=t*2+u.key*.37;
    if(age<(a.heal ? .29 : .19)){
      if(a.heal){
        a.frame=age<.035?2:age<.19?3:4;
        a.lift=.066*Math.sin(Math.PI*age/.29);
      }else{
        const strength=profile?.reach??(u.id===1 ? .18 : u.id===2 ? .12 : .08);
        const reach=strength*(1-Math.max(0,age-.04)/.15)**2;
        a.dx=reach*a.ax;a.dy=reach*a.ay;
        if(profile){
          // Keep contact readable, then settle without replaying the windup.
          const heavy=profile.style==='heavy';
          a.frame=age<(heavy ? .157 : .126)?5:0;
          if(heavy)a.dy+=reach*.27;
          if(profile.style==='bounce'||profile.style==='run')a.lift=reach*.27;
        }else a.frame=leaf?5:age<(air ? .13 : .058)?3:4;
        if(u.id===2&&a.frame===4)a.dy+=.038;
      }
    }else if(u.windup){
      const wind=Math.max(0,Math.min(1,(t-u.since)/Math.max(.001,u.next-u.since)));
      const vx=u.windup.x-u.x,vy=u.windup.y-u.y,d=Math.hypot(vx,vy)||1;
      if(Math.abs(vx)>.08)a.flip=vx<0;
      const pull=-.066*Math.sin(wind*Math.PI);
      a.dx=pull*vx/d;a.dy=pull*vy/d;
      if(profile){
        // The bomb disappears on contact. Show its last cel before detonation.
        a.frame=wind<.29?0:u.id===0&&wind>.82?5:4;
      }else a.frame=leaf?0:wind<.38?0:u.id===1&&wind>.85?3:2;
    }else if(profile){
      locomotion(a,profile,cycle);
    }else if(air){
      const phase=cycle*1.03+a.wing,beat=a.walk?wingBeat:hover;
      a.frame=beat[Math.floor(phase*beat.length)%beat.length];
      a.lift=.035*Math.sin(phase*2*Math.PI);
    }else if(leaf){
      a.frame=a.walk?5+Math.floor(a.step*5):cycle%2.9<.3?1:0;
      a.lift=.048*Math.sin(cycle*4.1);
    }else if(a.walk){
      a.frame=5+Math.floor(a.step*5);
    }else{
      a.frame=u.id===1?+(cycle%5.2<.72):+(cycle%3.2<1.25);
    }
    const recoil=t-a.hit;
    if(recoil<.11)a.dx+=(u.s?1:-1)*.06*Math.sin(recoil*58)*(1-recoil/.11);
    return a;
  }
  function paintActor(c,sheet,u,t,reduced,x,y,size,unitPoses){
    if(u.type!=='unit')return false;
    const profile=roster.get(u.id);
    if(profile)sheet=unitPoses;
    if(!sheet?.complete||!sheet.naturalWidth)return false;
    const a=actorPose(u,t,reduced);
    if(!a)return false;
    const cell=profile?112:128;
    const index=profile?profile.start+a.frame:poseRows.get(u.id)*5+a.frame;
    const columns=profile?18:5;
    const col=index%columns,row=Math.floor(index/columns);
    const side=size*(sizes[u.id]??(profile?1.04:u.id===4?1.08:1.1));
    // Reserve space at the top for HP and the attack clock. Keep the logical
    // anchor and selection ring fixed even for tall hats, wings and weapons.
    const baseline=profile?Math.min(6,size*.10):0;
    c.save();c.translate(x+size*a.dx,y+baseline+size*(a.dy-a.lift));
    if(a.flip)c.scale(-1,1);
    // Team colour belongs to the minion's owner, regardless of facing.
    if(u.id===22&&u.s)c.filter='hue-rotate(155deg)';
    c.drawImage(sheet,col*cell,row*cell,cell,cell,-side/2,-side/2,side,side);
    c.restore();
    return true;
  }
  // Flame starts at the mouth, then follows the strike's target snapshot.
  function breath(c,sx,sy,x,y,size,flip,age){
    if(age<0||age>=290)return;
    const p=age/290,dir=flip?-1:1;
    const ox=sx+dir*.45*size,oy=sy-.1*size;
    const dx=x-ox,dy=y-oy,len=Math.hypot(dx,dy)||1;
    c.save();c.translate(ox,oy);c.rotate(Math.atan2(dy,dx));
    c.globalAlpha=1-p*p;c.lineCap='round';
    for(const [width,color] of [[.20,'#d83613'],[.135,'#ff951c'],[.055,'#fff497']]){
      c.beginPath();
      for(let i=0;i<=12;i++){
        const s=p*p+(1-p*p)*i/12;
        const bend=Math.sin(Math.PI*s)*size*(Math.sin(14*s-p*12)*.055-dir*dy/len*.17);
        c.lineTo(len*s,bend);
      }
      c.strokeStyle=color;c.lineWidth=size*width;c.stroke();
    }
    c.fillStyle='#ffe46d';
    for(let j=0;j<5;j++){
      const a=j*1.257+p,r=size*(.12+.3*p);
      c.beginPath();c.arc(len+r*Math.cos(a),r*Math.sin(a),size*.044,0,Math.PI*2);c.fill();
    }
    c.restore();
  }
  return {frames,columns,rows,paint,motion,trail,strike,cue,actorPose,paintActor,breath};
})();
if(typeof module!=='undefined')module.exports=DuelArt;
