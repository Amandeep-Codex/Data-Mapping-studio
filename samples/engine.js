export const types = ['Direct', 'One-to-one', 'One-to-many', 'Many-to-one', 'Many-to-many', 'Constant', 'Default', 'Calculated', 'Conditional', 'Lookup', 'Concatenation', 'Field splitting', 'Aggregation', 'Conversion', 'Sequence', 'System generated', 'Transformation', 'Intentionally unmapped'];
export const funcs = 'CONCAT SUBSTRING TRIM UPPER LOWER REPLACE LEFT RIGHT LENGTH LPAD RPAD ROUND ABS SUM AVG MIN MAX ADD SUBTRACT MULTIPLY DIVIDE CURRENT_DATE FORMAT_DATE PARSE_DATE DATE_DIFF ADD_DAYS ADD_MONTHS YEAR MONTH IF COALESCE NULLIF DEFAULT AND OR NOT CAST LOOKUP MASK TRANSLATE DEDUP'.split(' ');
const fail = m => { throw Error(m); };
export function evaluate(s, row = {}, lists = [], sql = false) {
    if (typeof s !== 'string' || !s || s.length > 2000)
        fail('Enter a rule up to 2,000 characters');
    const tokens = s.match(/'(?:''|[^'])*'|[A-Za-z_]\w*|\d+(?:\.\d+)?|>=|<=|<>|\S/g) || [];
    let i = 0;
    const peek = () => tokens[i]?.toUpperCase(), take = x => { if (peek() != x)
        fail('Expected ' + x); i++; };
    const quote = x => "'" + String(x).replaceAll("'", "''") + "'";
    const ops = { '=': 1, '<>': 1, '>': 1, '<': 1, '>=': 1, '<=': 1, 'IS': 1, '+': 2, '-': 2, '*': 3, '/': 3 };
    function expr(p = 0) {
        let t = tokens[i++], f = t?.toUpperCase(), v;
        if (!t)
            fail('Missing value');
        if (t === '(') {
            v = expr();
            take(')');
        }
        else if (t === '-') {
            let a = expr(4);
            v = sql ? '-' + a : -a;
        }
        else if (t.startsWith("'") && t.length > 1)
            v = sql ? t : t.slice(1, -1).replaceAll("''", "'");
        else if (/^\d/.test(t))
            v = sql ? t : Number(t);
        else if (f === 'NULL')
            v = sql ? f : null;
        else if (['TRUE', 'FALSE'].includes(f))
            v = sql ? f : f === 'TRUE';
        else if (f === 'CASE') {
            let out = 'CASE', found = false;
            take('WHEN');
            while (true) {
                let c = expr();
                take('THEN');
                let a = expr();
                out += ' WHEN ' + c + ' THEN ' + a;
                if (!found && c) {
                    found = true;
                    v = a;
                }
                if (peek() !== 'WHEN')
                    break;
                i++;
            }
            take('ELSE');
            let b = expr();
            take('END');
            if (sql)
                v = out + ' ELSE ' + b + ' END';
            else if (!found)
                v = b;
        }
        else if (['CURRENT_TIMESTAMP', 'CURRENT_DATE'].includes(f) && peek() !== '(')
            v = sql ? f : new Date().toISOString().slice(0, f === 'CURRENT_DATE' ? 10 : 24);
        else if (peek() === '(') {
            i++;
            if (!funcs.includes(f))
                fail('Unknown function ' + f);
            let a = [];
            if (peek() !== ')') {
                a.push(expr());
                while (peek() === ',') {
                    i++;
                    a.push(expr());
                }
            }
            if (f === 'CAST' && peek() !== 'AS')
                fail('Use CAST(field AS TYPE)');
            if (f === 'CAST' && peek() === 'AS') {
                i++;
                let type = peek();
                if (!['BIGINT', 'INTEGER', 'DECIMAL', 'TEXT', 'VARCHAR', 'DATE', 'TIMESTAMP', 'NUMERIC'].includes(type))
                    fail('Unsupported cast');
                i++;
                a.push(type);
            }
            take(')');
            let [x, y, z] = a;
            let arity = { CURRENT_DATE: 0, IF: 3, REPLACE: 3, LEFT: 2, RIGHT: 2, ADD: 2, SUBTRACT: 2, MULTIPLY: 2, DIVIDE: 2, DATE_DIFF: 2, ADD_DAYS: 2, ADD_MONTHS: 2, NULLIF: 2, DEFAULT: 2, CAST: 2, LOOKUP: 2, TRANSLATE: 2 };
            if (Object.hasOwn(arity, f) ? arity[f] !== a.length : !a.length)
                fail('Check arguments for ' + f);
            if (f === 'LOOKUP' || f === 'TRANSLATE') {
                let name = sql ? y.slice(1, -1) : y, list = lists.find(l => l.name === name);
                if (!list)
                    fail('Missing lookup ' + name);
                let day = new Date().toISOString().slice(0, 10);
                let values = list.values.filter(r => r.active !== 'No' && (!r.start || day >= r.start) && (!r.end || day <= r.end));
                if (sql) {
                    if (!values.length)
                        fail('Empty lookup');
                    v = 'CASE ' + x + values.map(r => ' WHEN ' + quote(r.source) + ' THEN ' + quote(r.target)).join('') + ' ELSE ' + (list.fallback ? quote(list.fallback) : 'NULL') + ' END';
                }
                else
                    v = values.find(r => String(r.source) === String(x))?.target ?? (list.fallback || fail('Missing translation for ' + x));
            }
            else if (sql) {
                if (['MASK', 'DEDUP', 'FORMAT_DATE', 'PARSE_DATE', 'DATE_DIFF', 'ADD_DAYS', 'ADD_MONTHS', 'YEAR', 'MONTH', 'ADD', 'SUBTRACT', 'MULTIPLY', 'DIVIDE', 'AND', 'OR', 'NOT'].includes(f))
                    fail('Replace ' + f + ' before SQL export');
                v = f === 'IF' ? 'CASE WHEN ' + x + ' THEN ' + y + ' ELSE ' + z + ' END' : f === 'CAST' ? 'CAST(' + x + ' AS ' + y + ')' : f === 'CURRENT_DATE' ? f : (f === 'DEFAULT' ? 'COALESCE' : f) + '(' + a.join(', ') + ')';
            }
            else {
                let str = String(x ?? ''), d = () => new Date(x), date = b => b.toISOString().slice(0, 10), n = () => { if (!(y >= 0 && y <= 5000))
                    fail('Invalid length'); return +y; };
                if (x == null && !['CONCAT', 'COALESCE', 'DEFAULT', 'IF', 'CURRENT_DATE', 'AND', 'OR'].includes(f))
                    v = null;
                else
                    v = ({ CONCAT: () => a.join(''), SUBSTRING: () => str.substr(y - 1, z), TRIM: () => str.trim(), UPPER: () => str.toUpperCase(), LOWER: () => str.toLowerCase(), REPLACE: () => str.replaceAll(y, z), LEFT: () => str.slice(0, n()), RIGHT: () => n() ? str.slice(-y) : '', LENGTH: () => str.length, LPAD: () => str.padStart(n(), z), RPAD: () => str.padEnd(n(), z), ROUND: () => +Number(x).toFixed(y), ABS: () => Math.abs(x), SUM: () => a.reduce((s, b) => s + Number(b), 0), AVG: () => a.reduce((s, b) => s + Number(b), 0) / a.length, MIN: () => Math.min(...a), MAX: () => Math.max(...a), ADD: () => +x + +y, SUBTRACT: () => x - y, MULTIPLY: () => x * y, DIVIDE: () => x / y, CURRENT_DATE: () => date(new Date()), FORMAT_DATE: () => String(y || 'YYYY-MM-DD').replace('YYYY', date(d()).slice(0, 4)).replace('MM', date(d()).slice(5, 7)).replace('DD', date(d()).slice(8)), PARSE_DATE: () => date(d()), DATE_DIFF: () => (+d() - +new Date(y)) / 86400000, ADD_DAYS: () => date(new Date(+d() + y * 86400000)), ADD_MONTHS: () => { let b = d(); b.setUTCMonth(b.getUTCMonth() + Number(y)); return date(b); }, YEAR: () => d().getUTCFullYear(), MONTH: () => d().getUTCMonth() + 1, IF: () => x ? y : z, COALESCE: () => a.find(b => b != null) ?? null, DEFAULT: () => x ?? y, NULLIF: () => x === y ? null : x, AND: () => a.every(Boolean), OR: () => a.some(Boolean), NOT: () => !x, CAST: () => ['TEXT', 'VARCHAR'].includes(y) ? str : y === 'DATE' ? date(d()) : y === 'TIMESTAMP' ? d().toISOString() : Number(x), MASK: () => '••••' + str.slice(-2), DEDUP: () => [...new Set(a)].join(',') })[f]();
            }
        }
        else if (Object.hasOwn(row, t) && /^[A-Za-z_]\w*$/.test(t))
            v = sql ? '"' + t + '"' : row[t];
        else
            fail('Unknown field ' + t);
        while ((ops[peek()] || 0) > p) {
            let op = peek();
            i++;
            let b = expr(ops[op]);
            v = sql ? '(' + v + ' ' + op + ' ' + b + ')' : ({ '=': () => v === b, '<>': () => v !== b, '>': () => v > b, '<': () => v < b, '>=': () => v >= b, '<=': () => v <= b, IS: () => v == b, '+': () => +v + +b, '-': () => v - b, '*': () => v * b, '/': () => v / b })[op]();
        }
        if (typeof v === 'number' && !Number.isFinite(v) || String(v).length > 50000)
            fail('Invalid number or result too large');
        return v;
    }
    let result = expr();
    if (i !== tokens.length)
        fail('Unexpected ' + tokens[i]);
    return result;
}
export const rule = (m, fields) => m.expression || fields.find(f => f.id === m.inputs[0])?.name;
export function issues(fields, maps, lists) {
    const by = new Map(fields.map(f => [f.id, f])), seen = new Map(), out = /** @type {{id?:number,field?:number,message:string,target:string,severity:string}[]} */ ([]);
    for (let m of maps) {
        const add = (message, severity = 'Error') => out.push({ id: m.id, target: m.outputs.map(i => by.get(i)?.name).join(', '), message, severity });
        let a = by.get(m.inputs[0]);
        if ([...m.inputs, ...m.outputs].some(i => !by.has(i)))
            add('Column removed · select a replacement');
        if (m.impacted)
            add('Schema changed · review and resave');
        for (let id of m.outputs) {
            let b = by.get(id);
            if (seen.has(id) && (seen.get(id).pairId||0)===(m.pairId||0) && !m.priority && !seen.get(id).priority)
                add('Duplicate target · set priority');
            seen.set(id, m);
            if (!b)
                continue;
            if (m.type === 'Intentionally unmapped') {
                if (b.required)
                    add('Mandatory field needs a value');
                continue;
            }
            if (a && !m.expression) {
                const family = s => /int|num|dec|float/i.test(s) ? 1 : /date|time/i.test(s) ? 2 : 3;
                if (family(a.type) !== family(b.type))
                    add('Incompatible types · add CAST');
                if (+a.length > +b.length && b.length)
                    add('Possible truncation · shorten input', 'Warning');
                if (+a.precision > +b.precision || +a.scale > +b.scale)
                    add('Precision loss · check rounding', 'Warning');
                if (!a.required && b.required && !m.default)
                    add('Nullable input · define default', 'Warning');
            }
        }
        if (m.type !== 'Intentionally unmapped')
            try {
                if (m.type === 'Lookup' && !/LOOKUP\s*\(/i.test(m.expression || ''))
                    add('Choose a lookup in Transformation');
                if (m.inputs.length > 1 && !m.expression)
                    add('Define an expression for multiple inputs');
                const samples = Object.fromEntries(m.inputs.map(i => [by.get(i)?.name, by.get(i)?.sample]));
                const value = evaluate(m.expression || a?.name, samples, lists) ?? m.default;
                if (m.validation && !evaluate(m.validation, { VALUE: value }, lists))
                    add('Sample failed validation rule');
                for (let id of m.outputs) {
                    let t = by.get(id);
                    if (t && value && /DATE|TIME/i.test(t.type) && !Number.isFinite(Date.parse(value)))
                        add('Invalid date · use an ISO sample or PARSE_DATE');
                }
            }
            catch (e) {
                add(e.message);
            }
        if (m.join)
            try {
                parseJoin(m.join, fields);
            }
            catch (e) {
                add(e.message);
            }
        if (m.filter)
            try {
                evaluate(m.filter, Object.fromEntries(fields.filter(f => f.side === 'Source').map(f => [f.name, f.sample])), lists);
            }
            catch (e) {
                add('Filter · ' + e.message);
            }
        if (m.ack)
            for (let issue of out)
                if (issue.id === m.id && issue.severity === 'Warning') {
                    issue.severity = 'Information';
                    issue.message += ' · Acknowledged: ' + m.ack;
                }
    }
    for (let f of fields)
        if (f.side === 'Target' && !seen.has(f.id) && (f.required || f.pk))
            out.push({ field: f.id, target: f.name, message: 'Missing mandatory mapping · assign source', severity: 'Error' });
    return out;
}
export function suggest(fields, maps, dict) {
    let norm = s => s.toUpperCase().split(/[^A-Z0-9]+/).map(k => dict[k] || k).join('').replaceAll('_', '');
    return fields.filter(f => f.side === 'Target' && !maps.some(m => m.outputs.includes(f.id))).map(t => {
        let best = { t, score: 0, reason: 'No match' };
        for (let a of fields.filter(f => f.side === 'Source')) {
            let score = a.name === t.name ? 100 : norm(a.name) === norm(t.name) ? 96 : a.description && a.description === t.description ? 85 : norm(a.name).includes(norm(t.name)) ? 65 : 0;
            let previous = maps.some(m => ['Approved', 'Published'].includes(m.status) && m.inputs.includes(a.id) && fields.some(f => m.outputs.includes(f.id) && f.name === t.name));
            let reason = score === 100 ? 'Exact name' : score === 96 ? 'Normalized name or synonym' : score === 85 ? 'Description' : 'Partial name';
            if (previous) {
                score = 99;
                reason = 'Approved precedent';
            }
            let family = x => /int|num|dec|float/i.test(x) ? 1 : /date|time/i.test(x) ? 2 : 3;
            if (family(a.type) !== family(t.type)) {
                score -= 20;
                reason += ' · check type';
            }
            if (score > best.score)
                best = { a, t, score, reason };
        }
        return best;
    });
}
export function parseJoin(text, fields) {
    const match = /^(?:(LEFT|RIGHT|INNER|FULL)\s+)?(\w+)\.(\w+)\s*=\s*(\w+)\.(\w+)$/i.exec(text.trim());
    if (!match)
        fail('Use LEFT TableA.ID = TableB.ID');
    const [, kind = 'INNER', a, x, b, y] = match;
    for (let [tbl, name] of [[a, x], [b, y]])
        if (!fields.some(f => f.side === 'Source' && f.tbl === tbl && f.name === name))
            fail('Unknown join key ' + tbl + '.' + name);
    if (a === b)
        fail('Use distinct tables');
    return { kind, a, x, b, y };
}
// Mapping workbooks use stable identifiers from the exporting project.
export function compareRows(rows, maps) {
    const known = new Map(maps.map(m => [m.id, m]));
    const editable = ['type', 'expression', 'business', 'owner', 'reviewer', 'join', 'filter', 'group', 'grain', 'default', 'nulls', 'validation', 'priority', 'lookup', 'expected', 'notes', 'ack'];
    return rows.map(r => {
        const old = known.get(+r.id);
        const mapping = { id: old?.id, version: old ? +r.version : undefined, inputs: JSON.parse(r.inputs), outputs: JSON.parse(r.outputs) };
        if(r.pairId&&r.pairId!=='null')mapping.pairId=Number(r.pairId);
        for (let k of editable)
            if (Object.hasOwn(r, k) && (r[k] !== '' || old?.[k] != null))
                mapping[k] = r[k];
        const status = !old ? 'New' : old.version !== mapping.version ? 'Conflict' : Object.keys(mapping).some(k => JSON.stringify(mapping[k]) !== JSON.stringify(old[k])) ? 'Modified' : 'Unchanged';
        return { mapping, status };
    });
}

// Logical examples, not SAP-delivered staging schemas.
export const s4Platform = 'SAP S/4HANA';
export const objectTemplates = {
    'Customer': ['CUSTOMER_ID','CUSTOMER_NAME','COUNTRY','EMAIL','PAYMENT_TERMS'],
    'Supplier': ['SUPPLIER_ID','SUPPLIER_NAME','COUNTRY','TAX_NUMBER','PAYMENT_TERMS'],
    'Product': ['PRODUCT_ID','DESCRIPTION','PRODUCT_TYPE','BASE_UNIT','PRODUCT_GROUP'],
    'Inventory': ['PRODUCT_ID','PLANT','STORAGE_LOCATION','QUANTITY','UNIT'],
    'Open Sales Order': ['SALES_ORDER','ITEM','CUSTOMER_ID','PRODUCT_ID','OPEN_QUANTITY','CURRENCY'],
    'Open Purchase Order': ['PURCHASE_ORDER','ITEM','SUPPLIER_ID','PRODUCT_ID','OPEN_QUANTITY','CURRENCY'],
    'G/L Account': ['GL_ACCOUNT','CHART_OF_ACCOUNTS','COMPANY_CODE','ACCOUNT_NAME','ACCOUNT_TYPE']
};
export function objectColumns(text) {
    const rows = String(text||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map((line,i)=>{
        const [name,...rest]=line.split(/\s+/);
        if(!/^[a-zA-Z_]\w{0,99}$/.test(name))throw Error('Use one column per line, e.g. PRODUCT_ID VARCHAR(40)');
        return {name,type:rest.join(' ')||'VARCHAR(40)',required:i===0,pk:i===0};
    });
    if(!rows.length || rows.length>500 || new Set(rows.map(x=>x.name.toUpperCase())).size!==rows.length)
        throw Error('Enter 1–500 distinct column names.');
    return rows;
}
export function templateFields(name){
    return (Object.hasOwn(objectTemplates,name)?objectTemplates[name]:['ID','DESCRIPTION']).map(k=>k+' '+(k.includes('QUANTITY')?'DECIMAL(15,3)':'VARCHAR(40)')).join('\n');
}
export function objectScope(state,pairId) {
    const pair=state.pairs.find(x=>x.id===pairId);
    if(!pair)throw Error('Choose an existing object mapping');
    const from=state.objects.find(x=>x.id===pair.source);
    const to=state.objects.find(x=>x.id===pair.target);
    const includes=(obj,f)=>f.sid===obj.sid&&obj.tables.includes(f.tbl);
    return {...state,fields:state.fields.filter(f=>includes(from,f)||includes(to,f)),
        maps:state.maps.filter(m=>m.pairId===pairId),activePair:pair};
}
