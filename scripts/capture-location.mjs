import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
const base='http://localhost:3000',out='docs/screenshots';
await mkdir(out,{recursive:true});
const browser=await chromium.launch();const results=[];
try {
 for(const [suffix,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]) {
 const context=await browser.newContext({viewport,deviceScaleFactor:1,isMobile:suffix==='mobile',hasTouch:suffix==='mobile'});
 const p=await context.newPage();
 try {
 await p.goto(base+'/#login');await p.locator('#auth').waitFor();
 await p.locator('[name=email]').fill('student23@example.invalid');await p.locator('[name=password]').fill('DemoOnly123!');await p.locator('#auth button').click();await p.waitForURL('**/#dashboard');
 await p.goto(base+'/#listing/1');const location=p.locator('#location');await location.waitFor();
 const dialog=p.locator('.photo-dialog[open]');if(await dialog.count())await dialog.locator('[data-close]').click();await dialog.waitFor({state:'hidden'});
 const frame=location.locator('iframe');await frame.waitFor({state:'visible'});await location.scrollIntoViewIfNeeded();await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(3500);
 await dialog.waitFor({state:'hidden'});await location.screenshot({path:`${out}/property-location-${suffix}.png`,animations:'disabled',timeout:30000});
 results.push(`CAPTURED property-location-${suffix} (gallery closed; map content requires visual review)`);
 }catch(e){results.push(`FAILED property-location-${suffix}: ${e.message.split('\n')[0]}`);process.exitCode=1;}finally{await context.close();}
 }
}finally{await browser.close();await writeFile(`${out}/property-location-recapture-results.txt`,results.join('\n')+'\n');console.log(results.join('\n'));}
