// Only existing published-content routes are public; never widen private APIs.
export function isPublicBrowse(method:string,path:string,mine:unknown=false){
 if(method!=='GET'||mine==='1')return false;
 const id='[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
 return ['/api/assets','/api/community/assets','/api/collections'].includes(path)||new RegExp(`^/api/assets/${id}(?:/cover|/remix-info)?$`,'i').test(path)||new RegExp(`^/api/community/assets/${id}(?:/related)?$`,'i').test(path)||new RegExp(`^/api/community/knowledge/${id}/assets$`,'i').test(path)||new RegExp(`^/api/collections/${id}$`,'i').test(path);
}
