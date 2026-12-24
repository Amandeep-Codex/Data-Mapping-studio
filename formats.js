import Zip from 'jszip';
import xml from 'xml-js';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { issues, evaluate, rule, parseJoin } from './public/engine.js';
import { history, check } from './db.js';
const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const col = n => n < 26 ? String.fromCharCode(65 + n) : col(Math.floor(n / 26) - 1) + col(n % 26);
export async function workbook(sheets) {
    let z = new Zip(), content = '', names = '', rels = '', ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', r = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg = 'http://schemas.openxmlformats.org/package/2006/relationships';
    z.file('_rels/.rels', `<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${r}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
    Object.entries(sheets).forEach(([name, rows], k) => {
        let i = k + 1, keys = [...new Set(rows.flatMap(o => Object.keys(o)))];
        if (!keys.length)
            keys = ['No records'];
        let path = 'worksheets/sheet' + i + '.xml';
        content += '<Override PartName="/xl/' + path + '" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
        names += '<sheet name="' + esc(name) + '" sheetId="' + i + '" r:id="rId' + i + '"/>';
        rels += '<Relationship Id="rId' + i + '" Type="' + r + '/worksheet" Target="' + path + '"/>';
        z.file('xl/' + path, `<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>${keys.map((key, j) => '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + (key === 'expression' ? 60 : 24) + '" customWidth="1"/>').join('')}</cols><sheetData>${[null, ...rows].map((row, n) => '<row r="' + (n + 1) + '">' + keys.map((key, j) => { let v = row ? row[key] : key; return '<c r="' + col(j) + (n + 1) + '" s="' + (!n ? 1 : v === 'Approved' ? 2 : 0) + '" t="inlineStr"><is><t xml:space="preserve">' + esc(typeof v === 'object' ? JSON.stringify(v) : v) + '</t></is></c>'; }).join('') + '</row>').join('')}</sheetData><autoFilter ref="A1:${col(keys.length - 1)}${rows.length + 1}"/></worksheet>`);
    });
    z.file('xl/workbook.xml', `<workbook xmlns="${ns}" xmlns:r="${r}"><sheets>${names}</sheets></workbook>`);
    z.file('xl/styles.xml', `<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF16365D"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFBCF0DC"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf xfId="0" fillId="3" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
    z.file('xl/_rels/workbook.xml.rels', `<Relationships xmlns="${pkg}">${rels}<Relationship Id="styles" Type="${r}/styles" Target="styles.xml"/></Relationships>`);
    z.file('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${content}</Types>`);
    return z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
export async function parseFile(buf, ext, mode) {
    check(buf.length <= 3000000, 'File exceeds 3 MB');
    if (ext === 'xlsx') {
        let zip = await Zip.loadAsync(buf);
        check(Object.values(zip.files).reduce((n, f) => n + (Reflect.get(f, "_data")?.uncompressedSize || 0), 0) < 25000000, 'Workbook too large');
        let read = async (path) => { let s = await zip.file('xl/' + path).async('string'); check(!/<!DOCTYPE|<!ENTITY/i.test(s), 'Invalid XML'); return /** @type {import("xml-js").ElementCompact} */ (xml.xml2js(s, { compact: true, alwaysArray: true })); };
        let strings = zip.file('xl/sharedStrings.xml') ? (await read('sharedStrings.xml')).sst[0].si.map(o => o.t?.[0]._text?.[0] || '') : [];
        let sheet = (await read('worksheets/sheet' + (mode === 'map' ? 4 : 1) + '.xml')).worksheet[0];
        return sheet.sheetData[0].row.map(row => { let a = []; for (let c of row.c || []) {
            check(!c.f, 'Use values only, no formulas');
            let n = [...c._attributes.r.replace(/\d/g, '')].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0);
            check(n <= 256, 'Too many columns');
            let v = c.v?.[0]._text?.[0] || '';
            a[n - 1] = c._attributes.t === 's' ? strings[+v] : c.is?.[0].t?.[0]._text?.[0] ?? v;
        } return Array.from(a, v => v ?? ''); });
    }
    let s = buf.toString().replace(/^\uFEFF/, '').trim();
    if (ext === 'csv') {
        let rows = [], a = [], v = '', q = false;
        for (let i = 0; i < s.length; i++) {
            let c = s[i];
            if (c === '"') {
                if (q && s[i + 1] === '"') {
                    v += c;
                    i++;
                }
                else
                    q = !q;
            }
            else if (!q && [',', '\n'].includes(c)) {
                a.push(v);
                v = '';
                if (c === '\n') {
                    rows.push(a);
                    a = [];
                }
            }
            else if (c !== '\r')
                v += c;
        }
        check(!q, 'Unclosed quote');
        return [...rows, [...a, v]];
    }
    let rows;
    if (ext === 'json') {
        let o = JSON.parse(s);
        rows = Array.isArray(o) ? o : Object.entries(o.properties).map(([name, d]) => ({ tbl: o.title, name, type: d.type, required: o.required?.includes(name), description: d.description }));
    }
    else {
        check(ext === 'sql', 'Unsupported file');
        rows = [...s.matchAll(/CREATE\s+TABLE\s+([\w.]+)\s*\(([\s\S]*?)\)\s*(?:;|$)/gi)].flatMap(([, tbl, cols]) => cols.split(/,(?![^()]*\))/).map(c => { let [name, type] = c.trim().split(/\s+/); return { tbl, name, type, required: /not null/i.test(c), pk: /primary key/i.test(c) }; }));
    }
    check(rows?.length, 'No rows found');
    let keys = Object.keys(rows[0]);
    return [keys, ...rows.map(r => keys.map(k => String(r[k] ?? '')))];
}
export function report(s) {
    let { fields, maps, project, resources } = s, lists = resources.filter(r => r.kind === 'lookup');
    let describe = (ids, prefix) => Object.fromEntries(['system', 'database', 'schema', 'tbl', 'name', 'type', 'length'].map(k => [prefix + ' ' + k, ids.map(id => { let f = fields.find(x => x.id === id); return f?.[k] ?? s.systems.find(x => x.id === f?.sid)?.[k]; }).join(', ')]));
    const nameOf=id=>s.objects.find(x=>x.id===id)?.name;
    const pairs=s.pairs.filter(x=>!s.activePair||x.id===s.activePair.id).map(x=>({id:x.id,source:nameOf(x.source),target:nameOf(x.target),platform:'SAP S/4HANA',rule:x.rule,owner:x.author}));
    const pairOf=m=>pairs.find(x=>x.id===m.pairId);
    let rows = maps.map(m => ({ ...m, pairId:m.pairId??'', 'Source object':pairOf(m)?.source, 'Target object':pairOf(m)?.target, ...describe(m.inputs, 'Source'), ...describe(m.outputs, 'Target') }));
    let versions = maps.flatMap(m => history(s.u, project.id, m.id).map(v => ({ id: m.id, version: v.version, status: v.status, actor: v.actor, created: v.created, body: v.body })));
    return { 'Project Overview': [project], 'Source Metadata': fields.filter(f => f.side === 'Source'), 'Target Metadata': fields.filter(f => f.side === 'Target'), 'Source-to-Target Mapping': rows, 'Transformation Rules': maps.map(({ id, type, expression }) => ({ id, type, expression })), 'Business Rules': maps.map(({ id, business }) => ({ id, business })), 'Lookup Values': lists.flatMap(l => l.values.map(v => ({ name: l.name, version: l.version, ...v }))), 'Validation Results': issues(fields, maps, lists), 'Unmapped Fields': fields.filter(f => f.side === 'Target' && !maps.some(m => m.outputs.includes(f.id))), 'Approval History': versions.filter(v => v.status !== 'Draft'), 'Version History': versions, ...(pairs.length?{'Object Mappings':pairs}:{}) };
}
export function sql(s) {
    let names = Object.fromEntries(s.fields.map(f => [f.id, f])), q = x => '"' + x.replaceAll('"', '""') + '"', errors = [], columns = [], tables = new Set(), joins = new Set(), filters = new Set();
    for (let m of s.maps)
        try {
            if (m.type === 'Intentionally unmapped')
                continue;
            if (m.group || m.priority)
                throw Error('Review grouping or precedence manually');
            if (m.join)
                joins.add(m.join);
            if (m.filter)
                filters.add(m.filter);
            let row = Object.fromEntries(m.inputs.map(i => [names[i].name, null]));
            let e = evaluate(rule(m, s.fields), row, s.resources.filter(r => r.kind === 'lookup'), true);
            for (let id of m.inputs)
                tables.add(q(names[id].tbl));
            for (let id of m.outputs)
                columns.push(e + ' AS ' + q(names[id].name));
        }
        catch (e) {
            errors.push('-- M-' + m.id + ': ' + e.message.replace(/[\r\n]/g, ' '));
        }
    let from = tables.size ? '\nFROM ' + [...tables][0] : '';
    try {
        if (joins.size > 1 || filters.size > 1)
            throw Error('Use one shared join and one shared filter per SELECT');
        if (joins.size) {
            const { kind, a, x, b, y } = parseJoin([...joins][0], s.fields);
            if ([...tables].some(t => ![q(a), q(b)].includes(t)))
                throw Error('Additional source tables require manual joins');
            from = '\nFROM ' + q(a) + ' ' + kind.toUpperCase() + ' JOIN ' + q(b) + ' ON ' + q(a) + '.' + q(x) + ' = ' + q(b) + '.' + q(y);
        }
        else if (tables.size > 1)
            throw Error('Set a shared join using LEFT TableA.ID = TableB.ID');
        if (filters.size) {
            let row = Object.fromEntries(s.fields.filter(f => f.side === 'Source').map(f => [f.name, null]));
            from += '\nWHERE ' + evaluate([...filters][0], row, [], true);
        }
    }
    catch (e) {
        return '-- ' + e.message.replace(/[\r\n]/g, ' ');
    }
    return errors.join('\n') + (columns.length ? '\nSELECT\n  ' + columns.join(',\n  ') + from + ';' : '\n-- No supported mappings');
}
export async function output(s, ext) {
    if (ext === 'sql')
        return sql(s);
    let spec = report(s), rows = spec['Source-to-Target Mapping'];
    if (ext === 'xlsx')
        return workbook(spec);
    if (ext === 'json')
        return JSON.stringify(spec, null, 2);
    if (ext === 'csv') {
        let keys = [...new Set(rows.flatMap(r => Object.keys(r)))];
        return [keys, ...rows.map(r => keys.map(k => r[k]))].map(row => row.map(v => '"' + String(v ?? '').replace(/^(?=\s*[=+@-])/, "'").replaceAll('"', '""') + '"').join(',')).join('\r\n');
    }
    check(ext === 'pdf', 'Unknown format');
    let doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), page, y = 0;
    for (let [title, records] of Object.entries(spec))
        for (let line of [title, ...records.map(o => JSON.stringify(o))])
            for (let part of line.match(/.{1,112}/g) || []) {
                if (y < 50) {
                    page = doc.addPage([680, 850]);
                    y = 805;
                }
                page.drawText(part.replace(/[^ -~]/g, '?'), { font, x: 28, y, size: line === title ? 14 : 9 });
                y -= line === title ? 24 : 14;
            }
    return Buffer.from(await doc.save());
}
