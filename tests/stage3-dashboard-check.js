const path=require("path"),fs=require("fs"),assert=require("assert"),{chromium}=require("playwright");
const R=path.join(__dirname,".."),data=JSON.parse(fs.readFileSync(path.join(R,"tests/fixtures/list_response_stage2.json")));
(async()=>{const b=await chromium.launch();
for(const [w,old] of [[1280,false],[360,false],[1280,true]]){
 const d=JSON.parse(JSON.stringify(data));
 if(old)d.groups.forEach(g=>{delete g.readiness;delete g.pendingSuggestions});
 else{d.groups[2].readiness={status:"READY"};d.groups[9].pendingSuggestions=2;d.groups[0].leader.phone="";}
 const p=await b.newPage({viewport:{width:w,height:900}}),errs=[];p.on("pageerror",e=>errs.push(String(e)));
 await p.route("**/js/config.js",r=>r.fulfill({contentType:"text/javascript",body:'window.APP_CONFIG={API_URL:"https://script.google.com/macros/s/TEST/exec",REFRESH_INTERVAL_MS:0,READ_TIMEOUT_MS:5000};'}));
 await p.route("https://script.google.com/**",r=>r.fulfill({contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(d)}));
 await p.goto("file://"+R+"/index.html");await p.waitForSelector(".group-card",{timeout:5000}).catch(async e=>{console.log(await p.innerText("main"),errs);throw e});
 const n=()=>p.locator(".group-card").count(),chip=k=>p.click(`[data-filter=${k}]`);
 assert.equal(await n(),d.groups.length);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"sideways scroll");
 if(!old){
  await chip("ready");assert.equal(await n(),1);await chip("unready");assert.equal(await n(),d.groups.length-1);
  await chip("pending");assert.equal(await n(),d.groups.filter(g=>g.pendingSuggestions>0).length);await chip("all");
  for(const q of ["3","Group 3"]){await p.fill("#search",q);await p.waitForTimeout(250);assert.equal(await n(),1);assert.equal(await p.textContent(".card-group"),"Group 3");}
  await p.fill("#search","");await p.waitForTimeout(250);
  assert.equal(await p.locator(".card-phone").first().textContent(),"(Contact not provided)");
  assert.equal(await p.locator(".card-group").nth(9).textContent(),"Group 10");
  await p.screenshot({path:`/tmp/s${w}.png`});
  await p.locator(".group-card").nth(2).click();assert.equal(await p.textContent("#group-title"),"Group 3");
  await p.screenshot({path:`/tmp/d${w}.png`});
 }
 assert.deepEqual(errs,[]);console.log("PASS",w,old?"old backend":"stage 2",d.groups.length,"groups");await p.close();
}await b.close()})().catch(e=>{console.error(e.message);process.exit(1)});
