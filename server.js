import './seed.js';
import {objectScope} from './public/engine.js';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { all, one, run, check, login, projects, workspace, state, history, save } from './db.js';
import { output, parseFile } from './formats.js';
const failures = new Map();
export async function handle(req, res) {
    let url = new URL(String(req.url), 'http://localhost'), path = url.pathname.slice(1), q = url.searchParams, p = +q.get('p');
    let send = (v, type = 'application/json', status = 200) => { res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'" }); res.end(type === 'application/json' ? JSON.stringify(v) : v); };
    try {
        if (path === 'dashboard' || path === 'dashboard/' || path === 'index.html')
            return send(readFileSync('public/index.html'), 'text/html');
        if (path === 'health') return send({service:'data-mapping-studio'});
        if (['', 'style.css', 'app.js', 'engine.js', 'icons.js'].includes(path))
            return send(readFileSync('public/' + (path || 'index.html')), path ? path.endsWith('css') ? 'text/css' : 'text/javascript' : 'text/html');
        let token = req.headers.cookie?.match(/(?:^|; )studio=([a-f0-9]+)/)?.[1] || '';
        let post = req.method === 'POST';
        if (post)
            check(req.headers['x-studio'] === '1' && (!req.headers.origin || new URL(req.headers.origin).host === req.headers.host), 'Origin rejected', 403);
        let chunks = [], size = 0;
        for await (let b of req) {
            size += b.length;
            check(size < 6000000, 'Request too large');
            chunks.push(b);
        }
        let buf = Buffer.concat(chunks), data = post && buf.length && path !== 'parse' ? JSON.parse(buf.toString()) : {};
        if (path === 'login' && post) {
            let ip = req.socket.remoteAddress, t = (failures.get(ip) || []).filter(x => Date.now() - x < 60000);
            check(t.length < 15, 'Wait a minute before retrying', 429);
            failures.set(ip, [...t, Date.now()]);
            token = login(data.name, data.password);
            failures.delete(ip);
            res.setHeader('Set-Cookie', 'studio=' + token + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800' + (process.env.SECURE_COOKIE === '1' ? '; Secure' : ''));
            return send(true);
        }
        let u = one('select u.id,u.role,u.name from users u join sessions s on s.user=u.id where token=? and expires>? and active=1', token, Date.now());
        check(u, 'Please sign in', 401);
        if (path === 'logout' && post) {
            run('delete from sessions where token=?', token);
            return send(true);
        }
        if (path === 'state')
            return send(workspace(u, p || projects(u).find(x=>x.name==='SAP S/4HANA Migration')?.id || projects(u)[0]?.id, +q.get('page'), q.get('search') || ''));
        if (path === 'save' && post)
            return send(save(u, data));
        if (path === 'snapshots') {
            check(u.role !== 'Viewer' && projects(u).some(x => x.id === p), 'Project access denied', 403);
            let revision = +q.get('rev');
            if (revision)
                return send(JSON.parse(one('select body from snapshots where project=? and revision=?', p, revision).body));
            return send(all('select s.revision,s.kind,s.created,u.name from snapshots s join users u on u.id=s.actor where project=? order by revision desc', p));
        }
        if (path === 'history')
            return send(history(u, p, +q.get('id')));
        if (path === 'parse' && post)
            return send(await parseFile(buf, q.get('ext'), q.get('mode')));
        if (path === 'api/dashboard')
            return send(projects(u).map(x => { let s = state(u, x.id); return { name: x.name, id: x.id, total: s.fields.filter(f => f.side === 'Target').length, count: new Set(s.maps.flatMap(m => m.outputs)).size }; }));
        if (path === 'export') {
            let ext = q.get('ext');
            const saved=state(u,p), pair=+q.get('pair');
            if(pair)check(saved.pairs.some(x=>x.id===pair),'Unknown object mapping');
            let out = await output(pair?objectScope(saved,pair):saved, ext);
            res.setHeader('Content-Disposition', 'attachment; filename="Mapping-' + p + '.' + ext + '"');
            return send(out, 'application/octet-stream');
        }
        send({ error: 'Not found' }, undefined, 404);
    }
    catch (e) {
        send({ error: e.code && Number.isInteger(e.code) ? e.message : e.message.includes('UNIQUE') ? 'Duplicate name or identifier' : 'Invalid data. Check file format and required fields.' }, undefined, Number.isInteger(e.code) ? e.code : 400);
    }
}
if (process.argv[1]?.endsWith('/server.js')) {
    const port = +process.env.PORT || 4317;
    const host = process.env.HOST || '127.0.0.1';
    const server = createServer(handle);
    server.on('error', (/** @type {NodeJS.ErrnoException} */ error) => {
        console.error('Studio could not listen on ' + host + ':' + port + ' (' + error.code + ')');
        process.exitCode = error.code === 'EADDRINUSE' ? 48 : ['EPERM','EACCES'].includes(error.code) ? 77 : 1;
    });
    server.listen(port, host, () => {
        console.log('Studio ready at http://' + host + ':' + port + '/dashboard');
        if (process.argv.includes('--open') && process.platform === 'darwin')
            import('node:child_process').then(({execFile}) => execFile('/usr/bin/open', ['http://127.0.0.1:' + port + '/dashboard'], err => {
                if (err) console.warn('Open the address above in your browser.');
            }));
    });
}
