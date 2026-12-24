import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import { all, one, run, hash, roles, save, state } from './db.js';
export function seed() {
    if (one('select id from users')) {
        if (process.env.NODE_ENV === 'production' && !one("select mode from installation where mode='private'"))
            throw Error('Use a clean production database, separate from demo data');
        return;
    }
    let demo = process.env.NODE_ENV !== 'production' && process.env.DEMO !== '0';
    if (!demo && !process.env.ADMIN_PASSWORD)
        throw Error('Set ADMIN_PASSWORD for first startup');
    run('insert or ignore into installation values(?)', demo?'demo':'private');
    for (let [r, x] of Object.entries(roles))
        run('insert or ignore into roles values(?,?)', r, x);
    const demoPassword=demo?(process.env.DEMO_PASSWORD||randomBytes(18).toString('base64url')):undefined;
    if(demo&&!process.env.DEMO_PASSWORD&&process.env.DB!==':memory:'){
        const path=(process.env.DB||'data/studio.db')+'.demo-password';
        writeFileSync(path,demoPassword+'\n',{mode:0o600,flag:'wx'});
        console.log('Demo password saved locally in '+path);
    }
    let names = ['admin', 'architect', 'analyst', 'reviewer', 'viewer'];
    Object.keys(roles).slice(0, demo ? 5 : 1).forEach((role, i) => run('insert into users(name,role,hash) values(?,?,?)', names[i], role, hash(process.env.ADMIN_PASSWORD && !i ? process.env.ADMIN_PASSWORD : demoPassword)));
    let u = { id: 1, role: 'Administrator', name: 'admin' };
    if (!demo) {
        save(u, { action: 'create', data: { name: 'Workspace' } });
        return;
    }
    for (let [i, name] of ['Customer Data Migration', 'Product Master Migration', 'Sales Order Integration', 'Employee Data Migration'].entries()) {
        let entity = ['CUSTOMER', 'PRODUCT', 'ORDER', 'EMPLOYEE'][i], p = save(u, { action: 'create', data: { name, description: i ? 'Integrate ' + entity + ' records' : 'Migrate legacy CRM customers into the enterprise warehouse.', owner: 'architect', domain: entity, environment: 'Development', status: 'Active', members: [1, 2, 3, 4, 5] } });
        let put = (action, data) => save(u, { p, rev: one('select rev from projects where id=?', p).rev, action, data });
        for (let side of ['Source', 'Target']) {
            let a = side === 'Source';
            put('system', { name: a ? ['Legacy CRM', 'Product Hub', 'Sales ERP', 'HR Core'][i] : 'Enterprise Data Warehouse', side, type: a ? 'Oracle' : 'PostgreSQL', schema: a ? 'CRM' : 'public', database: a ? 'LEGACY' : 'EDW', environment: 'Development' });
            let cols = i ? [entity + '_ID BIGINT 1', 'NAME VARCHAR(80) Example', 'CODE VARCHAR(8) A'] : a ? ['CUST_ID NUMBER(10) 10001', 'FNAME VARCHAR2(50) Mia', 'LNAME VARCHAR2(50) Chen', 'DOB DATE 1993-06-22', 'EMAIL_ADDR VARCHAR2(150) MIA@example.test', 'PHONE_NO VARCHAR2(20) 5550100', 'COUNTRY_CD VARCHAR2(3) IND', 'STATUS_CD CHAR(1) A', 'CREDIT_LIMIT NUMBER(12,2) 50000', 'CREATED_DT DATE 2024-10-01'] : ['CUSTOMER_ID BIGINT', 'FULL_NAME VARCHAR(120)', 'DATE_OF_BIRTH DATE', 'EMAIL_ADDRESS VARCHAR(150)', 'PHONE_NUMBER VARCHAR(20)', 'COUNTRY_CODE VARCHAR(2)', 'CUSTOMER_STATUS VARCHAR(20)', 'CREDIT_LIMIT DECIMAL(12,2)', 'CUSTOMER_SEGMENT VARCHAR(20)', 'CREATED_DATE DATE', 'SOURCE_SYSTEM VARCHAR(30)', 'LOAD_TIMESTAMP TIMESTAMP'];
            put('schema', { sid: one('select max(id) id from systems').id, rows: cols.map((c, j) => { let [name, type, sample] = c.split(' '); return { tbl: (a ? 'CRM_' : 'DIM_') + entity, name, type, sample: sample || '', pk: !j, required: !j || !!i && j === 1 || !i && !a && j >= 10, length: type.match(/CHAR2?\((\d+)/)?.[1] || '' }; }) });
        }
        if (!i) {
            for (let [name, pairs] of [['Country', 'IND:IN USA:US GBR:GB CAN:CA AUS:AU'], ['Status', 'A:Active I:Inactive P:Pending S:Suspended']])
                put('resource', { kind: 'lookup', name, values: pairs.split(' ').map(pair => { let [source, target] = pair.split(':'); return { source, target }; }) });
            put('samples', Array.from({ length: 60 }, (_, j) => ({ CUST_ID: 10001 + j, FNAME: [' Mia ', 'Alex', null, 'Noah'][j % 4], LNAME: ['Chen', 'Patel', 'Jones'][j % 3], DOB: '1993-06-22', EMAIL_ADDR: ' User' + j + '@EXAMPLE.test ', PHONE_NO: '55501' + String(j).padStart(2, '0'), COUNTRY_CD: ['IND', 'USA', 'CAN', 'GBR', 'AUS', 'ZZZ'][j % 6], STATUS_CD: 'AIPS'[j % 4], CREDIT_LIMIT: [null, 0, 9999, 10000, 50000, 100000][j % 6], CREATED_DT: '2024-10-01' })));
        }
        let { fields } = state(u, p), src = fields.filter(f => f.side === 'Source'), dst = fields.filter(f => f.side === 'Target');
        /** @type {[number[],string,string?,string?][]} */
        let specs = i ? [[[0], 'Direct', i === 2 ? 'BAD_FIELD' : '']] : [
            [[0], 'Direct', 'CAST(CUST_ID AS BIGINT)', 'Unique mandatory identifier'],
            [[1, 2], 'Many-to-one', "TRIM(CONCAT(TRIM(FNAME), ' ', TRIM(LNAME)))", 'Trim names and omit extra spaces'],
            [[3], 'Direct'], [[4], 'Transformation', 'LOWER(TRIM(EMAIL_ADDR))', 'Normalize email'], [[5], 'Direct'], [[6], 'Lookup', "LOOKUP(COUNTRY_CD, 'Country')"], [[7], 'Lookup', "LOOKUP(STATUS_CD, 'Status')"], [[8], 'Direct'], [[8], 'Conditional', "CASE WHEN CREDIT_LIMIT IS NULL THEN 'UNKNOWN' WHEN CREDIT_LIMIT >= 100000 THEN 'PLATINUM' WHEN CREDIT_LIMIT >= 50000 THEN 'GOLD' WHEN CREDIT_LIMIT >= 10000 THEN 'SILVER' ELSE 'STANDARD' END"], [[9], 'Direct'], [[], 'Constant', "'LEGACY_CRM'"], [[], 'System generated', 'CURRENT_TIMESTAMP']
        ];
        put('map', specs.map(([ins, type, expression = '', business = ''], j) => ({ inputs: ins.map(k => src[k].id), outputs: [dst[j].id], type, expression, business, owner: 'analyst', reviewer: 'reviewer' })));
        if (!i)
            for (let status of ['In Progress', 'Submitted for Review', 'Under Review', 'Approved']) {
                let actor = ['Under Review', 'Approved'].includes(status) ? { id: 4, role: 'Reviewer' } : { id: 3, role: 'Data Analyst' };
                let s = state(actor, p);
                save(actor, { p, rev: s.project.rev, action: 'workflow', data: s.maps.slice(0, status === 'In Progress' ? 10 : status === 'Submitted for Review' ? 7 : 5).map(m => ({ ...m, status })) });
            }
    }
}
seed();

// A separate demo keeps prior warehouse mappings and revision history intact.
import {s4Platform,objectTemplates,templateFields,objectScope} from './public/engine.js';
export function seedObjects(){
    if(!one("select mode from installation where mode='demo'") ||
        one("select id from projects where name=?",'SAP S/4HANA Migration'))return;
    const admin={id:1,name:'admin',role:'Administrator'};
    const p=save(admin,{action:'create',data:{name:'SAP S/4HANA Migration',domain:'ERP',environment:'Development',status:'Active',owner:'architect',members:[1,2,3,4,5],s4Target:true}});
    const put=(action,data)=>save(admin,{p,rev:one('select rev from projects where id=?',p).rev,action,data});
    put('system',{name:'Legacy ERP',type:'SAP',side:'Source',environment:'Development'});
    const systems=state(admin,p).systems;
    for(const name of Object.keys(objectTemplates)){
        for(const sys of systems){
            const table=(sys.side==='Source'?'ERP_':'S4_')+name.toUpperCase().replace(/[^A-Z0-9]+/g,'_');
            put('object',{sid:sys.id,name,table,columns:templateFields(name),description:'Illustrative '+name+' fields'});
        }
        const objects=state(admin,p).objects.filter(o=>o.name===name);
        put('pair',{source:objects.find(o=>o.side==='Source').id,target:objects.find(o=>o.platform===s4Platform).id,rule:'Migrate '+name+' records to SAP S/4HANA.'});
        const s=state(admin,p), pairId=s.pairs.at(-1).id;
        const {fields}=objectScope(s,pairId);
        put('map',fields.filter(f=>f.side==='Source').slice(0,2).map(f=>({
            type:'Direct',pairId,inputs:[f.id],outputs:[fields.find(t=>t.side==='Target'&&t.name===f.name).id],owner:'analyst',reviewer:'reviewer'
        })));
    }
    addProductGroup(p);
}

export function addProductGroup(p){
    const user={id:1,name:'admin',role:'Administrator'};
    const s=state(user,p);
    const pair=s.pairs.find(x=>[x.source,x.target].every(id=>s.objects.some(o=>o.id===id&&o.name==='Product')));
    if(!pair)throw Error('Product object pair missing');
    const scope=objectScope(s,pair.id);
    const field=side=>{
        const matches=scope.fields.filter(f=>f.name==='PRODUCT_GROUP'&&f.side===side);
        if(matches.length!==1)throw Error('Expected one PRODUCT_GROUP per side');
        return matches[0].id;
    };
    const output=field('Target');
    if(scope.maps.some(m=>m.outputs.includes(output)))return;
    save(user,{p,rev:s.project.rev,action:'map',data:[{
        pairId:pair.id,inputs:[field('Source')],outputs:[output],type:'Conditional',
        expression:"CASE WHEN PRODUCT_GROUP = '0001' THEN 'SAP001' WHEN PRODUCT_GROUP = '0002' THEN 'SAP002' ELSE 'SAP003' END",
        business:'Translate product group 0001 to SAP001 and 0002 to SAP002. All other values use SAP003.',
        owner:'analyst',reviewer:'reviewer'
    }]});
    const examples=[['0001','SAP001'],['0002','SAP002'],['9999','SAP003'],['','SAP003'],[null,'SAP003']];
    save(user,{p,rev:s.project.rev+1,action:'samples',data:examples.map(([value,expected],i)=>({
        _objectPair:pair.id,PRODUCT_ID:'P00'+(i+1),DESCRIPTION:'Product '+(i+1),PRODUCT_GROUP:value,expected:{PRODUCT_GROUP:expected}
    }))});
}
seedObjects();
