import {readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
for(const dir of ['src','public','test','scripts']) for(const file of readdirSync(dir).filter(x=>/\.m?js$/.test(x))) {execFileSync(process.execPath,['--check',`${dir}/${file}`],{stdio:'inherit'});console.log('OK',`${dir}/${file}`);}
