// Trusted adapter: AI supplies validated keyframes, never executable HTML or JS.
// Shares HyperFrames' paused, registered GSAP timeline contract.
export function createLessonTimeline(gsap, animation, {id, onUpdate, onComplete} = {}) {
 if (!gsap?.timeline) throw new Error('动画运行库未加载，请刷新页面重试');
 const states = new Map();
 const timeline = gsap.timeline({paused:true, onUpdate, onComplete});
 for (const object of animation.objects) {
  const initial = object.frames[0];
  const state = {x:initial.x,y:initial.y,scale:initial.scale??1,rotation:initial.rotation??0,opacity:initial.opacity??1};
  states.set(object.id,state);
  for (let i=1;i<object.frames.length;i++) {
   const from=object.frames[i-1],to=object.frames[i];
   const rotation=object.followPath?Math.atan2((to.y-from.y)*3.5,(to.x-from.x)*6.4)*180/Math.PI:to.rotation??0;
   if(object.followPath)timeline.set(state,{rotation},from.at);
   timeline.to(state,{x:to.x,y:to.y,scale:to.scale??1,rotation,opacity:to.opacity??1,duration:to.at-from.at,ease:'none'},from.at);
  }
 }
 for (const [i,stage] of animation.stages.entries()) timeline.addLabel('stage_'+i,stage.at);
 if (typeof window!=='undefined'&&id) {
  window.__timelines=window.__timelines||{};
  window.__timelines[id]?.kill();
  window.__timelines[id]=timeline;
 }
 return {timeline,states,destroy(){timeline.kill();if(typeof window!=='undefined'&&window.__timelines?.[id]===timeline)delete window.__timelines[id]}};
}
