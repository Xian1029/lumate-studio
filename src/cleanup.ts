import pg from 'pg';
const db=new pg.Client({connectionString:process.env.DATABASE_URL});
await db.connect();
try{
  const deleted=await db.query("DELETE FROM tutor_messages WHERE created_at < now() - interval '30 days'");
  console.log(`已清理过期导师消息 ${deleted.rowCount??0} 条`);
}finally{await db.end()}
