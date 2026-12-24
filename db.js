import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { issues, types, objectScope, objectColumns, s4Platform } from './public/engine.js';
mkdirSync('data', { recursive: true });
export const db = new DatabaseSync(process.env.DB || 'data/studio.db');
db.exec(readFileSync('migration.sql', 'utf8'));
/** @returns {Record<string, any>[]} */
export const all = (q, ...a) => db.prepare(q).all(...a);
/** @returns {Record<string, any>|undefined} */
export const one = (q, ...a) => db.prepare(q).get(...a);
export const run = (q, ...a) => Number(db.prepare(q).run(...a).lastInsertRowid);
const json = JSON.stringify, parse = JSON.parse;
export function check(ok, msg = 'Permission denied', code = 400) { if (!ok)
    throw Object.assign(Error(msg), { code }); }
export function transaction(fn) { db.exec('BEGIN IMMEDIATE'); try {
    let r = fn();
    db.exec('COMMIT');
    return r;
}
catch (e) {
    db.exec('ROLLBACK');
    throw e;
} }
export function hash(p, s = randomBytes(16).toString('hex')) { check(typeof p === 'string' && p.length >= 10 && p.length <= 200, 'Use 10–200 characters'); return s + ':' + scryptSync(p, s, 64).toString('hex'); }
export function login(name, password) {
    let u = one('select * from users where name=? and active=1', name);
    check(u && timingSafeEqual(Buffer.from(u.hash), Buffer.from(hash(password, u.hash.split(':')[0]))), 'Incorrect username or password', 401);
    let token = randomBytes(32).toString('hex');
    run('insert into sessions values(?,?,?)', token, u.id, Date.now() + 28800000);
    return token;
}
export const roles = { Administrator: 'manage edit review admin', 'Data Architect': 'manage edit', 'Data Analyst': 'edit', Reviewer: 'review', Viewer: '' };
export const users = () => all('select id,name,role,active from users');
export function projects(u) {
    return all('select * from projects ' + (u.role === 'Administrator' ? '' : 'where id in(select project from members where user=?)') + ' order by id', ...u.role === 'Administrator' ? [] : [u.id]).map(p => ({ ...parse(p.meta), id: p.id, name: p.name, rev: p.rev, members: all('select user from members where project=?', p.id).map(r => r.user) }));
}
export function state(u, p) {
    let ps = projects(u), project = ps.find(x => x.id === p);
    check(project, 'Project access denied', 403);
    let systems = all('select * from systems where project=?', p).map(({ meta, ...x }) => ({ ...parse(meta), ...x }));
    let objects = all(`SELECT o.id,o.name,o.description,s.side,s.id sid,s.name system,s.meta,
        (select json_group_array(t.name) from object_tables ot join tableset t on t.id=ot.tbl where ot.object=o.id) as tables
        FROM business_objects o join systems s on s.id=o.system where s.project=? order by o.id`,p)
        .map(({tables,meta,...o})=>({...o,id:o.id,sid:o.sid,side:o.side,name:o.name,platform:parse(meta).type,tables:parse(tables)}));
    let pairs = all('select x.*,u.name as author from object_pairs x join users u on u.id=x.owner where x.project=? order by x.id',p);
    let fields = all('select f.*,t.name as tbl,s.name as system,s.side,s.id as sid from fields f join tableset t on f.tbl=t.id join systems s on t.system=s.id where s.project=? and removed=0 order by f.id', p).map(({ meta, ...f }) => ({ ...parse(meta), ...f }));
    let resources = all('select * from resources where project=?', p).map(({ body, ...r }) => ({ ...parse(body), ...r }));
    let index = new Map(fields.map(f => [f.id, f.version]));
    let maps = all(`select m.id,v.*,ms.pair as pairId,u.name as actor from mappings m left join mapping_scope ms on ms.mapping=m.id join versions v on v.mapping=m.id join users u on v.author=u.id where m.project=? and ${u.role === 'Viewer' ? "v.version=(select max(version) from versions where mapping=m.id and status in ('Approved','Published'))" : "v.version=m.head"} and v.status!='Archived' order by m.id`, p).map(v => {
        let snap = parse(v.snapshot);
        return { ...parse(v.body), pairId:v.pairId, id: v.mapping, version: v.version, status: v.status, actor: v.actor, created: v.created, submitter: v.submitter, impacted: snap.fields.some(x => index.get(x.id) !== x.version) };
    });
    let sensitive = new Set(fields.filter(f => f.sensitive).map(f => f.name));
    let masked = row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, sensitive.has(k) ? '••••' : k === 'expected' && v && typeof v === 'object' ? masked(v) : v]));
    let audit = u.role === 'Viewer' ? [] : all('select a.id,u.name,a.action,a.created from audit a join users u on a.user=u.id where project=? order by a.id desc limit 100', p);
    let notifications = u.role === 'Viewer' ? [] : all('select n.message,n.created,v.mapping from notifications n join versions v on n.version=v.id where n.user=? and n.project=? order by n.id desc limit 100', u.id, p);
    return { u, ps, project, systems, objects, pairs, fields, resources, maps, audit, notifications, users: users().filter(x => u.role === 'Administrator' || project.members.includes(x.id)), samples: u.role === 'Viewer' ? [] : all('select body from samples where project=? limit 500', p).map(r => masked(parse(r.body))), comments: u.role === 'Viewer' ? [] : all('select note,c.created,u.name,v.mapping,v.version from comments c join users u on c.user=u.id join versions v on v.id=c.version join mappings m on m.id=v.mapping where m.project=? order by c.id desc', p) };
}
export function history(u, p, id) {
    check(projects(u).some(x => x.id === p));
    return all("select v.*,u.name as actor from versions v join mappings m on m.id=v.mapping join users u on u.id=v.author where m.project=? and m.id=? " + (u.role === 'Viewer' ? "and v.status in ('Approved','Published')" : "") + " order by version desc", p, id).map(v => ({ id: v.id, version: v.version, actor: v.actor, status: v.status, created: v.created, submitter: v.submitter, ...v, body: parse(v.body), snapshot: parse(v.snapshot) }));
}
export function save(u, { p = 0, rev = 0, action, data }) {
    return transaction(() => {
        let rights = roles[u.role] || '', allow = r => check(rights.includes(r), 'Permission denied', 403);
        let project = projects(u).find(x => x.id === p);
        if (action === 'create') {
            allow('manage');
            check(data.name?.trim(), 'Enter project name');
            p = run('insert into projects(name,meta) values(?,?)', data.name, json(data));
            if(data.s4Target===true)
                run('insert into systems(project,side,name,meta) values(?,?,?,?)',p,'Target',s4Platform,json({type:s4Platform,environment:data.environment||'Development'}));
            for (let id of new Set([u.id, ...data.members || []]))
                run('insert into members values(?,?)', p, id);
        }
        else {
            check(project, 'Project access denied', 403);
            check(project.rev === rev, 'Project changed. Reload before editing.', 409);
            if (action === 'project') {
                allow('manage');
                check(data.name?.trim(), 'Enter project name');
                run('update projects set name=?,meta=? where id=?', data.name, json(data), p);
                run('delete from members where project=?', p);
                for (let id of new Set([u.id, ...data.members || []]))
                    run('insert into members values(?,?)', p, id);
            }
            else if (action === 'user') {
                allow('admin');
                check(Object.hasOwn(roles, data.role) && /^[a-z0-9_.-]{2,40}$/i.test(data.name), 'Invalid role or username');
                if (data.id) {
                    check(data.id !== u.id, 'Cannot change your own role');
                    run('update users set role=?,active=? where id=?', data.role, +data.active, data.id);
                    run('delete from sessions where user=?', data.id);
                }
                else
                    run('insert into users(name,role,hash) values(?,?,?)', data.name, data.role, hash(data.password));
                data = { name: data.name, role: data.role };
            }
            else if (action === 'system') {
                allow('manage');
                check(['Source', 'Target'].includes(data.side) && data.name?.trim(), 'Invalid system');
                let { name, side, type, database, schema, owner, environment, description } = data;
                run('insert into systems(project,side,name,meta) values(?,?,?,?)', p, side, name, json({ type, database, schema, owner, environment, description }));
            }
            else if (action === 'object') {
                allow('manage');
                const sys=one('select * from systems where id=? and project=?',data.sid,p);
                check(sys && (sys.side==='Source'||parse(sys.meta).type===s4Platform),'Select a source or SAP S/4HANA target system');
                check(typeof data.name==='string'&&data.name.trim()&&data.name.length<=100,'Object name required');
                const id=run('insert into business_objects(system,name,description) values(?,?,?)',sys.id,data.name.trim(),String(data.description||''));
                let names=data.tables;
                if(data.table){
                    const table=String(data.table).trim();
                    check(/^[a-zA-Z_]\w{0,99}$/.test(table),'Use a unique table name with letters, numbers or underscores');
                    const t=run('insert into tableset(system,name) values(?,?)',sys.id,table);
                    let columns;
                    try{columns=objectColumns(data.columns)}catch(e){check(false,e.message)}
                    for(const {name,...meta} of columns)run('insert into fields(tbl,name,meta) values(?,?,?)',t,name,json(meta));
                    names=[table];
                }
                check(Array.isArray(names)&&names.length,'Select one or more tables');
                for(const name of names){
                    const t=one('select id from tableset where system=? and name=?',sys.id,name);
                    check(t,'Table does not belong to the selected system');
                    run('insert into object_tables(object,tbl) values(?,?)',id,t.id);
                }
            }
            else if (action === 'pair') {
                allow('edit');
                const {objects}=state(u,p);
                check(objects.some(o=>o.id===data.source&&o.side==='Source') &&
                      objects.some(o=>o.id===data.target&&o.side==='Target'&&o.platform===s4Platform),'Choose a source and SAP S/4HANA target in this project');
                run('insert into object_pairs(project,source,target,rule,owner) values(?,?,?,?,?)',p,data.source,data.target,String(data.rule||''),u.id);
            }
            else if (action === 'schema') {
                allow('manage');
                let { sid, rows, replace } = data;
                check(one('select id from systems where project=? and id=?', p, sid) && rows.length, 'Choose system and fields');
                let ids = new Set();
                for (let r of rows) {
                    check(r.tbl?.trim() && r.name?.trim() && r.type?.trim(), 'Table, column and type required');
                    run('insert or ignore into tableset(system,name) values(?,?)', sid, r.tbl);
                    let t = one('select id from tableset where system=? and name=?', sid, r.tbl).id;
                    let key = t + ':' + r.name;
                    check(!ids.has(key), 'Duplicate column');
                    ids.add(key);
                    let { tbl, name, id, version, system, side, sid: ignore, removed, ...rest } = r;
                    check(Object.values(rest).every(v => ['string', 'number', 'boolean'].includes(typeof v)), 'Use scalar column attributes');
                    if (rest.sensitive)
                        rest.sample = '••••';
                    run('insert into fields(tbl,name,meta) values(?,?,?) on conflict(tbl,name) do update set meta=excluded.meta,removed=0,version=version+1 where meta<>excluded.meta or removed=1', t, name, json(rest));
                }
                if (replace)
                    for (let f of all('select f.id,f.tbl,f.name from fields f join tableset t on t.id=f.tbl where system=? and removed=0', sid))
                        if (!ids.has(f.tbl + ':' + f.name))
                            run('update fields set removed=1,version=version+1 where id=?', f.id);
            }
            else if (action === 'resource') {
                allow('edit');
                let { kind, name, ...body } = data;
                check(kind !== 'lookup' || Array.isArray(body.values), 'Lookup values required');
                check(name?.trim() && ['lookup', 'template', 'test', 'dictionary'].includes(kind), 'Name required');
                if (kind === 'lookup')
                    for (let [i, r] of body.values.entries()) {
                        check(r.source && r.target && (!r.start || !r.end || r.start <= r.end), 'Missing or invalid translation');
                        check(!body.values.slice(0, i).some(a => a.source === r.source && (a.end || '9999') >= (r.start || '') && (r.end || '9999') >= (a.start || '')), 'Overlapping or duplicate keys');
                    }
                run('insert into resources(project,kind,name,body) values(?,?,?,?) on conflict(project,kind,name) do update set body=excluded.body,version=version+1', p, kind, name, json(body));
            }
            else if (action === 'samples') {
                allow('edit');
                check(Array.isArray(data) && data.every(r => r && typeof r === 'object' && !Array.isArray(r)), 'Provide JSON records');
                for (let r of data)
                    run('insert into samples(project,body) values(?,?)', p, json(r));
            }
            else {
                let s = state(u, p), lists = s.resources.filter(r => r.kind === 'lookup');
                if (action === 'comment') {
                    check(rights && data.note?.trim(), 'Comment required');
                    check(s.maps.some(m => m.id === data.id));
                    run('insert into comments(version,user,note) values(?,?,?)', history(u, p, data.id)[0].id, u.id, data.note);
                }
                else {
                    check(['map', 'workflow'].includes(action) && Array.isArray(data) && data.length, 'Select mappings');
                    let by = new Map(s.fields.map(f => [f.id, f])), occupied = new Map();
                    for (let m of s.maps)
                        for (let id of m.outputs)
                            occupied.set((m.pairId||0)+':'+id, m);
                    for (let d of data) {
                        let old = d.id ? s.maps.find(m => m.id === d.id) : null;
                        check(!d.id || old && old.version === d.version, 'Stale mapping', 409);
                        const pairId=d.pairId??old?.pairId??null;
                        check(!old||old.pairId===pairId,'Mapping cannot change object pair');
                        if(pairId!==null)check(s.pairs.some(x=>x.id===pairId),'Unknown object mapping');
                        let status = 'Draft', submitter = null, body = {}, snap;
                        if (action === 'map') {
                            allow('edit');
                            check(!old || !['Submitted for Review', 'Under Review'].includes(old.status), 'Request changes before editing');
                            for (let key of ['inputs', 'outputs', 'type', 'expression', 'business', 'owner', 'reviewer', 'join', 'filter', 'group', 'grain', 'default', 'nulls', 'validation', 'priority', 'lookup', 'expected', 'notes', 'ack'])
                                if (d[key] != null)
                                    body[key] = d[key];
                            check(types.includes(body.type) && Array.isArray(body.inputs) && Array.isArray(body.outputs) && body.outputs.length, 'Choose mapping type and target');
                            check(Object.entries(body).every(([k, v]) => ['inputs', 'outputs'].includes(k) || typeof v === 'string' && v.length <= 5000), 'Invalid mapping property');
                            check(new Set([...body.inputs, ...body.outputs]).size === body.inputs.length + body.outputs.length, 'Duplicate endpoint');
                            for (let id of body.inputs)
                                check(by.get(id)?.side === 'Source', 'Select existing source');
                            for (let id of body.outputs) {
                                check(by.get(id)?.side === 'Target', 'Select existing target');
                                let other = occupied.get((pairId||0)+':'+id);
                                check(!other || other.id === d.id && d.id || body.priority && body.priority !== other.priority, 'Target already mapped. Define distinct priority.');
                                occupied.set((pairId||0)+':'+id, body);
                            }
                            if(pairId){
                                let scope=objectScope(s,pairId);
                                let allowed=new Set(scope.fields.map(f=>f.id));
                                check([...body.inputs,...body.outputs].every(id=>allowed.has(id)),'Fields must belong to the selected object pair');
                                body.pairId=pairId;
                            }else if(!old&&s.objects.length){
                                check(![...body.inputs,...body.outputs].some(id=>s.objects.some(o=>o.sid===by.get(id).sid&&o.tables.includes(by.get(id).tbl))),'Choose an object mapping before mapping object fields');
                            }
                            snap = { fields: [...body.inputs, ...body.outputs].map(id => by.get(id)), lists: lists.filter(l => body.expression?.includes("'" + l.name + "'")) };
                        }
                        else {
                            check(old, 'Missing mapping');
                            let v = history(u, p, d.id)[0];
                            body = v.body;
                            snap = v.snapshot;
                            submitter = v.submitter;
                            status = d.status;
                            let next = { 'Draft': ['In Progress', 'Archived'], 'In Progress': ['Submitted for Review', 'Archived'], 'Submitted for Review': ['Under Review', 'Rejected', 'Changes Requested'], 'Under Review': ['Approved', 'Rejected', 'Changes Requested'], 'Approved': ['Published'], 'Rejected': ['Draft', 'Archived'], 'Changes Requested': ['Draft', 'Archived'] };
                            check(next[old.status]?.includes(status), 'Invalid transition');
                            if (['Under Review', 'Approved', 'Rejected', 'Changes Requested', 'Published'].includes(status))
                                allow('review');
                            else
                                allow('edit');
                            if (status === 'Submitted for Review')
                                submitter = u.id;
                            if (['Approved', 'Published'].includes(status)) {
                                check(submitter !== u.id, 'You cannot approve your own submission', 403);
                                const scope=pairId?objectScope(s,pairId):s;
                                check(!issues(scope.fields, scope.maps, lists).some(x => x.severity === 'Error'), 'Resolve project errors first');
                                check(snap.lists.every(l => lists.some(x => x.id === l.id && x.version === l.version)), 'Lookup changed · request changes');
                            }
                            if (['Rejected', 'Changes Requested'].includes(status))
                                check(d.reason?.trim(), 'Reason required');
                        }
                        check(!d.id || !data.slice(0, data.indexOf(d)).some(x => x.id === d.id), 'Duplicate edit in batch');
                        let id = d.id || run('insert into mappings(project) values(?)', p), n = (old?.version || 0) + 1;
                        if(pairId&&!d.id)run('insert into mapping_scope(mapping,pair) values(?,?)',id,pairId);
                        let vid = run('insert into versions(mapping,version,status,author,submitter,body,snapshot) values(?,?,?,?,?,?,?)', id, n, status, u.id, submitter, json(body), json(snap));
                        run('update mappings set head=? where id=?', n, id);
                        [...body.inputs, ...body.outputs].forEach((f, i) => run('insert into endpoints values(?,?,?)', vid, f, i));
                        if (action === 'workflow' || body.owner !== old?.owner || body.reviewer !== old?.reviewer) {
                            let message = 'M-' + id + ' · ' + status + ' · ' + (body.owner || 'Unassigned');
                            run("insert into notifications(user,project,version,message) select u.id,?,?,? from users u join members a on a.user=u.id where a.project=? and (u.name in (?,?) or u.id=? or u.role='Administrator' or (u.role='Reviewer' and ?='Submitted for Review'))", p, vid, message, p, body.owner || '', body.reviewer || '', submitter, status);
                        }
                        if (d.reason)
                            run('insert into comments(version,user,note) values(?,?,?)', vid, u.id, d.reason);
                    }
                }
            }
            run('update projects set rev=rev+1 where id=?', p);
        }
        if (['create', 'project', 'schema', 'system', 'resource','object','pair'].includes(action)) {
            let { project, systems, objects, pairs, fields, resources } = state(u, p);
            run('insert into snapshots(project,revision,actor,kind,body) values(?,?,?,?,?)', p, project.rev, u.id, action, json({ project, systems, objects, pairs, fields, resources }));
        }
        let label = action === 'workflow' ? data.map(d => 'M-' + d.id + ' · ' + d.status).join(', ') : action + ' · ' + (data.name || data.rows?.length || data.length || data.id || 'updated');
        run('insert into audit(project,user,action,detail) values(?,?,?,?)', p, u.id, label, json(data));
        return p;
    });
}
// Page by target field. Include every related input even when outside the source page.
export function workspace(u, p, page = 0, search = '') {
    const s = state(u, p);
    if (s.fields.length < 1000 && s.maps.length < 1000)
        return s;
    const size = 150, query = search.toLowerCase(), match = f => (f.system + '.' + f.tbl + '.' + f.name).toLowerCase().includes(query);
    const sources = s.fields.filter(f => f.side === 'Source' && match(f)), targets = s.fields.filter(f => f.side === 'Target' && match(f));
    const pages = Math.max(1, Math.ceil(Math.max(sources.length, targets.length) / size));
    page = Math.min(pages - 1, Math.max(0, Math.floor(page) || 0));
    const take = a => a.slice(page * size, page * size + size);
    const src = new Set(take(sources).map(f => f.id)), dst = new Set(take(targets).map(f => f.id));
    const maps = s.maps.filter(m => m.outputs.some(i => dst.has(i)) || query && m.inputs.some(i => src.has(i)));
    const scope = new Set([...src, ...dst, ...maps.flatMap(m => [...m.inputs, ...m.outputs])]);
    const ids = new Set(maps.map(m => m.id));
    return { ...s, fields: s.fields.filter(f => scope.has(f.id)), maps, comments: s.comments.filter(c => ids.has(c.mapping)), window: { page, pages, search, size, total: s.maps.length } };
}
