/* Check-In Step 2 — public group-leader response UI. No login; group names are sourced from the cohort's registered groups. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  let checkins = [], groups = [], selected = null, busy = false;
  const clean = v => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
  const groupLabel = g => {
    const m = /^RG-0*(\d+)$/.exec(String(g.groupId));
    return m ? "Group " + Number(m[1]) : String(g.groupId);
  };
  function node(tag, cls, text) { const n=document.createElement(tag); if(cls)n.className=cls; if(text!=null)n.textContent=String(text); return n; }
  function alert(message) { $("ci-alert").textContent=message; $("ci-alert").hidden=!message; }
  function setBusy(v) { busy=v; $("ci-submit").disabled=v; $("ci-submit").textContent=v?"Submitting…":"Submit Check-In"; }
  function currentCheckIn() { return checkins.find(c=>c.id===$("ci-checkin").value)||null; }
  // Orange "Progress Check-In" button: shown only while at least one Check-In is open for this cohort.
  function markButton(openCount) {
    const b=$("checkin-open"); if(!b)return; const live=openCount>0;
    b.classList.toggle("btn-checkin-live",live); b.classList.toggle("btn-secondary",!live);
    b.textContent=live?"Progress Check-In":"Check-In";
    b.title=live?(openCount===1?"1 Check-In is open":openCount+" Check-Ins are open"):"";
    b.setAttribute("aria-label",live?"Progress Check-In, "+(openCount===1?"1 open":openCount+" open"):"Check-In");
  }
  function checkForOpen() { Api.listOpenCheckIns().then(d=>markButton(d.checkins.length)).catch(()=>{}); }
  function renderLeaders() {
    const q=clean($("ci-search").value).toLocaleLowerCase(); const select=$("ci-leader"), prior=select.value;
    select.textContent=""; const first=node("option","","Select your name and group"); first.value=""; select.append(first);
    groups.filter(g=>g.leader&&clean(g.leader.name)&&(!q||(clean(g.leader.name)+" "+groupLabel(g)).toLocaleLowerCase().includes(q)))
      .forEach(g=>{const o=node("option","",clean(g.leader.name)+" ("+groupLabel(g)+")");o.value=g.groupId;o.dataset.leader=clean(g.leader.name);select.append(o);});
    if(Array.from(select.options).some(o=>o.value===prior)) select.value=prior;
    if(select.options.length===1){const o=node("option","","No registered leaders match your search");o.disabled=true;select.append(o);}
  }
  function renderQuestions() {
    const host=$("ci-questions"); host.textContent=""; const c=currentCheckIn(); selected=c;
    if(!c){host.hidden=true;return;} host.hidden=false; host.append(node("h3","ci-step-title","Your answers"));
    c.questions.forEach((q,i)=>{
      const field=node("fieldset","ci-question"), legend=node("legend","",(i+1)+". "+q.prompt); field.append(legend);
      if(q.type==="yesno") ["Yes","No"].forEach(v=>{const label=node("label","ci-choice"),input=document.createElement("input");input.type="radio";input.name="ci-q-"+q.id;input.value=v;label.append(input,document.createTextNode(" "+v));field.append(label);});
      else if(q.type==="multiple") (q.options||[]).forEach((v,j)=>{const label=node("label","ci-choice"),input=document.createElement("input");input.type="radio";input.name="ci-q-"+q.id;input.value=v;label.append(input,document.createTextNode(" "+v));field.append(label);});
      else {const input=document.createElement("textarea");input.name="ci-q-"+q.id;input.rows=3;input.maxLength=2000;input.placeholder="Write your answer…";field.append(input);}
      host.append(field);
    });
  }
  function renderCheckIns() {
    const select=$("ci-checkin"), old=select.value; select.textContent="";
    const first=node("option","",checkins.length?"Select a Check-In":"There are no open Check-Ins right now");first.value="";select.append(first);
    checkins.forEach(c=>{const o=node("option","",c.title);o.value=c.id;select.append(o);});
    if(checkins.some(c=>c.id===old))select.value=old; else if(checkins.length===1)select.value=checkins[0].id;
    renderQuestions();
  }
  async function load() {
    alert("Loading available Check-Ins…");
    try {
      const [ci, list]=await Promise.all([Api.listOpenCheckIns(),Api.listGroups()]);
      checkins=ci.checkins; groups=list.groups||[]; renderCheckIns(); renderLeaders(); markButton(checkins.length);
      alert(checkins.length?"":"No open Check-Ins are available for this cohort yet.");
    } catch(err) { alert(err&&err.message?err.message:"Could not load Check-Ins. Please try again."); }
  }
  function open() {
    $("checkin-modal").hidden=false; document.body.classList.add("modal-open");
    $("ci-done").hidden=true; $("ci-done-actions").hidden=true; $("ci-form").hidden=false; $("ci-questions").textContent="";
    $("ci-search").value=""; $("ci-leader").value=""; alert(""); load();
  }
  async function submit(event) {
    event.preventDefault(); if(busy)return; alert("");
    const c=currentCheckIn(), option=$("ci-leader").selectedOptions[0], groupId=$("ci-leader").value;
    if(!c){alert("Choose an available Check-In.");return;}
    if(!groupId||!option||!option.dataset.leader){alert("Select your registered leader name and group.");return;}
    const answers=[];
    for(const q of c.questions){let value=""; if(q.type==="text"){const input=$("ci-questions").querySelector('[name="ci-q-'+CSS.escape(q.id)+'"]');value=input?input.value.trim():"";}else{const input=$("ci-questions").querySelector('input[name="ci-q-'+CSS.escape(q.id)+'"]:checked');value=input?input.value:"";} if(!value){alert("Please answer every question before submitting.");return;} answers.push({questionId:q.id,value:value});}
    setBusy(true);
    try {
      await Api.submitCheckIn({checkinId:c.id,groupId:groupId,leaderName:option.dataset.leader,answers:answers});
      $("ci-form").hidden=true; $("ci-done").textContent="Your group's response has been submitted successfully. Thank you."; $("ci-done").hidden=false; $("ci-done-actions").hidden=false;
    } catch(err) { alert(err&&err.message?err.message:"Your response could not be submitted. Please try again."); }
    finally { setBusy(false); }
  }
  document.addEventListener("DOMContentLoaded",()=>{
    $("checkin-open").addEventListener("click",open);
    document.addEventListener("tracker:first-load",checkForOpen);
    $("ci-checkin").addEventListener("change",renderQuestions);
    $("ci-search").addEventListener("input",renderLeaders);
    $("ci-form").addEventListener("submit",submit);
  });
})();
