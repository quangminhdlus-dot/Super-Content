import {execFileSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
const before=process.env.BEFORE;
let trackingOnly=false;
if(/^[a-f0-9]{40}$/.test(before||'')&&!/^0+$/.test(before)){
  // On pull_request events the previous head is not in the shallow checkout; run the full suite then.
  let files=[];
  try{files=execFileSync('git',['diff','--name-only',before,'HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim().split('\n');}catch{files=[];}
  const allowed=/^(src\/prompter(?:-reader\.js|\.js|-guide\.ts|-matcher\.ts)|public\/prompter\/(?:runtime\.js|release\.json|assets\/semantic\.worker-[\w-]+\.js)|scripts\/(?:prompter-[\w.-]+|build-prompter-tracking\.mjs)|tests\/(?:prompter-tracking\.test\.js|browser\/prompter-tracking\.spec\.js)|docs\/prompter-tracking\.md|\.github\/workflows\/pages\.yml)$/;
  trackingOnly=files.length>0&&files.every(file=>allowed.test(file));
}
appendFileSync(process.env.GITHUB_OUTPUT,`tracking_only=${trackingOnly}\n`);
console.log({trackingOnly});
