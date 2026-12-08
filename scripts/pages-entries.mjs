import { mkdir, readFile, writeFile } from 'node:fs/promises';
const html = await readFile('dist/index.html','utf8');
for (const route of ['app','app/history','admin','sign-in']) {
  await mkdir('dist/'+route,{recursive:true});
  await writeFile('dist/'+route+'/index.html',html);
}
