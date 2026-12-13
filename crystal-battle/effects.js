'use strict';
// Canvas-only presentation. Logical positions and timers always belong to Game.
const CombatView=(()=>{
  const hues=['#ff9638','#74eeff','#ffe29b','#b1edff','#c2ff74','#ff813a','#ff5731'];
  const TAU=Math.PI*2;
  hues[19]='#ffdf53';hues[20]='#81ffe1';hues[21]='#75ddff';
  function stroke(color,width){
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  function ring(x,y,r,color,width){
    ctx.beginPath();ctx.arc(x,y,r,0,TAU);stroke(color,width);
  }
  function pointer(a,b){
    const dx=b.x-a.x,dy=b.y-a.y,angle=Math.atan2(dy,dx);
    const length=Math.hypot(dx,dy);
    if(length<1)return;
    ctx.save();ctx.translate(a.x,a.y);ctx.rotate(angle);
    const tip=length*.63;
    ctx.beginPath();ctx.moveTo(length*.18,0);ctx.lineTo(tip,0);
    stroke('#602026',5);stroke('#ff5945',3);
    ctx.beginPath();ctx.moveTo(tip+5,0);ctx.lineTo(tip-5,-6);ctx.lineTo(tip-5,6);
    ctx.closePath();stroke('#6f1b26',3);ctx.fillStyle='#ff6750';ctx.fill();ctx.restore();
  }
  function tactics(u,plan){
    ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
    const range=cards[u.id].range;
    const x1=Math.max(0,u.x-range)*cw+2,y1=Math.max(0,u.y-range)*ch+2;
    const x2=Math.min(W,u.x+range+1)*cw-2,y2=Math.min(H,u.y+range+1)*ch-2;
    ctx.beginPath();ctx.roundRect(x1,y1,x2-x1,y2-y1,7);
    ctx.fillStyle='#ffcc4d17';ctx.fill();stroke('#553009bb',4);stroke('#ffdf71',2);
    if(u.id===4){
      const r=Battle.LEAF_RANGE;
      const left=Math.max(0,u.x-r),top=Math.max(0,u.y-r);
      ctx.beginPath();ctx.roundRect(left*cw+2,top*ch+2,(Math.min(W,u.x+r+1)-left)*cw-4,(Math.min(H,u.y+r+1)-top)*ch-4,7);
      stroke('#155739',4);stroke('#92ffc2',2);
      if(plan.patient)ring(plan.patient.screen.x,plan.patient.screen.y,size*.43,'#92ffc2',3);
    }
    const route=plan.route||[],enemy=plan.attack||plan.target;
    let last=u.screen;
    if(route.length){
      ctx.beginPath();ctx.moveTo(last.x,last.y);
      ctx.lineTo(X(u.x),Y(u.y));
      for(const step of route)ctx.lineTo(X(step.x),Y(step.y));
      stroke('#083551bb',5);ctx.setLineDash([6,5]);stroke('#73faff',3);ctx.setLineDash([]);
      const dest=route[route.length-1];
      last={x:X(dest.x),y:Y(dest.y)};
      ring(last.x,last.y,size*.15,'#075378',5);ring(last.x,last.y,size*.15,'#acffff',3);
      for(const step of route.slice(0,-1))ring(X(step.x),Y(step.y),2,'#ffffff',2);
    }
    if(enemy){
      const p=enemy.screen;
      pointer(last,p);
      ctx.beginPath();
      for(const dx of [-1,1])for(const dy of [-1,1]){
        const x=p.x+dx*cw*.45,y=p.y+dy*ch*.42;
        ctx.moveTo(x-dx*size*.18,y);ctx.lineTo(x,y);ctx.lineTo(x,y-dy*size*.18);
      }
      stroke('#5d1119',5);stroke('#ff5f42',3);
    }
    ctx.restore();
  }
  function gauge(u,x,y,width,focused){
    const ratio=Math.min(1,Math.max(0,1-(u.next-game.t)/Math.max(.001,u.next-u.since)));
    ctx.fillStyle='#081529';ctx.fillRect(x-1,y,width+2,focused?5:4);
    ctx.fillStyle=ratio>=1?'#fffac9':'#ffc342';
    ctx.fillRect(x,y+1,width*ratio,focused?3:2);
  }
  function pose(u,plan){
    let {x,y}=u.screen;
    if(reduced.matches||u.type!=='unit')return {x,y};
    const strike=fx.findLast(e=>e.type==='strike'&&e.from.key===u.key&&now-e.born<310);
    const hit=fx.findLast(e=>e.type==='hit'&&e.key===u.key&&now-e.born<230);
    const left=u.next-game.t;
    const goal=strike||plan?.attack;
    if(goal){
      const dx=goal.x-u.x,dy=goal.y-u.y,d=Math.hypot(dx,dy)||1;
      const age=strike?now-strike.born:0;
      const force=[.11,.24,.16,.07,.09,.08,.19][u.id]??.14;
      // Hold only the attacking pose at contact; the rest of the board keeps running.
      const thrust=strike ? force*(1-Math.max(0,(age-75)/235))**2 :
        left<=.2 && left>0 ? -.105*Math.sin(Math.PI*(.2-left)/.25) : 0;
      x+=dx/d*size*thrust;y+=dy/d*size*thrust;
      if(u.id===2||u.id===6)y+=size*thrust*.52;
      if(u.id===3&&strike)y-=size*.12*Math.sin(Math.max(0,age-75)/235*Math.PI);
    }
    if(hit){
      const t=Math.max(0,now-hit.born-75);
      x+=size*.082*(1-t/155)*(u.s?1:-1)*Math.cos(t*.117);
    }
    return {x,y};
  }
  function anticipation(u,plan){
    if(!plan?.attack||u.next-game.t>.2||u.next<=game.t||reduced.matches)return;
    const k=1-(u.next-game.t)/.2;
    const {x,y}=u.screen;
    ctx.save();ctx.globalAlpha=.45+.5*k;
    ring(x,y,size*(.5-.22*k),hues[u.id],2);
    ctx.restore();
  }
  function streaks(x,y,t,color,n,spread){
    for(let j=0;j<n;j++){
      const a=j*TAU/n+.32,r=size*(.08+spread*t)*(1-.27*(j%2));
      const dx=Math.cos(a),dy=Math.sin(a);
      ctx.beginPath();ctx.moveTo(x+r*dx,y+r*dy);
      ctx.lineTo(x+(r+size*.17*(1-t))*dx,y+(r+size*.17*(1-t))*dy);
      stroke('#432018bb',4);stroke(color,2);
    }
  }
  function strikeMark(e,k,x,y){
    const id=e.from.id,color=hues[id],a=X(e.from.x),b=Y(e.from.y);
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(y-b,x-a));
    const dist=Math.hypot(x-a,y-b);
    if(id===1){
      for(let i=-1;i<=1;i++){
        ctx.beginPath();ctx.moveTo(-size*.48,i*6+8);
        ctx.quadraticCurveTo(-size*.1,i*6-6,size*.15,i*6-11);
        stroke('#0d4a79',5);stroke(color,3);stroke('#fff',1);
      }
    }else if(id===2||id===6){
      ctx.beginPath();ctx.ellipse(0,0,size*(.16+.4*k),size*(.24+.44*k),0,0,TAU);
      stroke('#5a301a',5);stroke(color,2);
      for(let i=0;i<6;i++){
        const angle=i*TAU/6;
        ctx.save();ctx.rotate(angle);ctx.beginPath();ctx.moveTo(3,0);
        ctx.lineTo(11,-3);ctx.lineTo(size*(id===6?.55:.37),3);stroke('#633a24',3);
        if(id===6)stroke('#ffb449',1.5);ctx.restore();
      }
    }else if(id===5||id===3){
      for(let i=0;i<8;i++){
        const r=(id===5?8:4)*(1-i/11);
        ctx.fillStyle=id===5?(i%2?'#ff7331':'#ffdd56'):(i%2?'#57aada':'#edffff');
        ctx.beginPath();ctx.ellipse(-dist*(.05+i*.108)*(1-k),Math.sin(i*1.4)*3,r*1.7,r,0,0,TAU);ctx.fill();
      }
    }else if(id===4){
      for(let i=-1;i<=1;i++){
        ctx.beginPath();ctx.ellipse(-size*.22,i*(6+6*k),9,3,i*.55,0,TAU);
        ctx.fillStyle=color;ctx.fill();stroke('#2a723e',1);
      }
    }
    ctx.restore();
    if(id!==0)streaks(x,y,k,color,id===6?10:6,.38);
  }
  function fragments(e,k,x,y){
    for(let i=0;i<10;i++){
      const a=i*2.4,r=(.17+.56*k)*size;
      ctx.save();ctx.translate(x+Math.cos(a)*r,y+Math.sin(a)*r+size*(k*k-.3*k));
      ctx.rotate(a+3*k);ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(4,3);ctx.lineTo(-3,6);
      ctx.closePath();ctx.fillStyle=i%3===0?'#fff9c5':e.s?'#ff4854':'#33d9ff';
      ctx.fill();stroke(e.s?'#8b153a':'#09447a',1);ctx.restore();
    }
  }
  function effect(e){
    const age=now-e.born,k=Math.min(1,age/650),x=X(e.x),y=Y(e.y);
    ctx.save();ctx.lineCap='round';ctx.globalAlpha=Math.min(1,(1-k)*2);
    if(e.type==='heal'){
      if(e.from&&!reduced.matches&&age<360){
        const sx=X(e.from.x),sy=Y(e.from.y),p=age/360;
        const px=sx+(x-sx)*p,py=sy+(y-sy)*p;
        ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(px,py);stroke('#56ff9788',3);
        ctx.shadowBlur=10;ctx.shadowColor='#39ff82';ctx.fillStyle='#edfff1';
        ctx.beginPath();ctx.arc(px,py,size*.085,0,TAU);ctx.fill();stroke('#43ff89',2);ctx.shadowBlur=0;
      }
      ring(x,y,size*(reduced.matches?.34:.25+.2*k),'#167651',5);
      ring(x,y,size*(reduced.matches?.34:.25+.2*k),'#8effcf',2);
      if(!reduced.matches)for(let i=-1;i<=1;i++){
        const px=x+size*.26*i,py=y+size*(.38-k*.7)-6*(i===0);
        ctx.beginPath();ctx.moveTo(px-3,py);ctx.lineTo(px+3,py);
        ctx.moveTo(px,py-3);ctx.lineTo(px,py+3);stroke('#197746',4);stroke('#cbffc7',2);
      }
    }else if(e.type==='block')ring(x,y,size*.43,'#94efff',3);
    else if(reduced.matches){
      if(['hit','defeat','break','blast'].includes(e.type))ring(x,y,size*.34,'#ffac67',2);
    }else if(e.type==='strike'&&age<300){
      ctx.globalAlpha=1-(age/300)**2;strikeMark(e,age/300,x,y);
    }else if(e.type==='break')fragments(e,k,x,y);
    else if(e.type==='defeat'){
      ctx.globalAlpha=Math.min(1,Math.max(0,1-(age-80)/360));
      const p=pose({...e,type:'unit',screen:{x,y}},null);
      sprite(ctx,e.id,p.x,p.y+size*(.08+.26*(Math.max(0,age-75)/365)**2),cw*.98,ch*.84,!!e.s);
      streaks(x,y,k,'#fff4c6',9,.55);
    }else if(e.type==='blast'){
      const r=size*(.12+.99*Math.sqrt(k));
      ring(x,y,r,'#8d301dda',5);ring(x,y,r,'#ffd369',3);
      streaks(x,y,k,'#ffb439',12,1);
      for(let i=0;i<7;i++){
        ctx.beginPath();ctx.arc(x+Math.cos(i*2.4)*r*.6,y+Math.sin(i*2.4)*r*.54-k*size*.38,
          size*(.19-.08*k),0,TAU);
        ctx.fillStyle=k<.28?'#ffad2acc':'#56382b70';ctx.fill();
      }
    }else if(['spawn','reveal','spell'].includes(e.type)){
      ring(x,y,size*(.2+k*.56),e.type==='spell'?'#e3bdff':'#fff49a',3);
    }
    ctx.restore();
  }
  return {tactics,gauge,pose,anticipation,effect};
})();
