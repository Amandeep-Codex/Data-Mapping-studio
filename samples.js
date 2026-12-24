import { writeFileSync } from 'node:fs';
process.env.DB = ':memory:';
process.env.NODE_ENV = 'development';
process.env.DEMO = '1';
await import('./seed.js');
const { state } = await import('./db.js');
const { output, workbook } = await import('./formats.js');
const s = state({ role: 'Administrator', id: 1 }, 1);
writeFileSync('samples/Customer-Mapping.xlsx', await output(s, 'xlsx'));
for (let side of ['Source', 'Target']) {
    let fields = s.fields.filter(f => f.side === side).map(({ name, tbl, type, sample, pk, required, length }) => ({ tbl, name, type, sample, pk, required, length }));
    writeFileSync('samples/' + side + '.xlsx', await workbook({ Fields: fields }));
    writeFileSync('samples/' + side + '.csv', [Object.keys(fields[0]).join(','), ...fields.map(f => Object.values(f).map(v => '"' + v + '"').join(','))].join('\n'));
}
writeFileSync('samples/customers.json', JSON.stringify(s.samples, null, 2));
const {projects}=await import('./db.js');
const demoUser={id:1,role:'Administrator'};
const migration=projects(demoUser).find(x=>x.name==='SAP S/4HANA Migration');
writeFileSync('samples/S4HANA-Object-Mappings.xlsx',await output(state(demoUser,migration.id),'xlsx'));
