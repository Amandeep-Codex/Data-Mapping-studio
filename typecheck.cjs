const fs=require('node:fs')
const local='/Applications/Visual Studio Code.app/Contents/Resources/app/extensions/node_modules/typescript/lib/typescript.js'
const ts=require(fs.existsSync('node_modules/typescript')?'typescript':local)
const c=ts.parseJsonConfigFileContent(require('./tsconfig.json'),ts.sys,process.cwd())
const d=[...c.errors,...ts.getPreEmitDiagnostics(ts.createProgram(c.fileNames,c.options))]
for(let e of d)console.log(e.file?.fileName,e.file?.getLineAndCharacterOfPosition(e.start).line+1,ts.flattenDiagnosticMessageText(e.messageText,' '))
console.log('TypeScript',ts.version,'·',d.length,'diagnostics')
process.exitCode=+!!d.length
