import test from 'node:test';import assert from 'node:assert/strict';
import {deriveState} from '../build/learning-state.js';
const base={id:'session',user_id:'user',asset_id:'solar',asset_version:1,type:'solar',knowledge_point_ids:['太阳系'],learning_objectives:['认识行星'],started_at:new Date().toISOString(),completed_at:null,tutor_epoch:2};
const event=(n,type,payload,evaluated_result=null)=>({id:String(n),type,payload,evaluated_result,created_at:new Date(Date.now()+n*100).toISOString()});
test('反复选择已浏览行星，当前对象取最新操作而不是去重列表末项',()=>{
 const events=[event(1,'option_selected',{planet:'土星'}),event(2,'option_selected',{planet:'地球'}),event(3,'prediction_submitted',{planet:'地球',answer:'目前已知存在生命'},{result:'correct',task_id:'planet_exploration'}),event(4,'option_selected',{planet:'土星'})];
 const state=deriveState(base,events.toReversed(),[],null);
 assert.deepEqual(state.scene_state.viewed_planets,['土星','地球']);assert.equal(state.scene_state.selected_planet,'土星');assert.deepEqual(state.current_parameters,{planet:'土星'});assert.equal(state.predictions[0].planet,'地球');assert.equal(state.conversation_epoch,2);
 assert.match(JSON.stringify(state.recent_meaningful_events.at(-1)),/土星/);
});
test('未知行星不作为当前状态，无操作时不编造地球',()=>{
 assert.equal(deriveState(base,[],[],null).scene_state.selected_planet,null);
 const state=deriveState(base,[event(1,'option_selected',{planet:'火星'}),event(2,'option_selected',{planet:'伪造行星'})],[],null);assert.equal(state.scene_state.selected_planet,'火星');
});
test('自由课件零次试验上下文等待作答，小数参数完整恢复',()=>{
 const definition={courseware:{},parameters:{hits:{min:0,max:20,default:0},trials:{min:0,max:20,default:0},a:{min:-10,max:10,default:-2.5}},board:{version:1,widgets:[{id:'note',kind:'note',title:'概率',text:'采样'}],tasks:[{id:'frequency',kind:'number',prompt:'当前频率是多少？',value:{op:'div',args:[{var:'hits'},{var:'trials'}]},ready:{trials:{min:1,max:20}}}]}};
 const b={...base,type:'interactive',definition};const pending=deriveState(b,[],[],null);assert.equal(pending.course_context.graphic_tasks[0].current_value,null);assert.equal(pending.course_context.graphic_tasks[0].can_answer,false);
 const active=deriveState(b,[event(1,'parameter_changed',{hits:1,trials:4,a:-2.4})],[],null);assert.equal(active.current_parameters.a,-2.4);assert.equal(active.course_context.graphic_tasks[0].current_value,.25);assert.equal(active.course_context.graphic_tasks[0].can_answer,true);
});
