// Always seed a separate, synthetic database. Never embed local user records.
import {readFileSync, writeFileSync} from 'node:fs';
process.env.DB=':memory:';
process.env.DEMO='1';
process.env.NODE_ENV='development';
delete process.env.ADMIN_PASSWORD;
await import('./seed.js');
const {projects,state,history}=await import('./db.js');
const {output}=await import('./formats.js');
const user={id:1,name:'Demo',role:'Administrator'};
const data={defaultProject:projects(user).find(p=>p.name==='SAP S/4HANA Migration').id,coverage:[],states:{},history:{},sql:{},files:{}};
for (const {id,name} of projects(user)){
    const s=state(user,id);
    data.coverage.push({id,name,total:s.fields.filter(f=>f.side==='Target').length,count:new Set(s.maps.flatMap(m=>m.outputs)).size});
    for (const m of s.maps) data.history[m.id]=history(user,id,m.id);
    data.sql[id]=await output(s,'sql');
    data.files[id]={};
    for(const ext of ['xlsx','csv','json','pdf','sql']) data.files[id][ext]=Buffer.from(await output(s,ext)).toString('base64');
    s.u={id:0,name:'Demo',role:'Viewer'};
    data.states[id]=s;
}
const read=x=>readFileSync('public/'+x,'utf8');
const script=read('icons.js').replace('export default','const icons=')+';\n'+read('engine.js').replaceAll('export ','')+'\n'+read('app.js').replace(/^import .*$/gm,'');
const html=read('index.html').replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+read('style.css')+'</style>').replace('<script type="module" src="/app.js"></script>',()=>'<script type="application/json" id="offline-data">'+JSON.stringify(data).replaceAll('<','\\u003c')+'</script><script type="module">'+script+'</script>');
writeFileSync('Dashboard.html',html);
