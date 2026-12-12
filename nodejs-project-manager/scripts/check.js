import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
function walk(dir) {
  return readdirSync(dir,{withFileTypes:true}).flatMap(item=>item.isDirectory()?walk(join(dir,item.name)):[join(dir,item.name)]);
}
const paths=['src','public','test','scripts'].flatMap(walk).filter(file=>file.endsWith('.js'));
for(const path of paths) {
  const result=spawnSync(process.execPath,['--check',path],{encoding:'utf8'});
  if(result.status!==0) { console.error(result.stderr);process.exit(1); }
}
console.log(`Syntax checks passed: ${paths.length} JavaScript files`);
