// Trusted, bounded DOM animation bridge. Generated code remains in its Worker.
// Keep this function self-contained: it is embedded via toString in the sandbox.
export function coursewareMotion(root:Element,complete:(event:any)=>void,reduced:()=>boolean){
 const active=new Map<string,{element:HTMLElement;animation:Animation;request:number;to:number;willChange:string}>();
 const validId=(id:unknown):id is string=>typeof id==='string'&&/^[a-z][a-z0-9_-]{0,29}$/.test(id);
 function cancel(id:string,notify=true){const item=active.get(id);if(!item)return;active.delete(id);item.animation.cancel();item.element.style.willChange=item.willChange;if(notify)complete({id,request:item.request,cancelled:true})}
 return {
  rotate(data:any){
   if(!data||!validId(data.id)||![data.from,data.to,data.duration].every(Number.isFinite)||Math.max(Math.abs(data.from),Math.abs(data.to))>1e7||data.duration<0||data.duration>5000||!Number.isSafeInteger(data.request)||data.request<1)throw Error('旋转动画参数无效');
   const element=root.querySelector('[data-motion="'+data.id+'"]') as HTMLElement|null;
   if(!element)throw Error('没有找到旋转对象：'+data.id);
   cancel(data.id);if(active.size>=8)throw Error('同时运行动画过多');
   const reduce=reduced(),willChange=element.style.willChange;
   element.style.transformOrigin='50% 50%';element.style.transformBox='view-box';element.style.willChange='transform';
   const animation=element.animate([{transform:'rotate('+data.from+'deg)'},{transform:'rotate('+data.to+'deg)'}],{duration:reduce?0:data.duration,easing:'cubic-bezier(.12,.8,.2,1)',fill:'forwards'});
   const item={element,animation,request:data.request,to:data.to,willChange};active.set(data.id,item);
   animation.finished.then(()=>{if(active.get(data.id)!==item)return;active.delete(data.id);element.style.transform='rotate('+((data.to%360+360)%360)+'deg)';animation.cancel();element.style.willChange=willChange;complete({id:data.id,request:data.request,to:data.to,cancelled:false,reducedMotion:reduce})}).catch(()=>{});
  },
  cancel(id:string){if(!validId(id))throw Error('动画对象名称无效');cancel(id)},
  cancelAll(notify=true){for(const id of [...active.keys()])cancel(id,notify)}
 };
}
