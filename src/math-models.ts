// Recipes supply mathematical invariants, not closed rendering templates.
export const mathModels=[
 {id:'equal_parts',label:'等分与分数',objects:['蛋糕','披萨','巧克力','纸片','圆形'],principle:'各份面积相等；部分/整体；保持分母与分格数一致。'},
 {id:'number_line',label:'数轴与有理数',objects:['数字球','楼层','温度','海拔'],principle:'同一刻度上右侧数更大；负号与方向一致；分数和小数按等值位置比较。'},
 {id:'distribution',label:'平均分与平均数',objects:['蛋糕','糖果','水量','成绩数据'],principle:'每人所得=总量/人数；平均数=数据总和/个数；二者的教学目标需区分。'},
 {id:'dynamic_geometry',label:'动态几何',objects:['三角形顶点','四边形','圆'],principle:'由坐标实时计算；三角形内角优先用Studio.math.triangle，排除共线退化；保持角度标注与实际图形一致。',verification:'三角形内角实验的容器标data-math-model="triangle"；三个circle顶点标data-vertex="A|B|C"（cx/cy为实际坐标）；三个可见读数标data-angle="A|B|C"，可见角度和标data-angle-sum。平台按真实顶点坐标独立复算，不能硬编码角度。'},
 {id:'function_plot',label:'函数与坐标',objects:['一次函数','二次函数','运动图像'],principle:'坐标变换明确；采样曲线与公式一致；显示窗口和定义域。'},
 {id:'probability',label:'概率实验',objects:['硬币','骰子','彩球'],principle:'理论概率=有利等可能结果数/总数；频率=实际成功次数/试验次数，不保证每次收敛。'},
 {id:'balance',label:'平衡与等量关系',objects:['砝码','天平','杠杆'],principle:'数量比较只比较同种同质量物品；杠杆按力×力臂比较；负数不是物体负质量。'},
 {id:'spatial_geometry',label:'空间几何',objects:['立方体','长方体','圆柱'],principle:'面积/体积单位区分；展开图和旋转观察与立体结构一致。'},
 {id:'clock',label:'钟表与时分秒',objects:['表盘','时针','分针','秒针'],principle:'秒针一圈为60秒，分针前进一小格；分针一圈为60分，时针前进一大格。时、分、秒必须来自同一钟面状态，三针角度与读数一致；能演示59分59秒到下一整点的进位。若课程只要求分秒可简化，但明确要求时分秒时不能省略时针与小时读数。参数使用英文键和有限数值，默认值在范围内。'}
] as const;
export function relevantMathModels(prompt:string){const patterns=[/分数|切|等分/,/数轴|有理数|正数|负数/,/平均|分配/,/三角形|顶点|几何|内角/,/函数|坐标|抛物线/,/概率|硬币|骰子|彩球/,/平衡|等量|天平|杠杆/,/立方|长方体|圆柱|空间几何/,/钟表|时钟|表盘|秒针|分针/];return mathModels.filter((_,i)=>patterns[i]!.test(prompt));}
