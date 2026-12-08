import pg from 'pg';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});await db.connect();
const rows=[
  ['11111111-1111-4111-8111-111111111111','分数大小比较','通过分数条探索同分母与异分母的大小关系','数学','小学','fraction',['分数比较'],['比较两个分数','解释分数条面积'] ],
  ['22222222-2222-4222-8222-222222222222','杠杆平衡实验','调整力与力臂，预测静态平衡','物理','初中','lever',['力矩','杠杆平衡'],['找出平衡状态','理解力矩'] ],
  ['33333333-3333-4333-8333-333333333333','太阳系探索','转动视角认识八大行星','科学','小学','solar',['太阳系'],['认识八大行星','完成探索题'] ]
] as const;
try {for(const [id,title,description,subject,grade,type,kps,goals] of rows){
  await db.query('BEGIN');try{
    await db.query("INSERT INTO assets(id,title,description,subject,grade,type,status,knowledge_point_ids,learning_objectives) VALUES($1,$2,$3,$4,$5,$6,'published',$7,$8) ON CONFLICT(id) DO NOTHING",[id,title,description,subject,grade,type,kps,goals]);
    const definition={scene:type,components:[],parameters:{},constraints:{},interactions:['parameter_changed','prediction_submitted'],learning_tasks:goals,validation_rules:{kind:type},feedback_rules:{kind:'rule'}};
    await db.query('INSERT INTO asset_versions(asset_id,version,definition) VALUES($1,1,$2) ON CONFLICT(asset_id,version) DO NOTHING',[id,JSON.stringify(definition)]);
    await db.query('COMMIT');
  }catch(e){await db.query('ROLLBACK');throw e}
}}finally{await db.end()}
