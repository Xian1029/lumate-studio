/** Bounded literal parser. No expressions, eval, scripts or implicit coercion. */
export function parseNumericAnswer(input:unknown):number{
 if(typeof input==='number'){if(Number.isFinite(input)&&Math.abs(input)<=1000000)return input;throw Error('数值超出范围')}
 if(typeof input!=='string'||input.length>64)throw Error('请填写数值，例如 -2、0.5 或 1/4');
 const text=input.trim().replace(/[−－]/g,'-').replace(/＋/g,'+').replace(/[／⁄]/g,'/').replace(/％/g,'%').replace(/\s+/g,'');
 const decimal='[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)';
 const fraction=text.match(new RegExp('^('+decimal+')/('+decimal+')$'));
 let result:number;if(fraction){const denominator=Number(fraction[2]);if(denominator===0)throw Error('分母不能为 0');result=Number(fraction[1])/denominator}else if(new RegExp('^'+decimal+'%?$').test(text)){result=text.endsWith('%')?Number(text.slice(0,-1))/100:Number(text)}else throw Error('请填写数值、分数或百分数，例如 -2、1/4、25%；不支持算式');
 if(!Number.isFinite(result)||Math.abs(result)>1000000)throw Error('数值超出范围');return result;
}
