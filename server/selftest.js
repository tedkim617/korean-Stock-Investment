import fs from 'node:fs';
const required=['public/index.html','public/app.js','public/style.css','server/server.js','README.md','.env.example','Dockerfile','docker-compose.yml'];
let ok=true;for(const f of required){if(!fs.existsSync(new URL('../'+f, import.meta.url))){console.error('missing',f);ok=false}}
if(!ok) process.exit(1);
console.log('selftest ok: required files exist');
