import {readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
for(const dir of ['src','public','test','scripts']) for(const file of readdirSync(dir).filter(x=>x.endsWith('.js'))) {execFileSync(process.execPath,['--check',`${dir}/${file}`],{stdio:'inherit'});console.log('OK',`${dir}/${file}`);}
