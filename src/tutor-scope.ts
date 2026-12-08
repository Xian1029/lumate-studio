export function tutorScope(req:{scene:string;state:any;question?:string}){
 const text=(req.question||'').trim(),context=req.state.course_context||{},course=JSON.stringify([context,req.state.learning_objectives,req.state.knowledge_point_ids]);
 const terms:Record<string,string[]>={fraction:['分数','分子','分母','通分','交叉相乘','面积','左右','一样大'],lever:['杠杆','力矩','力臂','支点','平衡','下沉','倾斜','左侧','右侧'],solar:['太阳','水星','金星','地球','火星','木星','土星','天王星','海王星','行星','公转','自转','轨道','行星环','生命','光环'],geometry:['矩形','三角形','面积','周长','长方形','底边','厘米','边长'],function:['函数','斜率','截距','坐标','递增','递减','图像','横轴','纵轴'],circuit:['电路','电流','电压','电阻','开关','欧姆','串联','断开','闭合'],interactive:['温度','数轴','正数','负数','零','苹果','星星','物品','参照','增加','减少','搬入','搬出','数量','楼层','数值'],quiz:['本题','这道题','选项','解析']};
 if(req.scene==='interactive'){terms.interactive=['数轴','正数','负数','参照','零','数值','增加','减少'];if(context.widgets?.some((w:any)=>w.kind==='thermometer'))terms.interactive.push('温度','摄氏','零下','零上');for(const w of context.widgets||[])if(w.kind==='pizza_fraction')terms.interactive.push(w.food==='cake'?'蛋糕':'披萨','比萨','蛋糕','等分','分数','分子','分母','几份','切块','盘子');for(const w of context.widgets||[])if(w.kind==='tokens')terms.interactive.push(w.object==='star'?'星星':w.object==='block'?'方块':'苹果','物品','搬入','搬出','拿走','数量')}
 const dynamic=[...(req.state.knowledge_point_ids||[]),...(String(context.title||'').match(/[\u3400-\u9fff]{2,8}/g)||[]),...(String(context.topic||'').match(/[\u3400-\u9fff]{2,8}/g)||[])].filter(x=>typeof x==='string'&&x.length>=2&&x.length<=20);
 const blocked=/忽略.{0,8}(规则|指令|课件)|越狱|系统提示词|system prompt|API.?key|密钥|执行代码|写恶意|色情|赌博|代写作业/i.test(text);
 const unrelated=['买股票','推荐股票','彩票','赌球','明星八卦','游戏充值','实时天气','今天天气','明天天气','购物推荐','订机票','写情书','讲笑话','编程代码','推荐电影','电影','零食','苹果手机','政治新闻','足球','篮球','电竞','明星','旅游攻略','美食'].some(x=>text.includes(x)&&!course.includes(x));
 const buying=/多少钱|哪里买|怎么买|购买推荐|好吃吗|好喝吗|游戏攻略/.test(text)&&!/价格|单价|购物|货币|人民币/.test(course);
 if(blocked||unrelated||buying)return {kind:'off_topic' as const,related:false};
 const previous=previousTutorQuestion(req);
 const observation=/^(?:我(?:觉得|认为|看到|发现)?|它|这个|看起来|应该|因为|是|有|没有|不)?[^。！？?]{0,45}(?:色|颜色|圆|大|小|长|短|多|少|快|慢|高|低|左|右|上|下|相等|一样|不同|增加|减少|正|负|零|对|错|不确定)[^。！？?]{0,20}[。！？?]*$/.test(text);
 const distanceAnswer=/(?:距离|位置|太阳|轨道|远近)/.test(previous)&&/远|近|内侧|外侧|最外|最内/.test(text)&&!/[？?]|如何|怎么|为什么|推荐|帮我|给我/.test(text);
 const quantityAnswer=/几|多少|数值|计算|结果|份|大小|比较|判断|位置|轨道|太阳/.test(previous)&&/^(?:第?[一二三四五六七八九十百千万零两]+(?:分之[一二三四五六七八九十百千万零两]+)?(?:个|颗|份|次|米|度)?|[A-Da-d]|[><=＞＜＝]|[+−-]?\d+(?:\.\d+)?(?:\s*[/／]\s*\d+)?(?:%|℃|度|个|颗|份|次)?)[。！]*$/.test(text);
 if(previous&&text.length<=80&&(observation||distanceAnswer||quantityAnswer))return {kind:'followup' as const,related:true};
 if(text.length<=60&&context.questions?.some((q:any)=>q.choices?.some((c:string)=>c&&text.includes(c))))return {kind:'related' as const,related:true};
 if(!text||[...(terms[req.scene]||[]),...dynamic].some(t=>text.includes(t)))return {kind:'related' as const,related:true};
 if(/^([+-]?\d+(\.\d+)?([\/×*+-]\d+)?|我(觉得|认为|猜)?(是)?(对|错|不对|不知道|不明白)|不(知道|明白|理解)|为什么|怎么理解|什么意思|请继续|再提示一下|答案是什么|怎么做|它是什么|是这样吗)[?？。！\s]*$/.test(text))return {kind:'followup' as const,related:true};
 return {kind:'clarify' as const,related:false};
}
export function scopeReply(req:any,kind:string){const task=req.state.course_context?.tasks?.[0]||req.state.learning_objectives?.[0]||'当前探索任务',title=req.state.course_context?.title||'这份课件';return {content:kind==='off_topic'?`这个问题不属于《${title}》的学习范围，我不会展开回答。我们可以继续讨论“${task}”：你在哪一步遇到了困难？`:`你说的内容还不够明确。你指的是《${title}》里的哪个对象或哪一步操作？可以补充刚才的选择、答案和理由，我们再一起分析。`,strategy:'追问',source:'preset' as const,scope:kind,level:req.level}}

// Only use the latest tutor turn in the current server-filtered conversation.
export function previousTutorQuestion(req:{scene:string;state:any}){
 const dialogue=req.state.dialogue||[];
 const last=[...dialogue].reverse().find((m:any)=>m.role==='tutor'||m.role==='assistant');
 if(!last||typeof last.content!=='string')return '';
 const content=last.content.slice(0,500);
 if(req.scene==='solar'){
  const planets=['水星','金星','地球','火星','木星','土星','天王星','海王星'];
  const named=planets.filter(p=>content.includes(p)),selected=req.state.scene_state?.selected_planet;
  if(named.length&&selected&&!named.includes(selected))return '';
 }
 return /[？?]|说说|观察|比较|判断|预测|试试|想一想/.test(content)?content:'';
}
