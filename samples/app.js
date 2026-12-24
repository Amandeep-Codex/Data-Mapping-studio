import { types, funcs, evaluate, issues, rule, suggest, compareRows, objectTemplates, templateFields, objectColumns, objectScope, s4Platform } from './engine.js';
import icons from './icons.js';
const $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s)), el = id => /** @type {HTMLInputElement & HTMLDialogElement & HTMLFormElement & HTMLSelectElement} */ (document.getElementById(id)), app = el('app'), modal = el('modal');
const h = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const I = (name, c = '') => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="icon ${c}">${icons[name] || ''}</svg>`;
const btn = (text, act, icon = '', cls = '', extra = '') => `<button type="button" class="${cls}" data-act="${h(act)}" ${extra}>${Ior(icon)}${h(text)}</button>`, Ior = n => n ? I(n) : '', ib = (icon, act, title) => btn('', act, icon, 'plain', `title="${h(title)}" aria-label="${h(title)}"`), tag = s => `<span class="tag ${['Published', 'Approved', 'Validated', 'Active', 'Pass'].includes(s) ? 'good' : /Review|Warning/.test(s) ? 'warn' : ''}">${h(s)}</span>`;
const option = (v, t, x) => `<option value="${h(v)}" ${String(x) === String(v) ? 'selected' : ''}>${h(t)}</option>`, opts = (a, x) => a.map(v => option(v, v, x)).join(''), field = (name, label, value = '', values = null, c = '') => `<label class="${c}">${h(label)}${values === 'area' ? `<textarea name="${name}">${h(value)}</textarea>` : Array.isArray(values) ? `<select name="${name}">${opts(values, value)}</select>` : `<input name="${name}" type="${values || 'text'}" value="${h(value)}">`}</label>`;
const table = (cols, rows) => rows.length ? `<div class="scroll"><table><thead><tr>${cols.map(x => `<th>${h(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<div class="empty">No matching records.</div>';
const names = ['Dashboard', 'Projects', 'Source Systems', 'Target Systems', 'Schema Repository', 'Mapping Studio', 'Transformation Library', 'Lookup Tables', 'Data Validation', 'Data Lineage', 'Review and Approvals', 'Reports and Exports', 'Version History', 'Administration', 'Settings'];
const symbols = 'LayoutDashboard FolderKanban Database Server Layers3 Workflow SquareFunction TableProperties ShieldCheck GitFork ClipboardCheck FileDown History Users Settings'.split(' ');
const brand = `<div class="brand"><div class="logo">${I('Waypoints')}</div><span>Data Mapping Studio</span></div>`;
let s, p, page = 0, view = 0, source, target, src, dst, maps, lists, problems, by, manage, edit, review, zoom = 1, filter = 'All fields', term = '', num = 0, selected = new Set(), current = {}, tab = 0, undo = [], redo = [], timer, wide = false, sort = 'id', desc = false;
const offline = document.getElementById('offline-data');
const snapshot = offline ? JSON.parse(offline.textContent) : null;

let pairId=0;
const businessObject=id=>s.objects.find(o=>o.id===id);
const pairLabel=x=>businessObject(x.source).name+' → '+businessObject(x.target).name;
const pairById=id=>s.pairs.find(x=>x.id===id);
const canPair=()=>edit||!!snapshot;
const canCatalog=()=>manage||!!snapshot;
function choosePair(id){
    pairId=+id;
    src=dst=picked=null;
    undo=[]; redo=[]; view=0;
    go(5);
}
function applyScope(){
    const scoped=[5,8,9,10,11,12].includes(page);
    const pair=scoped&&pairById(pairId);
    let data=pair?objectScope(s,pairId):s;
    if(scoped&&pairId===-1){
        data={...s,fields:s.fields.filter(f=>!s.objects.some(o=>o.sid===f.sid&&o.tables.includes(f.tbl))||s.maps.some(m=>!m.pairId&&[...m.inputs,...m.outputs].includes(f.id))),maps:s.maps.filter(m=>!m.pairId)};
    }
    source=data.fields.filter(f=>f.side==='Source');
    target=data.fields.filter(f=>f.side==='Target');
    maps=data.maps;
    problems=issues(data.fields,maps,lists);
    if(snapshot)edit=!!pair&&page===5;
}
function objectActions(){
    return `<div class="actions">${canCatalog()?btn('Source object','object:Source','Plus')+btn('Target object','object:Target','Plus'):''}${canPair()?btn('Map objects','pair','Workflow','primary'):''}</div>`;
}
function objectDirectory(){
    const rows=s.pairs.map(pair=>{
        const a=businessObject(pair.source), b=businessObject(pair.target);
        const scope=objectScope(s,pair.id), cols=scope.fields.filter(f=>f.side==='Target');
        const n=new Set(scope.maps.filter(m=>m.type!=='Intentionally unmapped').flatMap(m=>m.outputs)).size;
        return [btn(a.name,'pick:'+pair.id,'Layers3','plain'),h(a.system),I('ArrowRight','teal'),h(b.name),tag(b.system),`${n} / ${cols.length}`,h(pair.rule),btn('Open','pick:'+pair.id,'ArrowRight')];
    });
    return `<div class="panel"><div class="spread heading"><div><h2>Object mappings</h2><p>${s.objects.filter(o=>o.side==='Source').length} source objects · ${s.objects.filter(o=>o.side==='Target').length} SAP S/4HANA objects</p></div>${objectActions()}</div>${rows.length?table(['Source object','Source system','','Target object','Target system','Fields mapped','Business rule','Field rules'],rows):'<p>Add a source object and an SAP S/4HANA target object, then select Map objects.</p>'}${s.maps.some(m=>!m.pairId)?btn('Open existing table mappings','pick:-1','Table2'):''}</div>`;
}
function scopeBar(){
    if(!s.pairs.length)return '';
    return `<div class="panel actions scope-bar">${btn('All object mappings','pick:0','Layers3')}<select aria-label="Object mapping" id="objectPair">${option(0,'Select object mapping',pairId)}${s.pairs.map(x=>option(x.id,businessObject(x.source).system+' · '+pairLabel(x)+' · '+businessObject(x.target).system,pairId)).join('')}</select>${canPair()?btn('Map objects','pair','Plus'):''}<span class="muted">${h(pairById(pairId)?.rule)}</span></div>`;
}
function objectCatalog(side){
    return `<br><div class="spread heading"><h2>${side} objects</h2>${canPair()?btn('Map objects','pair','Workflow'):''}</div>`+
    table(['Object','System','Tables','Mappings','Description','Action'],s.objects.filter(o=>o.side===side).map(o=>{
        const pairs=s.pairs.filter(x=>[x.source,x.target].includes(o.id));
        return [h(o.name),h(o.system),h(o.tables.join(', ')),pairs.map(x=>btn(pairLabel(x),'pick:'+x.id)).join(' ')||'Unmapped',h(o.description),canPair()?btn('Map object','pair:'+o.id,'Workflow'):''];
    }));
}
function addObject(side){
    const isTarget=side==='Target';
    const systems=s.systems.filter(x=>x.side===side&&(!isTarget||x.type===s4Platform));
    if(!systems.length){
        const system=isTarget?{name:s4Platform,type:s4Platform,side}:{name:'Legacy ERP',type:'SAP',side};
        return form('Set up '+side.toLowerCase()+' system',field('name','System name',system.name)+`<p>Platform · ${system.type}</p>`,async v=>{
            await save('system',{...system,name:v.name,environment:s.project.environment});
            addObject(side);
        },'Create system and continue');
    }
    form('Add '+side.toLowerCase()+' object',`<label class="wide">${isTarget?s4Platform:'Source system'}<select name="sid">${systems.map(x=>option(x.id,x.name,systems[0].id)).join('')}</select></label>`+
        field('template','Start from','Custom',['Custom',...Object.keys(objectTemplates)])+field('name','Object name')+
        field('description','Business description','','text','wide')+
        field('mode','Structure','New table',['New table','Existing tables'],'wide')+
        '<div class="wide stack" id="structure"></div>',async (v,f)=>{
            const data={sid:+v.sid,name:v.name.trim(),description:v.description};
            if(!data.name)throw Error('Enter an object name');
            if(v.mode==='New table'){
                objectColumns(v.columns);
                await save('object',{...data,table:v.table.trim(),columns:v.columns});
            }else{
                await save('object',{...data,tables:new FormData(f).getAll('tables')});
            }
            go(isTarget?3:2);
        },'Add object');
    const editor=/** @type {HTMLFormControlsCollection & Record<string, HTMLInputElement>} */ (el('editor').elements);
    const tableName=()=>(isTarget?'S4_':'SRC_')+editor.name.value.toUpperCase().replace(/[^A-Z0-9]+/g,'_');
    function structure(){
        const tables=[...new Set(s.fields.filter(f=>f.sid===+editor.sid.value).map(f=>f.tbl))];
        el('structure').innerHTML=editor.mode.value==='New table'?
            field('table','Table name',tableName())+field('columns','Columns · one name and type per line',templateFields(editor.template.value),'area')+
            '<small>Editable examples. The first column is the required key. Confirm names and types against your migration template.</small>':
            tables.map(t=>`<label class="row"><input type="checkbox" name="tables" value="${h(t)}">${h(t)}</label>`).join('')||'<p>No imported tables in this system. Select New table.</p>';
    }
    editor.sid.onchange=editor.mode.onchange=structure;
    editor.template.onchange=()=>{editor.name.value=editor.template.value==='Custom'?'':editor.template.value;structure()};
    editor.name.oninput=()=>{if(editor.table)editor.table.value=tableName()};
    structure();
}
function mapObjects(id){
    const left=s.objects.filter(o=>o.side==='Source'),right=s.objects.filter(o=>o.side==='Target');
    if(!left.length||!right.length)return pop('Map objects','<p>Add a source object and a target object before pairing them.</p>'+objectActionsForMissing());
    function objectActionsForMissing(){return canCatalog()?btn('Add source object','object:Source','Plus')+btn('Add target object','object:Target','Plus'):'Ask a data architect to add the objects.'}
    const base=businessObject(+id);
    const select=(arr,key,title)=>`<label class="wide">${title}<select name="${key}">${arr.map(o=>option(o.id,o.name+' · '+o.system,base?.side===o.side?base.id:arr.find(x=>x.name===base?.name)?.id)).join('')}</select></label>`;
    form('Map business objects',select(left,'source','Source object')+select(right,'target','SAP S/4HANA target object')+field('rule','Object-level business rule','','area','wide'),async v=>{
        const source=+v.source,target=+v.target;
        if(s.pairs.some(x=>x.source===source&&x.target===target))throw Error('These objects are already mapped. Open the existing pair.');
        await save('pair',{source,target,rule:v.rule});
        choosePair(s.pairs.find(x=>x.source===source&&x.target===target).id);
    },'Save object mapping');
    const formEl=/** @type {HTMLFormControlsCollection & Record<string, HTMLInputElement>} */ (el('editor').elements);
    formEl.source.onchange=()=>{
        const match=right.find(x=>x.name===businessObject(+formEl.source.value).name);
        if(match)formEl.target.value=match.id;
    };
    if(!base)formEl.source.dispatchEvent(new Event('change'));
}


function saveLocal(action,data){
    const state=structuredCloneSafe(s);
    const next=rows=>rows.reduce((max,x)=>Math.max(max,x.id),10000)+1;
    const unique=(rows,name)=>!rows.some(x=>x.name.toLowerCase()===name.toLowerCase());
    if(action==='system'){
        if(!data.name.trim()||!unique(state.systems.filter(o=>o.side===data.side),data.name))throw Error('Choose a unique system name');
        state.systems.push({...data,id:next(state.systems)});
    }else if(action==='object'){
        const sys=state.systems.find(x=>x.id===data.sid);
        if(!unique(state.objects.filter(o=>o.sid===sys.id),data.name))throw Error('Object already exists in this system');
        if(data.table){
            if(!/^[A-Za-z_]\w*$/.test(data.table)||state.fields.some(f=>f.sid===sys.id&&f.tbl===data.table))throw Error('Choose a unique table name');
            for(const column of objectColumns(data.columns))state.fields.push({...column,id:next(state.fields),tbl:data.table,sid:sys.id,system:sys.name,side:sys.side,version:1});
        }else if(!data.tables?.length)throw Error('Choose at least one table');
        state.objects.push({...data,id:next(state.objects),side:sys.side,system:sys.name,platform:sys.type,tables:data.table?[data.table]:data.tables});
    }else if(action==='pair'){
        state.pairs.push({...data,id:next(state.pairs),author:'Demo'});
    }else if(action==='map'&&pairId>0){
        const scope=objectScope(state,pairId);
        for(const d of data){
            if(!d.outputs.length||[...d.inputs,...d.outputs].some(id=>!scope.fields.some(f=>f.id===id)))throw Error('Choose fields from this object pair');
            if(state.maps.some(m=>m.pairId===pairId&&m.id!==d.id&&m.outputs.some(id=>d.outputs.includes(id))))throw Error('Target already mapped');
            const old=state.maps.find(m=>m.id===d.id);
            const saved={...d,id:old?.id||next(state.maps),pairId,version:(old?.version||0)+1,status:'Draft',actor:'Demo',created:new Date().toISOString()};
            if(old)Object.assign(old,saved);else state.maps.push(saved);
        }
    }else if(action==='workflow'&&data.every(m=>m.status==='Archived')){
        state.maps=state.maps.filter(m=>!data.some(d=>d.id===m.id));
    }else throw Error('Start the live app for this operation.');
    state.localChanges=true;
    state.productGroupSeeded=true;
    localStorage['studio.objects.v1.'+p]=JSON.stringify(state);
    snapshot.states[p]=state;
    return p;
}
function structuredCloneSafe(data){return JSON.parse(JSON.stringify(data))}


const api = async (path, data) => {
    if (snapshot) {
        const url = new URL(path, 'https://studio.invalid/');
        const project = +url.searchParams.get('p') || snapshot.defaultProject || 1;
        if(path==='save')return saveLocal(data.action,data.data);
        if (path === 'api/dashboard') return snapshot.coverage.map(x=>{
            const cached=localStorage['studio.objects.v1.'+x.id];
            if(!cached)return x;
            const local=JSON.parse(cached);
            return {...x,total:local.fields.filter(f=>f.side==='Target').length,count:new Set(local.maps.flatMap(m=>m.outputs)).size};
        });
        if (url.pathname === '/state') {
            const local=localStorage['studio.objects.v1.'+project];
            const base=snapshot.states[project];
            if(!local)return base;
            const stored=JSON.parse(local);
            if(!stored.productGroupSeeded&&project===snapshot.defaultProject){
                const rule=base.maps.find(m=>m.expression?.includes("PRODUCT_GROUP = '0001'"));
                if(rule&&!stored.maps.some(m=>m.id===rule.id||m.pairId===rule.pairId&&m.outputs.includes(rule.outputs[0]))){
                    stored.maps.push(rule);
                    stored.samples.push(...base.samples.filter(r=>r._objectPair===rule.pairId));
                }
                stored.productGroupSeeded=true;
                localStorage['studio.objects.v1.'+project]=JSON.stringify(stored);
            }
            return stored;
        }
        if (url.pathname === '/history') {
            const rows=snapshot.history[url.searchParams.get('id')];
            if(!rows||s.localChanges)throw Error('Version history requires the live application for offline edits.');
            return rows;
        }
        if (url.pathname === '/export') return snapshot.sql[project];
        throw Error('Offline sample is read-only. Open Start Studio.command for live access.');
    }
    document.body.classList.add('loading');
    try {
        let r = await fetch('/' + path, data === undefined ? {} : { method: 'POST', headers: { 'X-Studio': '1' }, body: data instanceof File ? data : JSON.stringify(data) });
        if (!r.ok) {
            let { error } = await r.json();
            if (r.status === 401)
                login();
            else if (r.status === 403 && path.startsWith('state')) {
                login();
                throw Error('No project access. Ask an administrator to assign you.');
            }
            ;
            throw Error(error);
        }
        return path.startsWith('export') ? r.text() : r.json();
    }
    finally {
        document.body.classList.remove('loading');
    }
};
function toast(m) { clearTimeout(timer); let x = modal.open ? el('notice') : el('toast'); x.textContent = m; timer = setTimeout(() => x.textContent = '', 4400); }
window.addEventListener('unhandledrejection', e => { e.preventDefault(); toast(e.reason.message); });
function pop(title, content, drawer = false) {
    modal.className = drawer ? 'drawer' : '';
    modal.innerHTML = `<div class="spread dialogHead"><h2>${h(title)}</h2>${ib('X', 'close', 'Close')}</div><div id="notice" role="alert"></div><div class="content">${content}</div>`;
    if (!modal.open)
        modal.showModal();
}
function form(title, content, fn, submit = 'Save') {
    pop(title, `<form id="editor" class="form">${content}<div class="wide actions">${btn('Cancel', 'close')}<button class="primary">${submit}</button></div></form>`);
    el('editor').onsubmit = async (e) => { e.preventDefault(); await fn(Object.fromEntries(new FormData(/** @type {HTMLFormElement} */ (e.target))), e.target); };
}
function login() {
    modal.close();
    app.innerHTML = `<div class="login"><form id="auth" class="panel">${brand}<p>Sign in to your mapping workspace</p>${field('name', 'Username')}${field('password', 'Password', '', 'password')}<button class="primary">Sign in ${I('ArrowRight')}</button></form></div>`;
    el('auth').onsubmit = async (e) => { e.preventDefault(); await api('login', Object.fromEntries(new FormData(/** @type {HTMLFormElement} */ (e.target)))); await load(); };
}
async function load(id = 0, chunk = id === p ? s?.window?.page : 0, query = id === p ? s?.window?.search : '') {
    s = await api('state?p=' + id + '&page=' + (chunk || 0) + '&search=' + encodeURIComponent(query || ''));
    if (p !== s.project.id) {
        pairId=0; picked=null;
        undo = [];
        redo = [];
        src = dst = null;
        term = '';
        num = 0;
        filter = 'All fields';
    }
    p = s.project.id;
    source = s.fields.filter(f => f.side === 'Source');
    target = s.fields.filter(f => f.side === 'Target');
    by = new Map(s.fields.map(f => [f.id, f]));
    maps = s.maps;
    lists = s.resources.filter(r => r.kind === 'lookup');
    problems = issues(s.fields, maps, lists);
    manage = !snapshot && ['Administrator', 'Data Architect'].includes(s.u.role);
    edit = !snapshot && (manage || s.u.role === 'Data Analyst');
    review = !snapshot && ['Administrator', 'Reviewer'].includes(s.u.role);
    selected.clear();
    render();
}
async function save(action, data) {
    if(action==='map'&&pairId>0&&[5,8,9,10,11,12].includes(page)){
        if(data.some(m=>m.pairId&&m.pairId!==pairId))throw Error('Select the matching object pair before importing these rules.');
        data=data.map(m=>({...m,pairId}));
    }
    let id = await api('save', { p, rev: s.project.rev, action, data });
    modal.close();
    await load(id);
    toast('Changes saved');
}
const mapBy = id => maps.find(m => m.id === +id), output = id => maps.find(m => m.outputs.includes(+id)), namesOf = ids => ids.map(id => by.get(id)?.name || 'Removed').join(', '), errors = id => problems.filter(x => x.id === id && x.severity === 'Error'), pending = m => m.status.includes('Review');
const mapped = () => new Set(maps.filter(m => m.type !== 'Intentionally unmapped').flatMap(m => m.outputs).filter(i => by.has(i))), pct = () => Math.round(mapped().size * 100 / (target.length || 1));
function go(i) { page = +i; modal.close(); term = ''; filter = 'All fields'; num = 0; selected.clear(); wide = false; render(); }
function render() {
    applyScope();
    let y = $('main')?.scrollTop || 0;
    app.innerHTML = `<div class="shell ${localStorage.collapsed === '1' ? 'small' : ''}"><aside>${brand}${names.map((n, i) => `${({ 0: '<h5>WORKSPACE</h5>', 2: '<h5>DATA CATALOG</h5>', 5: '<h5>MAPPING</h5>', 10: '<h5>GOVERNANCE</h5>', 13: '<div class="foot">' })[i] || ''}${btn('', `go:${i}`, symbols[i], page === i ? 'active' : '', `title="${n}" aria-label="${n}"`).replace('</button>', `<span>${n}</span></button>`)}`).join('')}</div></aside><div class="grow"><header class="top">${ib('PanelLeft', 'collapse', 'Toggle navigation')}<div class="divider"></div>${I('FolderClosed', 'teal')}<select aria-label="Current project" id="project">${s.ps.map(x => option(x.id, x.name, p)).join('')}</select><div class="grow"></div><button class="search" data-act="search">${I('Search')}Search workspace <kbd>⌘ K</kbd></button>${ib(document.body.classList.contains('dark') ? 'Sun' : 'Moon', 'theme', 'Switch theme')}<span class="help">${ib('CircleHelp', 'help', 'Help')}</span><span class="dot">${ib('Bell', 'alerts', 'Notifications')}</span><div class="divider"></div><button class="plain user" data-act="profile"><span class="avatar">${h(s.u.name.slice(0, 2).toUpperCase())}</span><span>${h(s.u.name)} ${I('ChevronDown')}</span></button></header><main></main></div></div>`;
    el('project').onchange = () => load(+el('project').value);
    $('main').innerHTML = `<div class="spread heading"><div><div class="row"><h1>${names[page]}</h1>${snapshot ? tag('Offline demo · Local objects') : ''}${page === 5 ? tag(s.project.environment || 'Development') : ''}</div>${page === 5 && (pairId||!s.objects.length) ? `<p>${h(s.project.name)} &nbsp; / &nbsp; ${h(source[0]?.tbl || 'Source')} → ${h(target[0]?.tbl || 'Target')}</p>` : ''}</div><div class="actions">${page === 5 && (pairId||!s.objects.length) ? `${btn('Preview data', 'preview', 'Play')}${btn('Validate', 'go:8', 'ShieldCheck')}${edit && !snapshot ? btn('Submit for review', 'submit', 'Send', 'primary') : ''}` : ''}</div></div>${s.window ? `<div class="panel actions">Window ${s.window.page + 1} of ${s.window.pages} · ${s.window.total} mappings total ${ib('ChevronLeft', 'backPage', 'Previous window')}${ib('ChevronRight', 'forwardPage', 'Next window')}<input id="largeSearch" value="${h(s.window.search)}" placeholder="System, table or field">${btn('Find', 'pageSearch')}<small>Views and counts reflect loaded fields. Exports and approval use the entire project.</small></div>` : ''}<div id="body"></div>`;
    const body = el('body');
    if (page === 5)
        studio();
    else if (page === 0)
        dashboard();
    else if ([1, 2, 3, 4, 6, 7, 13, 14].includes(page))
        catalog();
    else
        governance();
    if ([5,8,9,10,11,12].includes(page)&&s.pairs.length&&(page!==5||pairId)){
        body.insertAdjacentHTML('beforebegin',scopeBar());
        el('objectPair').onchange=()=>choosePair(el('objectPair').value);
    }
    if (snapshot) {
        for (const link of document.querySelectorAll('a[href^="/export"]')) {
            const ext = new URL(link.getAttribute('href'), 'https://studio.invalid').searchParams.get('ext');
            link.setAttribute('href','data:application/octet-stream;base64,'+snapshot.files[p][ext]);
            link.setAttribute('download','Mapping-'+p+'.'+ext);
        }
    }
    $('main').scrollTop = y;
}
function studio() {
    if(s.objects.length&&!pairId){el('body').innerHTML=objectDirectory();return}
    if(!s.objects.length&&!el('businessStart'))el('body').insertAdjacentHTML('beforebegin','<div id="businessStart" class="panel spread"><h3>Business objects</h3>'+objectActions()+'</div>');
    el('body').innerHTML = `<div class="panel workspace ${wide ? 'fullscreen' : ''}"><div class="tool"><div class="tabs">${['Visual mapping', 'Spreadsheet', 'Target-centric'].map((v, i) => btn(v, 'view:' + i, ['Workflow', 'Table2', 'ListTree'][i], view === i ? 'selected' : '')).join('')}</div><div class="actions">${edit ? btn('Auto-map', 'suggest', 'Sparkles') + btn('New mapping', 'new', 'Plus', 'primary') : ''}</div></div>
 <div class="summary"><span><b>${mapped().size} / ${target.length}</b> fields mapped</span><div class="meter"><i style="width:${pct()}%"></i></div><b class="teal">${pct()}%</b><div class="divider"></div><span>${I('CircleCheck', 'teal')} <b>${maps.filter(m => ['Approved', 'Published'].includes(m.status)).length}</b> Approved</span><span>${I('Clock3')} <b>${maps.filter(pending).length}</b> In review</span><span>${I('TriangleAlert')} <b>${problems.length}</b> Issues</span><div class="grow"></div>${view === 0 ? `${ib('Search', 'findField', 'Find a field')}${ib('Undo2', 'undo', 'Undo')}${ib('Redo2', 'redo', 'Redo')}${ib('Maximize2', 'wide', 'Full screen')}` : ''}</div><div id="work"></div></div>`;
    if (view)
        grid();
    else
        canvas();
}
function tables(a) { return [...new Set(a.map(f => f.sid + ':' + f.tbl))]; }
function canvas() {
    if (!target.length || !source.length) {
        el('work').innerHTML = `<div class="empty">Register systems and add source and target fields to start mapping.<p>${btn('Schema Repository', 'go:4', 'Layers3')}</p></div>`;
        return;
    }
    if (!tables(source).includes(src))
        src = tables(source)[0];
    if (!tables(target).includes(dst))
        dst = tables(target)[0];
    let A = source.filter(f => f.sid + ':' + f.tbl === src), B = target.filter(f => f.sid + ':' + f.tbl === dst);
    let w = Math.max(850, el('work').clientWidth - 2), height = 137 + 35 * Math.max(A.length, B.length), Y = i => 121.5 + 35 * i;
    let card = (a, c) => `<section class="card ${c}"><div class="cardHead"><div class="spread"><span class="eyebrow">${I(c === 'source' ? 'Database' : 'Server')} &nbsp;${c}</span><small class="clip">${h(a[0].system)}</small></div><div class="spread" style="margin-top:7px"><select id="${c}" aria-label="${c} table">${tables(c === 'source' ? source : target).map(k => option(k, k.slice(k.indexOf(':') + 1), a[0].sid + ':' + a[0].tbl)).join('')}</select>${tag(a.length)}</div></div>${a.map(f => {
        let m = output(f.id), left = c === 'source';
        return `<button class="field" draggable="${left && edit}" data-act="field:${f.id}" id="f${f.id}" title="${h(f.name + ' · ' + f.type + ' · ' + (f.sample || m?.status || 'Unmapped'))}">${I(f.pk ? 'KeyRound' : /NUM|INT|DEC/i.test(f.type) ? 'Hash' : /DATE|TIME/.test(f.type) ? 'CalendarDays' : 'Type', f.pk ? 'key' : '')}<span class="grow">${h(f.name)}${!left && f.required ? '<b class="bad"> *</b>' : ''}</span><small>${h(f.type)}</small>${left ? '' : I(!m ? 'Circle' : errors(m.id).length ? 'CircleAlert' : 'CircleCheck', !m ? '' : errors(m.id).length ? 'bad' : 'ok')}</button>`;
    }).join('')}</section>`;
    let links = '', nodes = '';
    B.forEach((f, i) => {
        let m = output(f.id);
        if (!m)
            return;
        let direct = m.type === 'Direct', lookup = m.type === 'Lookup', color = errors(m.id).length ? '#e0525e' : direct ? '#4682ed' : lookup ? '#0cab99' : '#9563dd', y = Y(i);
        let line = (x, a, b, c) => `<path d="M${x},${a} C${(x + b) / 2},${a} ${(x + b) / 2},${c} ${b},${c}" stroke="${color}"/><circle cx="${x}" cy="${a}" r="3.5" fill="${color}"/><circle cx="${b}" cy="${c}" r="3.5" fill="${color}"/>`;
        for (let id of m.inputs) {
            let j = A.findIndex(f => f.id === id);
            if (j >= 0)
                links += line(w * .35, Y(j), w * .5, y);
        }
        links += line(w * .5, y, w * .65, y);
        let label = ({ 'Many-to-one': 'Concat', 'Transformation': 'Transform', 'System generated': 'Timestamp' })[m.type] || m.type;
        nodes += btn(label, 'edit:' + m.id, direct ? 'ArrowRight' : lookup ? 'Search' : m.type === 'Conditional' ? 'GitBranch' : 'SquareFunction', 'node ' + (errors(m.id).length ? 'bad' : direct ? '' : lookup ? 'green' : 'purple'), `style="top:${y}px" title="${h(namesOf(m.inputs) + ' → ' + f.name + ' · ' + m.status + ' · ' + (m.expression || m.type))}"`);
    });
    el('work').innerHTML = `<div class="canvas"><div style="width:${w * zoom}px;height:${height * zoom}px;margin:auto"><div class="stage" style="width:${w}px;height:${height}px;transform:scale(${zoom})">${card(A, 'source')}${card(B, 'target')}<svg class="wire" width="${w}" height="${height}">${links}</svg>${nodes}</div></div></div><div class="legend"><span><i style="color:#4682ed"></i>Direct</span><span><i style="color:#9563dd"></i>Transformation</span><span><i style="color:#0cab99"></i>Lookup</span><span>${I('CircleCheck', 'teal')} Mapped</span><div class="grow"></div>${ib('Minus', 'minus', 'Zoom out')}${Math.round(zoom * 100)}%${ib('Plus', 'plus', 'Zoom in')}${ib('Scan', 'fit', 'Fit to screen')}</div>`;
    el('source').onchange = e => { src = /** @type {HTMLInputElement} */ (e.target).value; canvas(); };
    el('target').onchange = e => { dst = /** @type {HTMLInputElement} */ (e.target).value; canvas(); };
    $$('.source .field').forEach(b => b.ondragstart = e => e.dataTransfer.setData('text/plain', b.id.slice(1)));
    $$('.target .field').forEach(b => { b.ondragover = e => e.preventDefault(); b.ondrop = e => { e.preventDefault(); let id = +e.dataTransfer.getData('text/plain'); if (by.get(id)?.side === 'Source')
        draft(id, +b.id.slice(1)); }; });
    $$('.node').forEach(b => b.onmouseenter = b.onfocus = () => { let m = mapBy(b.dataset.act.split(':')[1]); for (let id of [...m.inputs, ...m.outputs])
        el('f' + id)?.classList.add('on'); });
    $$('.node').forEach(b => b.onmouseleave = b.onblur = () => $$('.field.on').forEach(x => x.classList.remove('on')));
}
const columns = ['Source system', 'Source database', 'Source schema', 'Source table', 'Source column', 'Source type', 'Source length', 'Target system', 'Target database', 'Target schema', 'Target table', 'Target column', 'Target type', 'Target length', 'type', 'expression', 'business', 'join', 'filter', 'lookup', 'default', 'nulls', 'validation', 'Mandatory', 'status', 'owner', 'reviewer', 'Comments', 'version', 'created'];
function details(m) {
    let r = { ...m, Mandatory: m.outputs.some(i => by.get(i)?.required) ? 'Yes' : 'No', Comments: s.comments.filter(c => c.mapping === m.id).map(c => c.note).join(' / ') };
    for (let side of ['Source', 'Target'])
        for (let k of ['system', 'database', 'schema', 'table', 'column', 'type', 'length'])
            r[side + ' ' + k] = m[side === 'Source' ? 'inputs' : 'outputs'].map(id => { let f = by.get(id); return f?.[({ table: 'tbl', column: 'name' })[k] || k] ?? s.systems.find(x => x.id === f?.sid)?.[k]; }).join(', ');
    return r;
}
function grid() {
    let hidden = JSON.parse(localStorage.hidden || '[]'), cols = columns.filter(k => !hidden.includes(k));
    let rows = view === 1 ? maps.map(details) : target.map(f => ({ ...output(f.id), f }));
    rows = rows.filter(m => {
        let ids = m.f ? [m.f.id] : m.outputs;
        return JSON.stringify(m).toLowerCase().includes(term.toLowerCase()) && ({ 'All fields': true, Mapped: !!m.id, Unmapped: !m.id, Mandatory: ids.some(id => by.get(id)?.required), Invalid: problems.some(x => x.field === m.f?.id && x.field || x.id && x.id === m.id), 'In review': !!m.id && pending(m), Approved: m.status === 'Approved' })[filter];
    });
    if (view === 1)
        rows.sort((a, b) => String(a[sort]).localeCompare(String(b[sort]), undefined, { numeric: true }) * (desc ? -1 : 1));
    num = Math.min(num, Math.max(0, Math.ceil(rows.length / 50) - 1));
    let slice = rows.slice(num * 50, num * 50 + 50);
    el('work').innerHTML = `<div class="actions" style="padding:12px"><input id="term" placeholder="Search fields…" value="${h(term)}"><select id="filter">${opts(['All fields', 'Mapped', 'Unmapped', 'Mandatory', 'Invalid', 'In review', 'Approved'], filter)}</select>${view === 1 ? btn('Columns', 'columns', 'Columns3') : ''}${btn('Save view', 'saveView')}${localStorage.filterView ? btn('Load view', 'loadView') : ''}${edit ? btn('Bulk edit', 'bulk') + btn('Delete', 'delete', 'Trash2') : ''}<div class="grow"></div>${rows.length} records ${ib('ChevronLeft', 'prev', 'Previous')} ${num + 1} ${ib('ChevronRight', 'next', 'Next')}</div>` +
        table(view === 1 ? ['Mapping ID', ...cols] : ['Target field', 'Type', 'Source fields', 'Transformation', 'Status', 'Action'], slice.map(m => {
            let box = m.id ? `<input type="checkbox" data-select="${m.id}" ${selected.has(m.id) ? 'checked' : ''}>` : '';
            return view === 1 ? [box + btn('M-' + m.id, 'edit:' + m.id, '', errors(m.id).length ? 'bad' : 'plain'), ...cols.map(k => k === 'status' ? tag(m[k]) : edit && ['business', 'expression', 'owner', 'reviewer', 'filter', 'join', 'default', 'notes', 'nulls', 'validation', 'lookup'].includes(k) ? `<input data-cell="${m.id}" data-key="${k}" value="${h(m[k])}">` : h(m[k]))] : [box + h(m.f.tbl + '.' + m.f.name) + (m.f.required ? ' *' : ''), h(m.f.type), h(namesOf(m.inputs || [])), h(m.expression || m.type), tag(m.status || 'Unmapped'), btn(m.id ? 'Details' : 'Map', m.id ? 'edit:' + m.id : 'field:' + m.f.id)];
        }));
    el('term').oninput = e => { term = /** @type {HTMLInputElement} */ (e.target).value; num = 0; grid(); el('term').focus(); };
    el('filter').onchange = e => { filter = /** @type {HTMLInputElement} */ (e.target).value; num = 0; grid(); };
    $$('[data-select]').forEach(b => b.onchange = () => b.checked ? selected.add(+b.dataset.select) : selected.delete(+b.dataset.select));
    if (view === 1)
        $$('th').forEach((b, i) => { b.onclick = () => { sort = cols[i - 1] || 'id'; desc = !desc; grid(); }; if (i) {
            b.draggable = true;
            b.ondragstart = e => e.dataTransfer.setData('text/plain', cols[i - 1]);
            b.ondragover = e => e.preventDefault();
            b.ondrop = e => { let k = e.dataTransfer.getData('text/plain'); if (columns.includes(k)) {
                columns.splice(columns.indexOf(k), 1);
                columns.splice(columns.indexOf(cols[i - 1]), 0, k);
                grid();
            } };
        } });
    $$('[data-cell]').forEach(b => {
        b.oninput = () => b.classList.add('on');
        b.onchange = () => save('map', [{ ...mapBy(b.dataset.cell), [b.dataset.key]: b.value }]);
        b.onkeydown = e => { if (e.key === 'Enter')
            b.blur(); };
        b.onpaste = e => {
            let text = e.clipboardData.getData('text/plain').trimEnd();
            if (!/[\t\n]/.test(text))
                return;
            e.preventDefault();
            let keys = $$(`[data-cell="${b.dataset.cell}"]`).map(c => c.dataset.key), start = slice.findIndex(m => m.id === +b.dataset.cell);
            let data = text.split(/\r?\n/).map((line, i) => ({ ...slice[start + i], ...Object.fromEntries(line.split('\t').map((v, j) => [keys[keys.indexOf(b.dataset.key) + j], v])) }));
            if (data.some(r => !r.id || Object.hasOwn(r, 'undefined')))
                return toast('Paste exceeds editable rows or columns');
            if (confirm('Update ' + data.length + ' rows across editable columns?'))
                save('map', data);
        };
    });
}
function draft(a, b) { openMap({ type: 'Direct', inputs: a ? [a] : [], outputs: b ? [b] : [], owner: s.u.name }, 0); }
function multi(name, arr, ids) { return `<label>${name === 'inputs' ? 'Source fields' : 'Target fields'}<select multiple size="7" name="${name}">${arr.map(f => `<option value="${f.id}" ${ids.includes(f.id) ? 'selected' : ''}>${h(f.tbl + '.' + f.name)}</option>`).join('')}</select></label>`; }
function readMap() {
    let f = el('props');
    if (!f)
        return;
    for (let [k, v] of new FormData(f))
        current[k] = v;
    for (let k of ['inputs', 'outputs'])
        if (f.elements[k])
            current[k] = Array.from(f.elements[k].selectedOptions, o => +o.value);
}
function transformUI(m) {
    return `<div class="stack"><div class="row"><input id="funSearch" placeholder="Find function" class="grow"><select id="func">${opts(funcs)}</select>${btn('Insert', 'insert', 'Plus')}</div><div class="actions">${btn('Combine names', 'combine')}${btn('Condition', 'condition')}<select id="lookup">${opts(lists.map(l => l.name))}</select>${btn('Use lookup', 'useLookup')}</div><div class="actions">${m.inputs.map(id => btn(by.get(id)?.name, 'token:' + id)).join('')}</div>${field('expression', 'Expression', m.expression, 'area')}<p>Use single quotes for text. Leave blank for direct copy. Use IF(condition, yes, no) or CASE WHEN.</p><div class="actions">${s.resources.filter(x => x.kind === 'template').map(x => btn(x.name, 'template:' + x.id)).join('')}${btn('Test transformation', 'test', 'Play')}${btn('Save template', 'saveTemplate')}</div><pre id="result">Test against the first sample.</pre></div>`;
}
function scopedSamples(id=pairId){
    return s.samples.filter(row=>!row._objectPair||row._objectPair===id);
}
function rowFor(m, row) {
    return Object.fromEntries(m.inputs.filter(i => by.has(i)).map(i => { let f = by.get(i); return [f.name, Object.hasOwn(row, f.name) ? row[f.name] : f.sample]; }));
}
function execute(m, row) {
    let v = evaluate(rule(m, s.fields), rowFor(m, row), lists);
    if (v == null && m.default)
        v = m.default;
    if (v == null && m.outputs.some(i => by.get(i)?.required))
        throw Error('Missing mandatory value');
    if (m.validation && !evaluate(m.validation, { VALUE: v }, lists))
        throw Error('Validation failed');
    return v;
}
function openMap(m, t = 0) {
    current = structuredClone(m);
    tab = t;
    let tabs = ['General', 'Source Details', 'Target Details', 'Transformation', 'Business Rules', 'Validation', 'Sample Data', 'Comments', 'History'];
    let forms = keys => keys.map(k => field(k, k[0].toUpperCase() + k.slice(1), m[k], ['business', 'notes'].includes(k) ? 'area' : null)).join('');
    let info = ids => ids.map(i => `<pre>${h(JSON.stringify(by.get(i), null, 2))}</pre>`).join('') || '<p>No fields selected.</p>';
    let body = () => [
        `<div class="form">${field('type', 'Mapping type', m.type, types)}${field('priority', 'Priority', m.priority, 'number')}<div class="wide">${multi('inputs', source, m.inputs)}</div><div class="wide">${multi('outputs', target, m.outputs)}</div><small class="wide">Hold ⌘ or Ctrl for multiple fields. For constants, leave the source empty.</small>${forms(['owner', 'reviewer'])}<div class="wide">${field('expression', 'Transformation logic', m.expression, 'area')}</div></div>`,
        info(m.inputs), info(m.outputs), transformUI(m), forms(['business', 'join', 'filter', 'group', 'grain', 'default', 'nulls', 'notes']),
        field('validation', 'Validation expression (use VALUE)', m.validation) + field('ack', 'Warning acknowledgement and justification', m.ack) + btn('Validate mapping', 'validateOne', 'ShieldCheck') + '<pre id="result"></pre>',
        `<label>Sample record JSON<textarea id="sample">${h(JSON.stringify(rowFor(m, scopedSamples(m.pairId)[0] || {}), null, 2))}</textarea></label>` + forms(['expected']) + btn('Run test', 'test', 'Play') + '<pre id="result"></pre>',
        s.comments.filter(x => x.mapping === m.id).map(x => `<p>${h(x.name)} · v${x.version}</p><b>${h(x.note)}</b>`).join('') + (m.id && s.u.role !== 'Viewer' ? field('comment', 'Comment', '', 'area') + btn('Add comment', 'comment') : ''),
        m.id ? btn('Compare versions', 'history:' + m.id, 'History') : 'Save to begin version history.'
    ][t];
    pop(m.id ? 'Mapping M-' + m.id : 'New mapping', `<div class="spread">${tag(m.status || 'Draft')}${m.id ? workflowButtons(m) : ''}</div><div class="tabs" style="flex-wrap:wrap;gap:0 13px;margin-bottom:14px">${tabs.map((x, i) => btn(x, 'tab:' + i, '', t === i ? 'selected' : '')).join('')}</div><form id="props" class="stack">${body()}</form><br><div class="actions">${edit ? btn(['Approved', 'Published'].includes(m.status) ? 'Create new draft' : m.id ? 'Save changes' : 'Map', 'saveMap', 'Check', 'primary') + (m.id ? btn('Duplicate', 'duplicate', 'Copy') + btn('Archive', 'archive', 'Archive') : '') : ''}${btn('Cancel', 'close')}</div>`, true);
    el('props').onsubmit = e => e.preventDefault();
    if (el('funSearch'))
        el('funSearch').oninput = e => el('func').innerHTML = opts(funcs.filter(x => x.includes(/** @type {HTMLInputElement} */ (e.target).value.toUpperCase())));
}
function workflowButtons(m) {
    if(snapshot)return '';
    let steps = edit ? { Draft: ['In Progress'], 'In Progress': ['Submitted for Review'], Rejected: ['Draft'], 'Changes Requested': ['Draft'] } : {};
    if (review)
        Object.assign(steps, { 'Submitted for Review': ['Under Review', 'Rejected'], 'Under Review': ['Approved', 'Changes Requested', 'Rejected'], Approved: ['Published'] });
    return '<div class="actions">' + (steps[m.status] || []).map(status => btn(({ 'Under Review': 'Start review', 'Submitted for Review': 'Submit', Approved: 'Approve', Rejected: 'Reject', Published: 'Publish', 'Changes Requested': 'Request changes', 'In Progress': 'Start work' })[status] || status, 'step:' + m.id + ':' + status)).join('') + '</div>';
}
async function versions(id) {
    let vs = await api(`history?p=${p}&id=${id}`);
    pop('Compare M-' + id, `<div class="spread">${[0, 1].map(i => `<select id="ver${i}">${vs.map((x, j) => option(j, 'v' + x.version + ' · ' + x.status + ' · ' + x.actor, i ? 0 : Math.min(1, vs.length - 1))).join('')}</select>`).join('')}</div><br><div id="comparison"></div>${edit ? btn('Restore left as draft', 'restore', 'RotateCcw') : ''}`, true);
    function diff() {
        let [a, b] = [0, 1].map(i => vs[+el('ver' + i).value]);
        el('comparison').innerHTML = table(['Attribute', 'Before', 'After'], Array.from(new Set([...Object.keys(a.body), ...Object.keys(b.body)])).map(k => [h(k), ...[a, b].map(x => `<span class="${JSON.stringify(a.body[k]) === JSON.stringify(b.body[k]) ? '' : 'tag warn'}">${h(x.body[k] ?? '—')}</span>`)])) + `<details><summary>Version snapshots</summary><pre>${h(JSON.stringify([a, b], null, 2))}</pre></details>`;
        current = { ...mapBy(id), ...a.body };
    }
    el('ver0').onchange = el('ver1').onchange = diff;
    diff();
}
const envs = ['Development', 'Testing', 'UAT', 'Production'], attrs = ['tbl', 'name', 'type', 'business', 'length', 'precision', 'scale', 'required', 'pk', 'fk', 'unique', 'default', 'description', 'sample', 'classification', 'sensitive'], labels = ['Table', 'Column', 'Data type', 'Business name', 'Length', 'Precision', 'Scale', 'Required', 'Primary key', 'Foreign key', 'Unique', 'Default', 'Description', 'Sample', 'Classification', 'Sensitive'];
const yes = v => /^(true|1|yes|y)$/i.test(v), sysSelect = () => `<label>System<select name="sid">${s.systems.map(x => option(x.id, x.side + ' · ' + x.name)).join('')}</select></label>`;
function projectForm(x = {}, duplicate = false) {
    let a = duplicate ? { ...x, name: x.name + ' copy' } : x;
    form(duplicate ? 'Duplicate project settings' : x.id ? 'Edit project' : 'New project', field('name', 'Project name', a.name) + field('domain', 'Business domain', a.domain) + field('owner', 'Owner', a.owner) + field('environment', 'Environment', a.environment, envs) + field('start', 'Start date', a.start, 'date') + field('end', 'Expected completion', a.end, 'date') + field('status', 'Status', a.status, ['Active', 'Planned', 'Completed', 'Archived']) + field('tags', 'Tags', a.tags) + field('description', 'Description', a.description, 'area', 'wide') + `<div class="wide actions">Members ${s.users.map(u => `<label class="row"><input type="checkbox" name="members" value="${u.id}" ${a.members?.includes(u.id) ? 'checked' : ''}>${h(u.name)}</label>`).join('')}</div>`, (v, f) => save(duplicate || !x.id ? 'create' : 'project', { ...v, s4Target:true, members: new FormData(f).getAll('members').map(Number) }));
}
function systemForm(side) {
    form('Register ' + side.toLowerCase() + ' system', field('name', 'System name',side==='Target'?s4Platform:'') + field('type', 'Platform', side==='Target'?s4Platform:'Oracle', [s4Platform,'Oracle', 'SQL Server', 'PostgreSQL', 'MySQL', 'Snowflake', 'Databricks', 'BigQuery', 'SAP', 'REST API', 'Excel', 'CSV', 'JSON', 'XML', 'Flat file']) + field('database', 'Database') + field('schema', 'Schema') + field('owner', 'Owner') + field('environment', 'Environment', '', envs) + field('description', 'Description', '', 'area', 'wide') + '<p class="wide">Metadata only. Live connectors require external configuration. Never enter credentials.</p>', v => save('system', { ...v, side }));
}
function fieldForm(f = {}) {
    form('Column metadata', sysSelect() + attrs.map((k, i) => field(k, labels[i], typeof f[k] === 'boolean' ? f[k] ? 'Yes' : 'No' : f[k], [7, 8, 9, 10, 15].includes(i) ? ['No', 'Yes'] : null)).join(''), ({ sid, ...row }) => { for (let k of ['required', 'pk', 'fk', 'unique', 'sensitive'])
        row[k] = yes(row[k]); return save('schema', { sid: +sid, rows: [row] }); });
    if (f.sid)
        $('[name=sid]').value = f.sid;
}
function catalog() {
    let a = '', b = '';
    if (page === 1) {
        a = manage ? btn('New project', 'project', 'Plus', 'primary') + btn('Edit current', 'editProject') + btn('Duplicate settings', 'clone') : '';
        b = table(['Project', 'Domain', 'Owner', 'Environment', 'Status', 'Version'], s.ps.map(x => [btn(x.name, 'switch:' + x.id, 'Folder'), h(x.domain), h(x.owner), h(x.environment), tag(x.status), x.rev]));
    }
    if ([2, 3].includes(page)) {
        let side = page === 2 ? 'Source' : 'Target';
        a = (canCatalog()?btn('Add '+side.toLowerCase()+' object','object:'+side,'Plus','primary'):'')+
            (manage ? btn('Register system', 'system:' + side, 'Plus') + btn('Add fields', 'go:4', 'Layers3') : '');
        b = table(['System', 'Platform', 'Database', 'Schema', 'Environment', 'Owner', 'Description'], s.systems.filter(x => x.side === side).map(x => [h(x.name), tag(x.type), h(x.database), h(x.schema), h(x.environment), h(x.owner), h(x.description)]))+objectCatalog(side);
    }
    if (page === 4) {
        a = (manage ? btn('Add column', 'addField', 'Plus', 'primary') + btn('Import schema', 'import:schema', 'Upload') : '') + btn('CSV template', 'csvTemplate', 'Download');
        b = '<div id="tree"></div>';
    }
    if ([6, 7].includes(page)) {
        let kind = page === 6 ? 'template' : 'lookup';
        a = edit ? btn('New ' + kind, 'resource:' + kind, 'Plus', 'primary') + (page === 7 ? btn('Import lookup', 'import:lookup', 'Upload') : '') : '';
        b = table(['Name', 'Description', 'Definition', 'Version', 'Dependencies'], s.resources.filter(x => x.kind === kind).map(x => [btn(x.name, 'resource:' + kind + ':' + x.id), h(x.description), h(x.expression || x.values?.length + ' translations'), x.version, maps.filter(m => m.expression && (m.expression === x.expression || m.expression.includes("'" + x.name + "'"))).map(m => btn('M-' + m.id, 'edit:' + m.id)).join(' ')]));
    }
    if (page === 13) {
        a = s.u.role === 'Administrator' ? btn('Create user', 'user', 'UserPlus', 'primary') : '';
        b = table(['Username', 'Role', 'Active', 'Permissions'], s.users.map(x => [h(x.name), h(x.role), x.active ? 'Yes' : 'No', s.u.role === 'Administrator' ? btn('Edit', 'user:' + x.id) : 'Read only'])) + '<h3>Audit log</h3>' + audit();
    }
    if (page === 14) {
        a = btn('Toggle theme', 'theme', 'Moon') + btn('Sign out', 'logout', 'LogOut') + (edit ? btn('Mapping synonyms', 'dictionary', 'BookOpen') : '');
        b = `<p>${h(s.u.name)} · ${h(s.u.role)} · ${h(s.project.environment)}</p><p>Live database connectors are unavailable. Use the schema repository to import files.</p>`;
    }
    el('body').innerHTML = `<div class="panel"><div class="actions">${page < 13 ? '<input id="find" placeholder="Filter records…">' : ''}${a}</div><br>${b}</div>`;
    if (page === 4) {
        function tree() {
            let q = el('find').value.toLowerCase();
            el('tree').innerHTML = s.systems.map(x => {
                let items = s.fields.filter(f => f.sid === x.id && JSON.stringify(f).toLowerCase().includes(q));
                return `<details open><summary>${I('Database')} ${h(x.name)} · ${x.side}</summary><details open><summary>${h(x.database || 'Database')}</summary><details open><summary>${h(x.schema || 'Schema')}</summary>${[...new Set(items.map(f => f.tbl))].map(t => `<details ${q ? 'open' : ''}><summary>${h(t)}</summary>${table(['Version', ...labels.slice(1)], items.filter(f => f.tbl === t).map(f => ['v' + f.version, manage ? btn(f.name, 'column:' + f.id) : h(f.name), ...attrs.slice(2).map(k => h(f[k]))]))}</details>`).join('')}</details></details></details>`;
            }).join('') || '<p>Add a source or target system first.</p>';
        }
        el('find').oninput = tree;
        tree();
    }
    else if (el('find'))
        el('find').oninput = e => $$('tbody tr').forEach(r => r.hidden = !r.textContent.toLowerCase().includes(/** @type {HTMLInputElement} */ (e.target).value.toLowerCase()));
}
function resource(kind, x = {}) {
    let lookup = kind === 'lookup';
    form(lookup ? 'Lookup table' : 'Transformation template', field('name', 'Name', x.name) + field('description', 'Description', x.description) + (lookup ? field('fallback', 'Fallback', x.fallback) + field('values', 'Source, target, effective date, expiry date, active (one per line)', x.values?.map(r => [r.source, r.target, r.start, r.end, r.active].join(',')).join('\n'), 'area', 'wide') : field('expression', 'Expression', x.expression, 'area', 'wide')), v => {
        if (lookup)
            v.values = v.values.trim().split('\n').map(line => Object.fromEntries(['source', 'target', 'start', 'end', 'active'].map((k, i) => [k, line.split(',')[i]?.trim() || ''])));
        return save('resource', { ...v, kind });
    });
}
function download(name, data, type = 'text/plain') {
    let a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function importer(mode) {
    pop('Import ' + mode, `<div class="stack">${mode === 'schema' ? sysSelect() : ''}<p>CSV, XLSX, JSON or simple CREATE TABLE · 3 MB max. Use synthetic samples only.</p><input type="file" id="upload" accept=".csv,.xlsx,.json,.sql"><div id="preview"></div></div>`, true);
    el('upload').onchange = async (e) => {
        let file = /** @type {HTMLInputElement} */ (e.target).files[0];
        if (!file)
            return;
        let [keys, ...rows] = await api('parse?mode=' + mode + '&ext=' + file.name.split('.').pop().toLowerCase(), file);
        let fields = mode === 'schema' ? attrs : mode === 'lookup' ? ['source', 'target', 'start', 'end', 'active'] : keys;
        let aliases = { tbl: ['table', 'tablename'], name: ['column', 'columnname', 'field'], type: ['datatype'], pk: ['primarykey'] };
        el('preview').innerHTML = `<div class="form">${fields.map((k, i) => {
            let found = keys.findIndex(x => [k.toLowerCase(), ...(aliases[k] || []), ...(mode === 'schema' ? [labels[i].toLowerCase().replaceAll(' ', '')] : [])].includes(x.toLowerCase().replace(/[_ ]/g, '')));
            return `<label>${h(k)}<select class="attr">${option(-1, 'Ignore', found)}${keys.map((x, j) => option(j, x, found)).join('')}</select></label>`;
        }).join('')}</div><br>${mode === 'schema' ? '<label class="row"><input id="replace" type="checkbox">Replace entire system schema, removing omitted columns</label>' : ''}<p id="summary"></p>${field('previewRows', 'Correct preview as JSON', '', 'area')}<button class="primary" id="apply">Apply import</button>`;
        function convert() {
            let idx = $$('.attr').map(x => +x.value);
            let result = rows.filter(row => row.some(Boolean)).map(row => Object.fromEntries(fields.flatMap((k, i) => idx[i] < 0 ? [] : [[k, row[idx[i]] ?? '']])));
            if (mode === 'schema') {
                if (s.window)
                    el('replace').disabled = true;
                let old = s.fields.filter(f => f.sid === +$('[name=sid]').value);
                for (let row of result)
                    for (let k of ['required', 'pk', 'fk', 'unique', 'sensitive'])
                        if (k in row)
                            row[k] = yes(row[k]);
                let changes = result.map(r => { let f = old.find(o => o.tbl === r.tbl && o.name === r.name); return r.name + ' · ' + (!f ? 'New' : Object.keys(r).some(k => String(r[k]) !== String(f[k] ?? '')) ? 'Modified' : 'Unchanged'); });
                if (el('replace').checked)
                    changes.push(...old.filter(f => !result.some(r => r.tbl === f.tbl && r.name === f.name)).map(f => f.name + ' · Removed'));
                el('summary').textContent = changes.join(' / ');
            }
            else if (mode === 'map') {
                if (s.window)
                    throw Error('Workbook import requires an unpaged project.');
                let compared = compareRows(result, maps);
                let changes = compared.map(({ mapping, status }) => 'M-' + (mapping.id || 'new') + ' · ' + status);
                result = compared.filter(x => x.status !== 'Unchanged').map(x => x.mapping);
                el('summary').textContent = changes.join(' / ');
            }
            else
                el('summary').textContent = result.length + ' rows';
            $('[name=previewRows]').value = JSON.stringify(result, null, 2);
        }
        $$('.attr,#replace,[name=sid]').forEach(x => x.onchange = convert);
        convert();
        el('apply').onclick = () => {
            let data = JSON.parse($('[name=previewRows]').value);
            if (!data.length)
                return toast('No changes to import');
            if (mode === 'lookup')
                return resource('lookup', { values: data });
            return save(mode, mode === 'schema' ? { sid: +$('[name=sid]').value, rows: data, replace: el('replace').checked } : data);
        };
    };
}
const dictionary = () => s.resources.find(r => r.kind === 'dictionary')?.dict || { CUST: 'CUSTOMER', FNAME: 'FIRSTNAME', LNAME: 'LASTNAME', DOB: 'DATEOFBIRTH', ADDR: 'ADDRESS', POST: 'POSTAL', CD: 'CODE', NO: 'NUMBER', DT: 'DATE' };
function suggestions() {
    let rows = suggest([...source,...target], maps, dictionary());
    pop('Mapping suggestions', `<p>Review matches before applying. Mapped fields are excluded.</p><label>Confidence threshold<input type="number" id="threshold" min="0" max="100" value="90"></label><br>` + table(['Accept', 'Source', 'Target', 'Score', 'Reason'], rows.map((r, i) => [r.a ? `<input type="checkbox" data-match="${i}">` : '—', h(r.a?.name), h(r.t.name), r.score + '%', r.reason])) + '<br>' + btn('Apply selected', 'accept', 'Check', 'primary'));
    let mark = () => $$('[data-match]').forEach(b => b.checked = rows[b.dataset.match].score >= +el('threshold').value);
    mark();
    el('threshold').oninput = mark;
    $('[data-act=accept]').onclick = () => {
        let data = $$('[data-match]:checked').map(b => rows[b.dataset.match]).map(r => ({ inputs: [r.a.id], outputs: [r.t.id], type: 'Direct' }));
        if (data.length && confirm('Create ' + data.length + ' draft mappings?'))
            return save('map', data);
    };
}
const audit = () => table(['Event', 'User', 'UTC'], s.audit.map(x => [h(x.action), h(x.name), x.created]));
async function dashboard() {
    let stats = [['Projects', s.ps.length, 1], ...['Source', 'Target'].flatMap((side, i) => [[side + ' systems', s.systems.filter(x => x.side === side).length, 2 + i], [side + ' tables', tables(i ? target : source).length, 4]]), ['Mapping definitions', maps.length, 'grid'], ['Mapped fields', mapped().size, 'Mapped'], ['Unmapped fields', target.length - mapped().size, 'Unmapped'], ['Completion', pct() + '%', 'Mapped'], ['Pending approvals', maps.filter(pending).length, 10], ['Validation errors', problems.filter(x => x.severity === 'Error').length, 8]];
    let group = (rows, key) => {
        const counts = new Map();
        for (const row of rows) {
            const label = key(row);
            counts.set(label, (counts.get(label) || 0) + 1);
        }
        return Array.from(counts);
    };
    let chart = (title, rows, action) => `<div class="panel"><h3>${title}</h3>${rows.map(([label, n, id]) => `<button class="plain" data-act="${action === 'switch' ? 'switch:' + id : action}">${h(label)}<span class="meter"><i style="width:${100 * n / Math.max(...rows.map(a => a[1]), 1)}%"></i></span>${n}${action === 'switch' ? '%' : ''}</button>`).join('') || '<p>No issues</p>'}</div>`;
    const root = el('body');
    root.innerHTML = '<p role="status">Loading dashboard…</p>';
    let ps = [], warning = '';
    try {
        ps = await api('api/dashboard');
    } catch (error) {
        warning = '<div class="panel" role="alert">Project coverage unavailable. ' + h(error.message) + ' ' + btn('Retry','go:0','RefreshCw') + '</div>';
    }
    if (root !== el('body')) return;
    root.innerHTML = warning + (s.objects.length?objectDirectory():'') + `<div class="cards">${stats.map(([k, v, i]) => `<button class="panel metric" data-act="${typeof i === 'number' ? 'go:' + i : 'metric:' + i}">${k}<strong>${v}</strong></button>`).join('')}</div><div class="chart">${chart('Completion by project', ps.map(x => [x.name, Math.round(100 * x.count / (x.total || 1)), x.id]), 'switch')}${chart('Mapping status', group(maps, m => m.status), 'go:10')}${chart('Source to target coverage', [['Source fields used', new Set(maps.flatMap(m => m.inputs)).size], ['Targets mapped', mapped().size]], 'go:9')}${chart('Transformation types', group(maps, m => m.type), 'metric:grid')}${chart('Validation severity', group(problems, x => x.severity), 'go:8')}${chart('Recent activity · UTC', group(s.audit, x => x.created.slice(0, 10)), 'go:12')}</div><div class="panel"><h3>Recently modified mappings</h3>${table(['ID', 'Target', 'Modified by', 'UTC'], maps.slice().sort((a, b) => b.created.localeCompare(a.created)).slice(0, 8).map(m => [btn('M-' + m.id, 'edit:' + m.id), h(namesOf(m.outputs)), h(m.actor), m.created]))}</div>`;
}
function governance() {
    let a = '', b = '';
    if (page === 8) {
        a = btn('Validate mapping', 'refresh', 'ShieldCheck', 'primary') + btn('Preview data', 'preview', 'Play') + tag(problems.length + ' issues');
        b = table(['Affected mapping', 'Severity', 'Source', 'Target', 'Issue and resolution'], problems.map(x => [x.id ? btn('M-' + x.id, 'edit:' + x.id) : btn('Map field', 'field:' + x.field), tag(x.severity), h(namesOf(mapBy(x.id)?.inputs || [])), h(x.target), h(x.message)]));
    }
    if (page === 9) {
        a = '<input id="lineSearch" placeholder="Filter lineage…">' + btn('Table level', 'level') + ib('Minus', 'lineMinus', 'Zoom out') + ib('Plus', 'linePlus', 'Zoom in') + btn('Download SVG', 'svg', 'Download');
        b = '<div id="lineage" class="lineage"></div>';
    }
    if (page === 10 || page === 12) {
        a = page === 10 ? (review ? btn('Approve selected', 'approve', 'Check', 'primary') : '') + btn('Review queue', 'queue', 'ListFilter') : btn('Refresh', 'refresh', 'RefreshCw');
        b = table(['Mapping', 'Target', 'Status', 'Version', 'Owner', 'Reviewer', 'History', 'Workflow'], maps.map(m => [(review && page === 10 ? `<input type="checkbox" data-review="${m.id}">` : '') + btn('M-' + m.id, 'edit:' + m.id), h(namesOf(m.outputs)), tag(m.status), m.version, h(m.owner), h(m.reviewer), btn('Compare', 'history:' + m.id), workflowButtons(m)]));
        if (page === 12 && s.u.role !== 'Viewer')
            a += btn('Metadata history', 'snapshots', 'History');
        if (page === 12)
            b += '<br><h3>Project activity</h3>' + audit();
    }
    if(page===11&&snapshot&&s.objects.length){
        el('body').innerHTML='<div class="panel"><p>Download the current object definitions and field rules. Start Studio for other export formats.</p>'+btn('Object mappings JSON','objectJSON','Download')+'</div>';return;
    }
    if (page === 11) {
        a = ['xlsx', 'csv', 'json', 'pdf', 'sql'].map(x => `<a href="/export?p=${p}&pair=${Math.max(0,pairId)}&ext=${x}">${I('Download')} ${x.toUpperCase()}</a>`).join('') + (edit ? btn('Reimport workbook', 'import:map', 'Upload') : '');
        b = '<h3>PostgreSQL preview</h3><p>For review only. No statements are executed.</p><pre id="sql"></pre>';
        api('export?p=' + p + '&pair='+Math.max(0,pairId)+'&ext=sql').then(x => { if (el('sql'))
            el('sql').textContent = x; });
    }
    el('body').innerHTML = `<div class="panel"><div class="actions">${a}</div><br>${b}</div>`;
    if (page === 9) {
        el('lineSearch').oninput = lineage;
        lineage();
    }
}
let lineZoom = 1, level = false;
function lineage() {
    let rows = maps.map(m => {
        let f = (ids, k) => ids.map(i => by.get(i)?.[k]).join(', ');
        return { m, cells: [f(m.inputs, 'system'), f(m.inputs, 'tbl'), namesOf(m.inputs), m.type, namesOf(m.outputs), f(m.outputs, 'tbl'), f(m.outputs, 'system')].filter((_, i) => !level || ![2, 4].includes(i)) };
    }).filter(r => r.cells.join(' ').toLowerCase().includes(el('lineSearch').value.toLowerCase()));
    let width = level ? 940 : 1316, height = rows.length * 60 + 10;
    el('lineage').innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width * lineZoom}" height="${height * lineZoom}">${rows.map(({ m, cells }, j) => `<g transform="translate(0 ${j * 60 + 4})">${cells.map((x, i) => `<g data-act="${i === (cells.length - 1) / 2 ? 'edit:' + m.id : 'impact'}" style="cursor:pointer" transform="translate(${i * 188} 0)"><rect width="164" height="42" rx="7" fill="${i < (cells.length - 1) / 2 ? '#e1ecff' : '#d9f7ee'}"/><text x="82" y="25" font-family="Arial" font-size="11" text-anchor="middle" fill="#17335a">${h(x || '—')}</text>${i < cells.length - 1 ? '<text x="166" y="26" fill="#8293a9">→</text>' : ''}</g>`).join('')}</g>`).join('')}</svg>`;
}
function preview() {
    pop('Data preview & tests', `<div class="actions">${edit ? btn('Add sample', 'sample', 'Plus') + btn('Import', 'import:samples', 'Upload') : ''}${btn('Run all', 'run', 'Play', 'primary')}${btn('Export', 'testExport', 'Download')}</div><br><div id="results"></div>`, true);
    runTests();
}
let results = [];
function runTests() {
    const scoped=scopedSamples();
    let samples = scoped.length ? scoped : [Object.fromEntries(source.map(f => [f.name, f.sample]))];
    results = samples.map(row => {
        let errors = [], actual = {};
        for (let m of maps)
            if (m.type !== 'Intentionally unmapped')
                try {
                    let value = execute(m, row);
                    for (let i of m.outputs) {
                        let k = by.get(i)?.name;
                        actual[k] = value;
                        if (row.expected && Object.hasOwn(row.expected, k) && String(row.expected[k]) !== String(value))
                            errors.push(k + ' mismatch');
                    }
                }
                catch (e) {
                    errors.push('M-' + m.id + ' ' + e.message);
                }
        return { row, actual, errors };
    });
    let ok = results.filter(x => !x.errors.length).length;
    el('results').innerHTML = `<h3>${results.length} records · ${ok} passed · ${results.length - ok} failed · ${Math.round(ok / results.length * 100)}%</h3><p>Select a record to inspect source, rules and target.</p><div id="record"></div>` + table(['Record', 'Result', 'Details'], results.map((r, i) => [btn('#' + (i + 1), 'record:' + i), tag(r.errors.length ? 'Failed' : 'Pass'), h(r.errors.join(', '))]));
    record(0);
}
function record(i) {
    let r = results[i];
    el('record').innerHTML = `<p>Record ${+i + 1}</p><details><summary>Source and expected values</summary><pre>${h(JSON.stringify(r.row, null, 2))}</pre></details><details open><summary>Applied rules and target results</summary>${table(['Target', 'Actual', 'Rule'], maps.map(m => [h(namesOf(m.outputs)), h(r.actual[by.get(m.outputs[0])?.name] ?? '—'), h(rule(m, s.fields))]))}</details><p class="bad">${h(r.errors.join(', '))}</p>`;
}
function search(fieldOnly = false) {
    pop('Search workspace', '<input id="query" style="width:100%" placeholder="Search projects, fields, mappings…"><div id="matches" class="stack"></div>');
    let entries = [...s.fields.map(f => [f.tbl + '.' + f.name, 'focus:' + f.id]), ...fieldOnly ? [] : [...s.ps.map(x => [x.name, 'switch:' + x.id]), ...maps.map(m => ['M-' + m.id + ' ' + namesOf(m.outputs) + ' ' + m.type, 'edit:' + m.id]), ...names.map((n, i) => [n, 'go:' + i])]];
    let find = () => el('matches').innerHTML = entries.filter(([x]) => x.toLowerCase().includes(el('query').value.toLowerCase())).slice(0, 30).map(([x, a]) => btn(x, a, 'Search', 'plain')).join('');
    el('query').oninput = find;
    find();
    el('query').focus();
}
function checkSelection() { if (!selected.size)
    throw Error('Select at least one mapping'); return [...selected].map(mapBy); }
async function move(rows, status, reason) {
    return save('workflow', rows.map(({ id, version }) => ({ id, version, status, reason })));
}
let picked;
async function action(a, id, k, b) {
    let m = mapBy(id), f = by.get(+id);
    switch (a) {
        case 'objectJSON':return download('Object-Mappings.json',JSON.stringify({objects:s.objects,pairs:pairId>0?[pairById(pairId)]:s.pairs,maps},null,2));
        case 'object':return addObject(id);
        case 'pair':return mapObjects(id);
        case 'pick':return choosePair(id);
        case 'go': if(+id===5)pairId=0;return go(id);
        case 'close': return modal.close();
        case 'theme':
            localStorage.theme = document.body.classList.toggle('dark') ? 'dark' : '';
            return render();
        case 'collapse':
            if (innerWidth <= 1150)
                return $('.shell').classList.toggle('expanded');
            localStorage.collapsed = $('.shell').classList.toggle('small') ? '1' : '0';
            if (page === 5 && !view && el('work'))
                canvas();
            return;
        case 'profile': return pop(s.u.name, `<p>${h(s.u.role)}</p>` + btn('Settings', 'go:14', 'Settings') + btn('Sign out', 'logout', 'LogOut'));
        case 'logout':
            await api('logout', {});
            location.reload();
            return;
        case 'alerts': return pop('Project notifications', table(['Mapping', 'Event', 'UTC'], s.notifications.map(n => [btn('M-' + n.mapping, 'history:' + n.mapping), h(n.message), n.created])), true);
        case 'snapshots': {
            let list = await api('snapshots?p=' + p);
            return pop('Project and metadata versions', table(['Version', 'Change', 'User', 'UTC'], list.map(v => [btn('v' + v.revision, 'snapshot:' + v.revision), v.kind, h(v.name), v.created])), true);
        }
        case 'snapshot': {
            let snap = await api('snapshots?p=' + p + '&rev=' + id);
            return pop('Metadata at revision ' + id, '<pre>' + h(JSON.stringify(snap, null, 2)) + '</pre>', true);
        }
        case 'help': return pop('Studio guide', '<p>Drag a source onto a target or select both fields with the keyboard. Open a connection to configure rules. Use Preview data to test synthetic records.</p><p>Start work, submit, and have another reviewer start review and approve. Resolve blocking errors in Data Validation first.</p><p>⌘ / Ctrl K opens search. Escape closes dialogs.</p>');
        case 'search':
        case 'findField': return search(a === 'findField');
        case 'focus':
            if(s.objects.length){
                const pair=s.pairs.find(x=>objectScope(s,x.id).fields.some(field=>field.id===f.id));
                if(!pair)return toast('Map this object first.');
                pairId=pair.id;
            }
            if (f.side === 'Source')
                src = f.sid + ':' + f.tbl;
            else
                dst = f.sid + ':' + f.tbl;
            view = 0;
            go(5);
            el('f' + id)?.focus();
            return;
        case 'refresh':
            await load(p);
            return toast('Updated from saved records');
        case 'backPage':
        case 'forwardPage':
        case 'pageSearch': return load(p, a === 'pageSearch' ? 0 : s.window.page + (a === 'backPage' ? -1 : 1), el('largeSearch').value);
        case 'switch':
            modal.close();
            return load(+id);
        case 'project': return projectForm();
        case 'editProject': return projectForm(s.project);
        case 'clone': return projectForm(s.project, true);
        case 'system': return systemForm(id);
        case 'column': return fieldForm(f);
        case 'addField': return s.systems.length ? fieldForm() : toast('Register a system first');
        case 'csvTemplate': return download('schema.csv', attrs.join(',') + '\nCUSTOMER,ID,BIGINT,Customer ID,,,,Yes,Yes,No,Yes,,,,Public,No');
        case 'import': return importer(id);
        case 'resource': return resource(id, s.resources.find(x => x.id === +k));
        case 'user': {
            let user = s.users.find(x => x.id === +id);
            return form(user ? 'Edit access' : 'Create user', field('name', 'Username', user?.name) + field('role', 'Role', user?.role || 'Viewer', ['Administrator', 'Data Architect', 'Data Analyst', 'Reviewer', 'Viewer']) + (user ? field('active', 'Active', user.active ? 'Yes' : 'No', ['Yes', 'No']) : field('password', 'Password', '', 'password')) + '<p class="wide">Assign users under Projects → Edit current.</p>', r => save('user', { ...r, id: user?.id, name: user?.name || r.name, active: r.active === 'Yes' }));
        }
        case 'dictionary': return form('Synonym dictionary', field('dict', 'JSON abbreviations', JSON.stringify(dictionary(), null, 2), 'area', 'wide'), v => save('resource', { kind: 'dictionary', name: 'Synonyms', dict: JSON.parse(v.dict) }));
        case 'metric':
            if(s.objects.length)return choosePair(0);
            view = id === 'grid' ? 1 : 2;
            go(5);
            if (view === 2) {
                filter = id;
                grid();
            }
            return;
        case 'view':
            view = +id;
            term = '';
            num = 0;
            selected.clear();
            filter = 'All fields';
            return studio();
        case 'wide':
            wide = !wide;
            return studio();
        case 'plus':
        case 'minus':
        case 'fit':
            zoom = a === 'fit' ? Math.min(1, $('.canvas').clientHeight / $('.stage').offsetHeight, $('.canvas').clientWidth / $('.stage').offsetWidth) : Math.max(.4, Math.min(2, zoom + (a === 'plus' ? .1 : -.1)));
            return canvas();
        case 'new': return draft();
        case 'field':
            if (f.side === 'Source') {
                picked = f.id;
                $$('.field.on').forEach(x => x.classList.remove('on'));
                b.classList.add('on');
                return toast('Choose a target field');
            }
            if (picked && source.some(x => x.id === picked)) {
                let v = picked;
                picked = null;
                return draft(v, f.id);
            }
            return output(id) ? openMap(output(id)) : draft(null, f.id);
        case 'edit': return m ? openMap(m) : toast('Open the mapping in its target window.');
        case 'tab':
            readMap();
            return openMap(current, +id);
        case 'duplicate':
            readMap();
            return openMap({ ...current, id: undefined, outputs: [], status: 'Draft' });
        case 'saveMap':
        case 'restore': {
            if (a === 'saveMap')
                readMap();
            let before = mapBy(current.id), last = maps.at(-1)?.id || 0;
            await save('map', [current]);
            let after = mapBy(current.id) || maps.find(m => m.id > last);
            if (after) {
                undo.push({ before, after });
                redo = [];
            }
            return;
        }
        case 'undo':
        case 'redo': {
            let stack = a === 'undo' ? undo : redo, x = stack.at(-1);
            if (!x)
                return toast('No drawer edits to ' + a);
            let old = mapBy(x.after.id);
            if (old && old.status !== 'Draft')
                return toast('Workflow changed. Use version history.');
            if (a === 'undo' && !x.before)
                await move([old], 'Archived');
            else {
                let value = a === 'undo' ? x.before : x.after;
                await save('map', [{ ...value, id: old?.id, version: old?.version }]);
                if (!old)
                    x.after = maps.at(-1);
            }
            stack.pop();
            (a === 'undo' ? redo : undo).push(x);
            return;
        }
        case 'archive':
        case 'delete':
            if (confirm('Archive selected draft mappings? History will be retained.'))
                return move(a === 'delete' ? checkSelection() : [current], 'Archived');
            return;
        case 'step': return move([m], k, ['Rejected', 'Changes Requested'].includes(k) ? prompt('Reason') : '');
        case 'approve': return move($$('[data-review]:checked').map(x => mapBy(x.dataset.review)), 'Approved');
        case 'queue': return $$('tbody tr').forEach(r => r.hidden = !r.textContent.includes('Review'));
        case 'submit': {
            let rows = (selected.size ? checkSelection() : maps).filter(m => ['Draft', 'In Progress'].includes(m.status));
            if (!rows.length)
                return toast('No drafts or work in progress');
            if (!confirm('Submit ' + rows.length + ' mappings for review? Drafts will advance through In Progress.'))
                return;
            let drafts = rows.filter(m => m.status === 'Draft');
            if (drafts.length)
                await move(drafts, 'In Progress');
            return move(rows.map(x => mapBy(x.id)), 'Submitted for Review');
        }
        case 'history': return versions(id);
        case 'comment': return save('comment', { id: current.id, note: $('[name=comment]').value });
        case 'validateOne':
            readMap();
            el('result').textContent = issues([...source,...target], [...maps.filter(m => m.id !== current.id), current], lists).filter(x => x.id === current.id).map(x => x.message).join('\n') || 'Validated';
            return;
        case 'test':
            readMap();
            try {
                let value = execute(current, el('sample') ? JSON.parse(el('sample').value) : scopedSamples(current.pairId)[0] || {});
                el('result').textContent = String(value) + (current.expected ? ' · ' + (String(value) === current.expected ? 'Pass' : 'Mismatch') : '');
            }
            catch (e) {
                el('result').textContent = e.message;
            }
            return;
        case 'insert':
        case 'token':
        case 'combine':
        case 'condition':
        case 'template':
        case 'useLookup': {
            let x = $('[name=expression]'), args = current.inputs.map(i => by.get(i)?.name), first = args[0] || 'FIELD';
            if (a === 'token' || a === 'insert')
                x.setRangeText(a === 'token' ? f.name : el('func').value + '(' + args.join(', ') + ')', x.selectionStart, x.selectionEnd, 'end');
            else
                x.value = a === 'template' ? s.resources.find(r => r.id === +id).expression : a === 'combine' ? "TRIM(CONCAT(" + args.map(v => 'TRIM(' + v + ')').join(", ' ', ") + "))" : a === 'condition' ? `IF(${first} >= 100, 'HIGH', 'LOW')` : `LOOKUP(${first}, '${el('lookup').value.replaceAll("'", "''")}')`;
            x.focus();
            return;
        }
        case 'saveTemplate':
            readMap();
            return save('resource', { name: prompt('Template name'), kind: 'template', expression: current.expression });
        case 'suggest': return suggestions();
        case 'prev':
        case 'next':
            num = Math.max(0, num + (a === 'prev' ? -1 : 1));
            return grid();
        case 'saveView':
            localStorage.filterView = JSON.stringify({ term, filter });
            return toast('Saved on this device');
        case 'loadView':
            ({ term, filter } = JSON.parse(localStorage.filterView));
            return grid();
        case 'columns': {
            let hidden = JSON.parse(localStorage.hidden || '[]');
            return form('Visible columns', columns.map(x => `<label class="row"><input type="checkbox" name="col" value="${x}" ${hidden.includes(x) ? '' : 'checked'}>${x}</label>`).join(''), (_, f) => { localStorage.hidden = JSON.stringify(columns.filter(k => !new FormData(f).getAll('col').includes(k))); modal.close(); grid(); });
        }
        case 'bulk': {
            let rows = checkSelection();
            return form('Bulk edit', field('key', 'Property', 'owner', ['owner', 'reviewer', 'business', 'default']) + field('value', 'New value'), v => save('map', rows.map(m => ({ ...m, [v.key]: v.value }))));
        }
        case 'preview': return preview();
        case 'run': return runTests();
        case 'sample': return form('Save synthetic test case', field('row', 'JSON record with optional expected object', JSON.stringify({ ...scopedSamples()[0], expected: {} }, null, 2), 'area', 'wide'), v => save('samples', [JSON.parse(v.row)]));
        case 'record': return record(id);
        case 'testExport': return download('results.json', JSON.stringify(results, null, 2));
        case 'level':
            level = !level;
            return lineage();
        case 'linePlus':
        case 'lineMinus':
            lineZoom = Math.max(.3, lineZoom + (a === 'linePlus' ? .1 : -.1));
            return lineage();
        case 'impact':
            el('lineSearch').value = b.querySelector('text').textContent;
            return lineage();
        case 'svg': return download('lineage.svg', $('#lineage svg').outerHTML, 'image/svg+xml');
    }
}
document.addEventListener('click', e => { let b = /** @type {HTMLElement} */ ( /** @type {Element} */(e.target).closest('[data-act]')); if (b) {
    let [a, id, k] = b.dataset.act.split(':');
    action(a, id, k, b);
} });
document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 'k' && s) {
    e.preventDefault();
    search();
} if (e.key === 'Escape' && wide && !modal.open) {
    wide = false;
    studio();
} });
document.body.classList.toggle('dark', localStorage.theme === 'dark');
load();
