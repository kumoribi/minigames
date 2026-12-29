'use strict';
// Canvas-only spell cues. Read the same cast and event snapshots as the HUD.
// Positions stay in board coordinates until paint, even after a resize.
const MagicFX=(()=>{
  const tau=Math.PI*2,top=-Math.PI/2;
  const arrows=[82,83,88,93];
  function tint(id){
    if([9,84,85,110].includes(id))return '#ffe46a';
    if([10,92,94,95].includes(id))return '#ff853f';
    if([86,91,116].includes(id))return '#67edff';
    if(arrows.includes(id))return '#ffdc96';
    if(id===87||id===90)return '#ff506e';
    return '#db83ff';
  }
  function stroke(color,width){
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  function line(x,y,a,b,color,width=2){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);stroke(color,width);
  }
  function oval(x,y,rx,ry,c,width,fill,amount=1){
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,top,top+amount*tau);
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(width)stroke(c,width);
  }
  function halo(x,y,r,c){
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#fffbeada');g.addColorStop(.28,c+'b4');g.addColorStop(1,c+'00');
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  function dial(point,r,wide,progress,color,detail){
    const x=X(point.x),y=Y(point.y),rx=wide?r*cw:r*size,ry=wide?r*ch:r*size;
    oval(x,y,rx,ry,'#180f2ec9',4,color+'34');
    oval(x,y,rx,ry,color,2);
    if(!detail)return;
    oval(x,y,rx,ry,'#fff4d5',2.4,null,progress);
    const turn=wide&&!reduced.matches?progress*Math.PI/3:0;
    for(let i=0;i<6;i++){
      if(!wide&&i>=4)break;
      const a=turn+i*tau/(wide?6:4),dx=Math.cos(a),dy=Math.sin(a);
      const px=x+rx*dx,py=y+ry*dy;
      ctx.save();ctx.translate(px,py);ctx.rotate(a);
      ctx.beginPath();ctx.moveTo(-size*.13,0);ctx.lineTo(3,-4);ctx.lineTo(3,4);ctx.closePath();
      ctx.fillStyle=color;ctx.fill();stroke('#fff1db',1);ctx.restore();
    }
  }
  function missile(x,y,dx,dy,c,isArrow,r){
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));
    const trail=ctx.createLinearGradient(-r*6,0,0,0);
    trail.addColorStop(0,c+'00');trail.addColorStop(1,c+'ef');
    ctx.fillStyle=trail;
    ctx.beginPath();ctx.moveTo(-r*6,0);ctx.lineTo(0,-r);ctx.lineTo(0,r);ctx.fill();
    if(isArrow){
      line(-r*3,0,0,0,'#361e35',3);line(-r*3,0,0,0,'#fffdda',1.5);
      ctx.beginPath();ctx.moveTo(r,0);ctx.lineTo(-r,-.78*r);ctx.lineTo(-r,.78*r);
      ctx.closePath();ctx.fillStyle=c;ctx.fill();stroke('#fffcec',1);
    }else{
      halo(0,0,r*2,c);oval(0,0,r,r,c,2,'#fff7bc');
    }
    ctx.restore();
  }
  // The final approach ends at resolution. Never send a pending spell through a response.
  function approach(e,point){
    const id=e.id,left=(e.due-game.t)*2;
    if(reduced.matches||left<=0||left>.52||e!==game.stack.at(-1))return;
    const x=X(point.x),y=Y(point.y),f=left/.52,c=tint(id);
    if(id===92||id===93){
      const n=id===93?7:1;
      for(let i=0;i<n;i++){
        const d=i?size*1.13:0,ax=x+Math.sin(i*2.4)*d,ay=y+Math.cos(i*2.4)*d;
        const dy=size*f*(3.6+i*.28);
        missile(ax+dy*.38,ay-dy,-.38,1,c,n>1,size*(n>1?.12:.29));
      }
    }else if([10,86,82,83,88].includes(id)){
      const base=game.players[e.s].base,dx=X(base.x)-x,dy=Y(base.y)-y;
      const offset=id===10?size*.94:0;
      missile(x+dx*f,y+dy*f-offset*4*f*(1-f),-dx,-dy+offset*4*(1-2*f),c,id!==10,size*(id===10?.2:.14));
    }
  }
  function telegraph(visible){
    const targets=new Map(),stack=game.stack;
    if(!stack.length)return targets;
    ctx.save();
    for(const [i,e] of stack.entries()){
      const color=e.s?'#ff3857':'#00adff',id=e.id,detail=i>=stack.length-3;
      const progress=Math.max(0,Math.min(1,(game.t-e.at)/(e.due-e.at)));
      const target=e.target||e.source;
      if((target?.s&&target.hidden)||target?.hp===0)continue;
      const radius=cards[id].radius||([84,95].includes(id)?1.5:0);
      if(target)targets.set(target,color);
      if(radius){
        const center=e.target||e;
        dial(center,radius,true,progress,color,detail);
        if(id===92){
          const r=size*(reduced.matches?.36:.18+progress*.39);
          oval(X(e.x),Y(e.y),r,r*.62,'#ffae66',1.5,'#27102899');
        }
      }
      if(e.target)dial(target,.57,false,progress,color,detail);
      else if(e.source)dial(e,.45,false,progress,color,detail);
      else if([115,116,COLLAPSE,13].includes(id)){
        for(const u of visible){
          if(u.type!=='unit')continue;
          if(id===115?(u.s!==e.s||![MINION,21].includes(u.id)):
              id!==COLLAPSE&&(u.s===e.s||id===116&&!Battle.flying(u)))continue;
          dial(u,.51,false,progress,color,detail);
        }
      }
      if(radius||e.target)approach(e,e.target||e);
    }
    ctx.restore();return targets;
  }
  function lightning(ax,ay,x,y,c,k){
    const dx=x-ax,dy=y-ay,d=Math.hypot(dx,dy)||1;
    ctx.beginPath();ctx.moveTo(ax,ay);
    for(let i=1;i<=8;i++){
      const side=i===8?0:Math.sin(2.6*i)*Math.min(d*.14,size*.23)*(1-k);
      ctx.lineTo(ax+dx*i/8+dy/d*side,ay+dy*i/8-dx/d*side);
    }
    stroke('#673398af',7);stroke(c,4);stroke('#fffef6',1.8);
  }
  function fissures(x,y,rx,ry,c,k){
    ctx.beginPath();
    for(let i=0;i<7;i++){
      const a=i*tau/7,reach=.45+k*.54;
      ctx.moveTo(x,y);
      for(let j=1;j<=4;j++){
        const t=a+(j%2?.21:-.07);
        ctx.lineTo(x+Math.cos(t)*rx*j/4*reach,y+Math.sin(t)*ry*j/4*reach);
      }
    }
    stroke('#230f39',5);stroke(c,1.65);
  }
  function burst(x,y,r,c,k,shards=false){
    for(let i=0;i<9;i++){
      const a=i*tau/9+.38,d=r*(.25+k*.78)*(i%2?.76:1);
      const dx=Math.cos(a),dy=Math.sin(a);
      const px=x+d*dx,py=y+d*dy+(shards?size*k*k*.26:0);
      const len=r*(shards?.22:.15)*(1-k*.5);
      line(px-dx*len,py-dy*len,px,py,c,shards?4:2.5);
      line(px-dx*len*.6,py-dy*len*.6,px,py,'#fffde9',1.4);
    }
  }
  function area(e,x,y,k,c){
    const id=e.spell,r=cards[id].radius,rx=cw*r,ry=ch*r;
    const reach=1-(1-k)**3;
    oval(x,y,rx,ry,c,1.5,c+'28');
    oval(x,y,rx*(.23+reach*.77),ry*(.23+reach*.77),c,3);
    if(reduced.matches)return;
    if(id===94||id===92)fissures(x,y,rx,ry,c,reach);
    if(id===93){
      for(let i=0;i<7;i++){
        const d=i?size*1.13:0;
        const ax=x+Math.sin(i*2.4)*d,ay=y+Math.cos(i*2.4)*d;
        line(ax,ay,ax+.17*size,ay-.46*size,'#4a243a',4);
        line(ax,ay,ax+.17*size,ay-.46*size,c,2);
      }
    }else if([10,92,91,110].includes(id)){
      halo(x,y,size*r*(1-k*.58),c);
      burst(x,y,size*r,c,k,id===91);
    }
  }
  function impact(e,age){
    const id=e.spell,x=X(e.x),y=Y(e.y),c=tint(id),k=reduced.matches?.42:age;
    const collapse=id===COLLAPSE&&e.type==='defeat';
    const ground=e.type==='spell'&&cards[id].radius;
    if(!ground&&!collapse&&e.type!=='hit'&&e.type!=='block')return false;
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    ctx.globalAlpha=Math.max(0,Math.min(1,(1-age)*1.75));
    if(ground)area(e,x,y,k,c);
    else if(e.type==='block'){
      ctx.beginPath();
      for(let i=0;i<6;i++){
        const a=i*tau/6+top,r=size*(.48+k*.12);
        ctx.lineTo(x+r*Math.cos(a),y+r*Math.sin(a));
      }
      ctx.closePath();ctx.fillStyle='#32cbff42';ctx.fill();stroke('#105090',5);stroke('#a8fbff',2.6);
    }else if(reduced.matches){
      oval(x,y,size*.46,size*.46,c,3,c+'32');
    }else{
      if(id===9||id===84){
        const link=e.center&&(e.center.x!==e.x||e.center.y!==e.y);
        const ax=link?X(e.center.x):x+size*.35,ay=link?Y(e.center.y):y-size*2.7;
        lightning(ax,ay,x,y,c,k);
      }else if(collapse||id===95){
        fissures(x,y,size*.68,size*.68,c,k);
        if(collapse)oval(x,y,size*.48*(1-k),size*.31*(1-k),c,2,'#220c38b3');
      }else if(id===POISON){
        for(let i=-1;i<=1;i++){
          const r=size*(i?.085:.13);
          oval(x+i*size*.26,y-size*(k*.65+.1-Math.abs(i)*.22),r,r,'#ffe9ff',1.3,'#cd66ffd0');
        }
      }else if(id===85||id===90){
        const dx=id===85?0:.45*size;
        line(x+dx,y-size*1.4,x-dx,y+size*.38,c,7);
        line(x+dx,y-size*1.4,x-dx,y+size*.38,'#fff7dc',2);
      }else if(id===87){
        const base=game.players[e.caster].base;
        for(let i=0;i<3;i++){
          const t=Math.max(0,Math.min(1,k*1.35-i*.14));
          halo(x+(X(base.x)-x)*t+size*Math.sin(t*Math.PI),y+(Y(base.y)-y)*t,size*.22,c);
        }
      }
      halo(x,y,size*(.6-k*.36),c);
      if(!collapse&&id!==POISON)burst(x,y,size*.72,c,k,id===86||id===116);
    }
    ctx.restore();
    return !collapse; // Keep the defeated unit's existing departure animation.
  }
  // A small caption beside the target keeps the warning in the player's line of sight.
  // Leave it out if occupied cells or another caption would obscure the text.
  function badges(visible){
    if(!game.stack.length)return;
    const used=[];
    ctx.save();
    const font=Math.max(11,Math.min(14,size*.25));
    ctx.font='bold '+font+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    for(const e of game.stack.slice(-3).reverse()){
      const p=e.target||e.source||(cards[e.id].radius?e:null);
      if(!p||p.hp===0||p.s&&p.hidden)continue;
      const txt=cards[e.id].name+'  '+castingTime(e);
      const a=Math.ceil(ctx.measureText(txt).width/2)+6,b=font/2+4;
      const x=Math.max(a+2,Math.min(w-a-2,X(p.x)));
      const d=(cards[e.id].radius?cards[e.id].radius*ch:Math.max(size*.55,ch*.43))+b+3;
      const y=[Y(p.y)+d,Y(p.y)-d].find(cy=>
        cy>b&&cy<h-b&&!visible.some(u=>Math.abs(x-X(u.x))<a+size*.43&&Math.abs(cy-Y(u.y))<b+ch*.45)
        &&!used.some(v=>Math.abs(x-v.x)<a+v.a+2&&Math.abs(cy-v.y)<b*2+2));
      if(y===undefined)continue;
      used.push({x,y,a});
      ctx.beginPath();ctx.roundRect(x-a,y-b,2*a,2*b,5);
      ctx.fillStyle=e.s?'#451028ed':'#052947ed';ctx.fill();stroke(e.s?'#ff7b7f':'#77e4ff',1.5);
      ctx.fillStyle='#fff9e7';ctx.fillText(txt,x,y);
    }
    ctx.restore();
  }
  return {telegraph,badges,impact};
})();
