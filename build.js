import * as lucide from 'lucide';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const icons = {};
for (let key of new Set(["X", ...readFileSync('public/app.js', 'utf8').match(/\b[A-Z][a-zA-Z0-9]+\b/g)])) {
    let node = lucide[key];
    if (Array.isArray(node))
        icons[key] = node.map(([tag, attrs]) => '<' + tag + ' ' + Object.entries(attrs).map(([k, v]) => k + '="' + v + '"').join(' ') + '/>').join('');
}
writeFileSync('public/icons.js', 'export default ' + JSON.stringify(icons));
mkdirSync('dist/public', { recursive: true });
for (let file of ['public/icons.js', 'public/style.css', 'public/index.html', 'public/app.js', 'public/engine.js', 'db.js', 'formats.js', 'server.js', 'seed.js', 'migration.sql', 'package.json']) {
    if (file.endsWith('.js'))
        execFileSync(process.execPath, ['--check', file]);
    copyFileSync(file, 'dist/' + file);
}
console.log('Built production distribution · ' + Object.keys(icons).length + ' icons');
