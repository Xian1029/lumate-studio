export function installSeriesExperiment(asset:any){
 const add=(a:any,b:any)=>({op:'add',args:[a,b]}),mul=(a:any,b:any)=>({op:'mul',args:[a,b]}),v=(name:string)=>({var:name});
 const total=add(v('resistance1'),v('resistance2')),current={op:'div',args:[v('voltage'),total]};
 asset.definition.parameters={voltage:{min:1,max:12,default:6,unit:'V'},resistance1:{min:1,max:20,default:3,unit:'Ω'},resistance2:{min:1,max:20,default:3,unit:'Ω'}};
 asset.definition.components=[{type:'series_circuit'}];
 asset.definition.board={version:1,widgets:[{id:'series_model',kind:'series_circuit',title:'串联电路：改变参数，比较读数'}],tasks:[{id:'current_equal',kind:'compare',prompt:'观察回路两处的电流读数，比较I₁与I₂的大小',value:current,right:current},{id:'current_value',kind:'number',prompt:'按当前电压和总电阻计算回路电流（A），可保留两位小数',value:current},{id:'voltage_split',kind:'number',prompt:'按当前图示计算电阻R₂两端电压（V），可保留两位小数',value:mul(current,v('resistance2'))},{id:'total_resistance',kind:'number',prompt:'计算两只电阻串联后的总电阻（Ω）',value:total}]};
 asset.definition.learning_tasks=asset.definition.board.tasks.map((t:any)=>t.prompt);asset.definition.constraints.taskCount=4;asset.definition.validation_rules={kind:'interactive'};
 asset.learningObjectives=['观察同一串联回路各处电流相同','固定电压改变电阻，观察电流如何变化','固定电阻改变电压，观察电流如何变化','根据电阻比例观察串联电压分配'];
 asset.description='通过调节电源电压和两只串联电阻，实时观察电流、总电阻与分压的变化；使用对照示例验证欧姆定律和串联关系。理想直流教学模型，忽略内阻与导线电阻。';
 return asset;
}
