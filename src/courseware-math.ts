// Shared deterministic calculations for generated courseware; no DOM or services.
export function coursewareMath(){
 const finite=(values:number[])=>values.length>0&&values.every(Number.isFinite);
 // SVG cannot represent a full circle with one arc whose endpoints coincide.
 const sectorPath=(cx:number,cy:number,r:number,start:number,end:number)=>{
  if(!finite([cx,cy,r,start,end])||r<=0)throw Error('圆扇形的圆心、半径或角度无效');
  const delta=end-start,turn=2*Math.PI;
  if(Math.abs(delta)>turn+1e-8)throw Error('圆扇形不能超过一整圈');
  if(Math.abs(delta)<1e-10)return '';
  const point=(angle:number)=>[cx+r*Math.cos(angle),cy+r*Math.sin(angle)];
  const [sx,sy]=point(start),[ex,ey]=point(end),sweep=delta>0?1:0;
  if(Math.abs(delta)>=turn-1e-8){const [mx,my]=point(start+delta/2);return `M ${sx} ${sy} A ${r} ${r} 0 1 ${sweep} ${mx} ${my} A ${r} ${r} 0 1 ${sweep} ${sx} ${sy} Z`}
  return `M ${cx} ${cy} L ${sx} ${sy} A ${r} ${r} 0 ${Math.abs(delta)>Math.PI?1:0} ${sweep} ${ex} ${ey} Z`;
 };
 const collapsedSector=(path:string)=>{
  const number='[-+]?(?:\\d*\\.)?\\d+(?:[eE][-+]?\\d+)?';
  if(path.replace(new RegExp(number+'|[MLAZ\\s,]','g'),'').length)return null;
  const t=path.match(new RegExp('[MLAZ]|'+number,'g'))||[];
  if(t.length!==15||t[0]!=='M'||t[3]!=='L'||t[6]!=='A'||t[14]!=='Z')return null;
  const [cx,cy,sx,sy,rx,ry,rotation,large,sweep,ex,ey]=[1,2,4,5,7,8,9,10,11,12,13].map(i=>Number(t[i]));
  if(!finite([cx!,cy!,sx!,sy!,rx!,ry!,rotation!,large!,sweep!,ex!,ey!])||rx!<=0||Math.abs(rx!-ry!)>1e-6||rotation!==0||![0,1].includes(large!)||![0,1].includes(sweep!))return null;
  if(Math.hypot(sx!-ex!,sy!-ey!)>Math.max(1e-7,rx!*1e-6)||Math.abs(Math.hypot(sx!-cx!,sy!-cy!)-rx!)>Math.max(.02,rx!*.001))return null;
  return {cx:cx!,cy:cy!,r:rx!,start:Math.atan2(sy!-cy!,sx!-cx!),large:large!,sweep:sweep!};
 };
 const rightTriangleSquares=(a:number,b:number,scale=26,padding=24)=>{
  if(!finite([a,b,scale,padding])||a<=0||b<=0||scale<=0||scale>100||padding<0||a>100||b>100)throw Error('勾股图形的边长或比例无效');
  const x=padding+a*scale,y=padding+b*scale,A:[number,number]=[x,y],B:[number,number]=[x+b*scale,y],C:[number,number]=[x,y+a*scale];
  const normal:[number,number]=[a*scale,b*scale];
  return {
   viewBox:`0 0 ${2*padding+(2*a+b)*scale} ${2*padding+(a+2*b)*scale}`,
   triangle:[A,B,C],
   aSquare:[[x-a*scale,y],A,C,[x-a*scale,y+a*scale]],
   bSquare:[[x,y-b*scale],[x+b*scale,y-b*scale],B,A],
   cSquare:[B,[B[0]+normal[0],B[1]+normal[1]],[C[0]+normal[0],C[1]+normal[1]],C],
   areas:{a:a*a,b:b*b,c:a*a+b*b}
  };
 };
 return {
  sectorPath,
  collapsedSector,
  rightTriangleSquares,
  wheelSpin(weights:number[],random:number,from=0,turns=3){
   if(!Array.isArray(weights)||!finite(weights)||weights.length>128||weights.some(v=>v<0)||!Number.isFinite(random)||random<0||random>=1||!Number.isFinite(from)||Math.abs(from)>1e6||!Number.isInteger(turns)||turns<1||turns>10)throw Error('转盘权重、随机值或旋转范围无效');
   const total=weights.reduce((s,v)=>s+v,0);if(!Number.isFinite(total)||total<=0)throw Error('转盘需要正的总权重');
   let lower=0,index=0;for(;index<weights.length;index++){const upper=lower+weights[index]!/total;if(weights[index]!>0&&(random<upper||index===weights.length-1))break;lower=upper}
   if(index>=weights.length){index=weights.length-1;while(weights[index]===0)index--;lower=weights.slice(0,index).reduce((s,v)=>s+v,0)/total}
   const size=weights[index]!/total,within=Math.max(.00001,Math.min(.99999,(random-lower)/size)),position=lower+size*within;
   const angle=(360-position*360)%360,current=(from%360+360)%360,to=from+turns*360+(angle-current+360)%360;
   return {index,position,angle,to};
  },
  normalizeFullCircleSector(path:string){const s=collapsedSector(path);return s?.large===1?sectorPath(s.cx,s.cy,s.r,s.start,s.start+(s.sweep?2:-2)*Math.PI):null},
  triangle(points:number[][]){
   if(points.length!==3||points.some(p=>p.length!==2||!finite(p)))throw Error('三角形坐标无效');
   const [a,b,c]=points as [number[],number[],number[]];
   const area=Math.abs((b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!))/2;
   if(area<0.01)return null;
   const angles=points.map((p,i)=>{const q=points[(i+1)%3]!,r=points[(i+2)%3]!,u=[q[0]!-p[0]!,q[1]!-p[1]!],v=[r[0]!-p[0]!,r[1]!-p[1]!];return Math.acos(Math.max(-1,Math.min(1,(u[0]!*v[0]!+u[1]!*v[1]!)/(Math.hypot(...u)*Math.hypot(...v)))))*180/Math.PI});
   const max=Math.max(...angles);return {angles,sum:angles.reduce((s,v)=>s+v,0),area,kind:Math.abs(max-90)<0.05?'直角三角形':max>90?'钝角三角形':'锐角三角形'};
  },
  mean(values:number[]){if(!finite(values))throw Error('平均数需要至少一个有限数值');return values.reduce((s,v)=>s+v,0)/values.length},
  lever(leftForce:number,leftArm:number,rightForce:number,rightArm:number){if(!finite([leftForce,leftArm,rightForce,rightArm])||Math.min(leftForce,leftArm,rightForce,rightArm)<0)throw Error('力和力臂不能为负');const left=leftForce*leftArm,right=rightForce*rightArm;return {left,right,difference:left-right,balanced:Math.abs(left-right)<1e-8}},
  frequency(successes:number,trials:number){if(!Number.isInteger(successes)||!Number.isInteger(trials)||successes<0||trials<successes)throw Error('试验次数无效');return trials===0?null:successes/trials},
  fraction(part:number,whole:number){if(!finite([part,whole])||whole<=0)throw Error('整体必须大于0');return part/whole}
 };
}
