"use strict";
// The public demo makes no account or ledger requests. This page is also the Python app's UI.
const $ = id => document.getElementById(id);
const hostedDemo = document.documentElement.dataset.mode === "demo";
const categories = {
  Groceries:["#168763","M3 4h2l3 12h11l3-9H6 M10 20h.01 M18 20h.01"],
  Shopping:["#8872d7","M4 7h16l1 14H3L4 7 M8 9V6a4 4 0 0 1 8 0v3"],
  Dining:["#ef9953","M4 3v5a3 3 0 0 0 6 0V3 M7 3v18 M19 21V3c-4 2-5 6-5 11h5"],
  Transport:["#579ce6","M4 15V5q0-3 8-3t8 3v10q0 3-3 3H7q-3 0-3-3 M4 11h16 M8 14h.1 M16 14h.1 M8 18l-2 3 M16 18l2 3"],
  Bills:["#e2bd43","M13 2 4 14h7l-1 8 10-13h-8Z"],
  Health:["#dc677f","M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z"],
  Education:["#34878c","M2 9 12 4l10 5-10 5z M6 12v5q6 5 12 0v-5"],
  Entertainment:["#bd669d","M5 3v18l15-9Z"],
  Other:["#748887","M5 12h.1 M12 12h.1 M19 12h.1"]
};
const icons = {
  grid:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  wallet:"M20 7H5a2 2 0 0 1 0-4h13v4 M3 5v13q0 2 2 2h15V7 M21 11h-5a2 2 0 0 0 0 4h5Z",
  chart:"M4 20v-7 M12 20V4 M20 20V9",
  calendar:"M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18",
  plus:"M12 4v16 M4 12h16", close:"M6 6l12 12 M18 6 6 18",
  edit:"m4 16 13-13 4 4-13 13-5 1z M14 6l4 4",
  download:"M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5",
  print:"M6 8V3h12v5 M6 17H3V8h18v9h-3 M6 14h12v7H6Z"
};
function icon(key) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true" class="ico"><path d="'+(icons[key]||categories[key][1])+'"/></svg>';
}
document.querySelectorAll("[data-icon]").forEach(el => el.insertAdjacentHTML("afterbegin",icon(el.dataset.icon)));
function escapeText(s) {
  return String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}
const pad = n => String(n).padStart(2,"0");
const today = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata"}).format(new Date());
const months = "January February March April May June July August September October November December".split(" ");
const names = Object.keys(categories);
const options = list => list.map(n=>"<option>"+n+"</option>").join("");
$("mo").innerHTML = options(months);
$("category").innerHTML = options(names);
$("filter").innerHTML = '<option value="">All categories</option>'+options(names);
const money = rupees => "₹"+rupees.toLocaleString("en-IN");
const fmtDate = s => Number(s.slice(8))+" "+months[Number(s.slice(5,7))-1].slice(0,3)+" "+s.slice(0,4);
let ym=today.slice(0,7), annual=false, session={}, data, page=1, percent=false, editing, signup=false, requestId=0, timer;
const period = () => annual ? ym.slice(0,4) : ym;
const periodName = () => annual ? period() : months[Number(ym.slice(5))-1]+" "+ym.slice(0,4);
const view = () => ["#reports","#expenses"].includes(location.hash) ? location.hash.slice(1) : "overview";
const demo = () => !session.username;
// This switch changes the visible rows only. Averages and CSV use the full period.
let includeZero = false;
function shareOfTotal(amount){
  if(!data.total || !amount) return "0%";
  const percent = amount * 100 / data.total;
  if(percent < 0.1) return "&lt;0.1%";
  return Number(percent.toFixed(1))+"%";
}

function sampleRows() {
  // Synthetic data, regenerated in memory on refresh. No personal information.
  const rows=[];
  const items = [
    ["Groceries","Fresh vegetables",485],["Transport","Metro recharge",300],
    ["Dining","Lunch with friends",680],["Shopping","Running shoes",1899],
    ["Groceries","Weekly groceries",1450],["Bills","Wi-Fi bill",799],
    ["Dining","Coffee and snacks",245],["Transport","Cab ride",260],
    ["Groceries","Fruit market",540],["Shopping","Desk organiser",599],
    ["Dining","Dinner out",910],["Bills","Electricity bill",1060],
    ["Transport","Train ticket",840],["Groceries","Kitchen staples",1725],
    ["Dining","Campus café",170],["Shopping","Notebook set",360],
    ["Groceries","Milk and bread",140],["Transport","Auto ride",120],
    ["Dining","Weekend brunch",740],["Groceries","Rice and pulses",960]
  ];
  for(let back=0;back<12;back++){
    const date=new Date(+today.slice(0,4),+today.slice(5,7)-1-back,1);
    const stamp=date.getFullYear()+"-"+pad(date.getMonth()+1);
    const last=back?new Date(date.getFullYear(),date.getMonth()+1,0).getDate():+today.slice(8);
    items.forEach(([category,description,amount],i)=>{
      const day=Math.max(1,last-Math.floor(i*last/items.length));
      rows.push({id:rows.length+1,spent_on:stamp+"-"+pad(day),category,description,
        rupees:Math.round(amount*(back?0.7+((i+3)*back%11)/16:1))});
    });
  }
  return rows;
}
let demoRows=sampleRows();
// Sample budgets exist only in the open page, independent of any signed-in account.
const demoBudgets = new Map([[today.slice(0,7), 18000]]);
function localReport(p) {
  const rows=demoRows.filter(r=>r.spent_on.startsWith(p)).sort((a,b)=>b.spent_on.localeCompare(a.spent_on)||b.id-a.id);
  const result={period:p,rows,total:0,categories:{},buckets:{}};
  if(p.length===7){
    result.budgets_available=true;
    result.budget=demoBudgets.get(p) || null;
  }
  for(const r of rows) {
    const key=r.spent_on.slice(0,p.length+3);
    result.total+=r.rupees;
    result.categories[r.category]=(result.categories[r.category]||0)+r.rupees;
    result.buckets[key]=(result.buckets[key]||0)+r.rupees;
  }
  return result;
}
async function api(url, body) {
  const headers={"X-Spendy-Span":"1","X-CSRF":session.csrf||""};
  const opts={headers,cache:"no-store"};
  if(body){ headers["Content-Type"]="application/json"; opts.method="POST"; opts.body=JSON.stringify(body); }
  const response=await fetch("/api/"+url,opts);
  const result=await response.json();
  if(response.status===401){ location.reload(); throw Error("Session expired."); }
  if(!response.ok) throw Error(result.error||"Please try again.");
  return result;
}
function notify(text) {
  clearTimeout(timer); $("toast").textContent=text; $("toast").hidden=false;
  timer=setTimeout(()=>$("toast").hidden=true,2800);
}
function errorMessage(node,text) {node.textContent=text;node.hidden=!text;}
function budgetStatus(spent,limit){
  const difference=limit-spent;
  const percent=Math.floor(spent*1000/limit)/10;
  if(difference<0) return {level:"over",text:money(-difference)+" over budget",percent};
  if(difference===0) return {level:"reached",text:"Budget reached",percent};
  if(percent>=80) return {level:"near",text:"Near limit · "+money(difference)+" left",percent};
  return {level:"ok",text:money(difference)+" left",percent};
}
function renderBudget(){
  const panel=$("budget");
  panel.hidden=annual;
  if(annual) return;
  const limit=data.budget;
  const month=months[Number(data.period.slice(5))-1];
  $("budget-name").textContent=month+" budget";
  $("budget-meter").hidden=!limit;
  $("edit-budget").hidden=!data.budgets_available;
  $("edit-budget").textContent=limit?"Edit budget":"Set budget";
  panel.dataset.state="empty";
  if(!data.budgets_available){
    $("budget-text").textContent=data.budgets_available===false?
      "Budget setup is pending. Existing expenses are available.":
      "Restart the Python server to load the budget update.";
    return;
  }
  if(!limit){
    $("budget-text").textContent="Set a limit for this month to see spending alerts.";
    return;
  }
  const status=budgetStatus(data.total,limit);
  panel.dataset.state=status.level;
  $("budget-text").textContent=money(data.total)+" spent of "+money(limit);
  $("balance").textContent=status.text;
  $("used").textContent=(status.level==="over" && status.percent===100?">100":status.percent)+"% used";
  $("budget-bar").max=limit;
  $("budget-bar").value=Math.min(data.total,limit);
}
let budgetMonth;
$("edit-budget").onclick=()=>{
  budgetMonth=data.period;
  $("budget-title").textContent=periodName()+" budget";
  $("budget-context").textContent="You've spent "+money(data.total)+" this month."+
    (demo()?" Demo changes reset on refresh.":" This limit applies to this month only.");
  $("budget-input").value=data.budget || "";
  $("clear-budget").hidden=!data.budget;
  errorMessage($("budget-error"),"");
  $("budget-dialog").showModal();
  $("budget-input").focus();
};
async function changeBudget(action){
  const amount=$("budget-input").value.trim();
  if(action==="save" && (!/^[0-9]{1,7}$/.test(amount) || Number(amount)<1)){
    errorMessage($("budget-error"),"Enter whole rupees from ₹1 to ₹99,99,999.");
    return;
  }
  $("save-budget").disabled=$("clear-budget").disabled=true;
  try{
    if(demo()){
      if(action==="remove") demoBudgets.delete(budgetMonth);
      else demoBudgets.set(budgetMonth,Number(amount));
    }else{
      await api("budget",{action,month:budgetMonth,amount});
    }
    $("budget-dialog").close();
    await render();
    notify(action==="remove"?"Budget removed":"Budget saved");
  }catch(err){errorMessage($("budget-error"),err.message);}
  finally{$("save-budget").disabled=$("clear-budget").disabled=false;}
}
$("budget-form").onsubmit=e=>{e.preventDefault();return changeBudget("save");};
$("clear-budget").onclick=async()=>{
  if(await confirmAction("Remove this budget?","Your recorded expenses will stay unchanged.","Remove")){
    await changeBudget("remove");
  }
};
function buckets(){
  const size=annual?12:new Date(+ym.slice(0,4),+ym.slice(5),0).getDate();
  return Array.from({length:size},(_,index)=>{
    const key=period()+"-"+pad(index+1);
    return {key,label:annual?months[index].slice(0,3):String(index+1),amount:data.buckets[key]||0};
  });
}
function curve(series) {
  let sum=0;
  const points=series.map((r,i)=>[Math.round((i+1)*490/series.length),+(87-(sum+=r.amount)*79/(data.total||1)).toFixed(2)]);
  const line="M0 87 "+points.map(([x,y])=>"L"+x+" "+y).join(" ");
  const last=points.at(-1);
  const ticks=[0,.25,.5,.75,1].map(x=>series[Math.round(x*(series.length-1))].label);
  const labels=[...new Set(ticks)].map(x=>"<span>"+(annual?x:x+" "+months[+ym.slice(5)-1].slice(0,3))+"</span>").join("");
  return `<svg viewBox="-4 0 500 99" preserveAspectRatio="none" role="img" aria-label="Cumulative spending over the selected period">
    <defs><linearGradient id="tone" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#c9fb8c" stop-opacity=".38"/><stop offset="1" stop-color="#c9fb8c" stop-opacity="0"/></linearGradient></defs>
    <path d="M0 20H490 M0 53H490 M0 86H490" stroke="#fff" stroke-opacity=".16" stroke-dasharray="4 5"/>
    <path d="${line} L490 96 L0 96Z" fill="url(#tone)"/>
    <path d="${line}" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round" fill="none" stroke="#c8f588" vector-effect="non-scaling-stroke"/>
    <circle cx="${last[0]}" cy="${last[1]}" r="4.2" fill="#d3ffa0" stroke="#144c3e" stroke-width="1.7"/></svg><div class="ticks">${labels}</div>`;
}
function renderCards(){
  const entries=Object.entries(data.categories).sort((a,b)=>b[1]-a[1]);
  $("total").textContent=money(data.total);
  $("range").textContent="Cumulative · "+periodName();
  $("count").textContent=data.rows.length;
  $("top").textContent=entries[0]?.[0]||"—";
  let series=buckets();
  if(period()===today.slice(0,period().length)){
    const n=annual?+today.slice(5,7):+today.slice(8);
    series=series.slice(0,Math.max(n,series.findLastIndex(x=>x.amount)+1));
  }
  $("average-label").textContent=annual?"Monthly average":"Daily average";
  $("average").textContent=money(Math.round(data.total/series.length));
  const unit=annual?"month":"day";
  $("basis").textContent="over "+series.length+" "+unit+(series.length===1?"":"s");
  $("basis").title="Includes "+unit+"s with no recorded expenses.";
  $("curve").innerHTML=curve(series);
  $("amounts").textContent=percent?"Show ₹":"Show %";
  $("amounts").hidden=!entries.length;
  if(!entries.length){
    $("breakdown").innerHTML='<div class="empty">No expenses in '+periodName()+'.<br>Add an expense or choose another period.</div>';
    return;
  }
  let offset=0;
  const segments=entries.map(([name,amount])=>{
    const share=amount*100/data.total;
    const length=entries.length===1?100:Math.max(share*.7,share-1.05);
    const result=`<circle cx="100" cy="100" r="81" stroke="${categories[name][0]}" fill="none" stroke-width="24" pathLength="100" stroke-dasharray="${length} ${100-length}" stroke-dashoffset="-${offset}" transform="rotate(-90 100 100)"/>`;
    offset+=share;return result;
  }).join("");
  $("breakdown").innerHTML=`<svg class="ring" viewBox="0 0 200 200" aria-label="Expense shares" role="img">${segments}
    <text x="100" y="100" text-anchor="middle" font-size="34" font-weight="650" fill="#17372e">${entries.length}</text>
    <text x="100" y="123" text-anchor="middle" font-size="15" fill="#60726c">${entries.length===1?"Category":"Categories"}</text></svg>
    <div class="legend">${entries.map(([key,n])=>`<a href="#expenses" data-category="${key}" title="View ${key} expenses">
      <svg width="11" height="11" aria-hidden="true"><circle cx="5.5" cy="5.5" r="5.5" fill="${categories[key][0]}"/></svg>
      <span>${key}</span><b>${percent?shareOfTotal(n):money(n)}</b></a>`).join("")}</div>`;
}
function renderReport(){
  const series = buckets();
  const active = series.filter(row => row.amount > 0);
  const visible = includeZero ? series : active;
  $("list-title").textContent=(annual?"Monthly":"Daily")+" breakdown";
  $("zeros").hidden=active.length===series.length;
  $("zeros").textContent=(includeZero?"Hide":"Show")+" ₹0 "+(annual?"months":"days");
  if(!visible.length){
    $("rows").innerHTML='<div class="empty">No spending recorded for '+periodName()+'.</div>';
    return;
  }
  const rows=visible.map(row=>{
    const label=annual?months[+row.key.slice(5)-1]:fmtDate(row.key);
    const date=annual?`<button type="button" class="month-link" data-month="${row.key}" title="Open ${label} report">${label}</button>`:label;
    return `<tr><td>${date}</td>
      <td><div class="share-bar"><progress max="${data.total||1}" value="${row.amount}" aria-hidden="true"></progress>
      <span>${shareOfTotal(row.amount)}</span></div></td>
      <td class="num">${money(row.amount)}</td></tr>`;
  }).join("");
  $("rows").innerHTML=`<table class="report"><thead><tr><th>${annual?"Month":"Date"}</th>
    <th>Share of total</th><th class="num">Amount</th></tr></thead>
    <tbody>${rows}</tbody><tfoot><tr><td>Total</td><td></td>
    <td class="num">${money(data.total)}</td></tr></tfoot></table>`;
}
function renderRows(){
  const mode=view();
  $("filters").hidden=mode!=="expenses";
  $("exports").hidden=mode!=="reports";
  $("all").hidden=mode!=="overview";
  $("pager").hidden=true;
  $("zeros").hidden=true;
  if(mode==="reports") return renderReport();
  const full=mode==="expenses";
  const q=$("search").value.trim().toLowerCase(),cat=$("filter").value;
  const rows=data.rows.filter(r=>!full||((!cat||cat===r.category)&&r.description.toLowerCase().includes(q)));
  const size=full?12:5, pages=Math.max(1,Math.ceil(rows.length/size));
  page=Math.min(pages,page);
  $("list-title").textContent=full?"Expenses ("+rows.length+") · "+money(rows.reduce((a,r)=>a+r.rupees,0)):"Recent expenses";
  if(!rows.length){
    $("rows").innerHTML='<div class="empty">'+(data.rows.length?"No matches. Try a different filter.":"Your expenses for this period will appear here.")+'</div>';return;
  }
  $("rows").innerHTML=`<table class="ledger"><thead><tr><th>Expense</th><th>Category</th><th>Date</th><th class="num">Amount</th><th aria-label="Edit"></th></tr></thead><tbody>${rows.slice((page-1)*size,page*size).map(r=>`<tr>
    <td><div class="item"><span class="symbol ${r.category}">${icon(r.category)}</span><div>${escapeText(r.description)}<small>${r.category} · ${fmtDate(r.spent_on)}</small></div></div></td>
    <td>${r.category}</td><td>${fmtDate(r.spent_on)}</td>
    <td class="num">${money(r.rupees)}</td><td><button aria-label="Edit ${escapeText(r.description)}" class="icon" data-id="${r.id}">${icon("edit")}</button></td></tr>`).join("")}</tbody></table>`;
  $("pager").hidden=!full||pages<2;
  $("page").textContent=page+" of "+pages;
  $("prev").disabled=page===1; $("next").disabled=page===pages;
}
async function render(){
  const ticket=++requestId;
  page=1;
  const mode=view();
  $("title").textContent={overview:"Spending overview",expenses:"Expenses",reports:annual?"Annual report":"Monthly report"}[mode];
  $("subline").textContent=mode==="reports"?periodName()+" · INR":demo()?"Sample expenses · Changes reset on refresh":"";
  $("cards").hidden=mode==="expenses";
  $("account").textContent=hostedDemo?"Start empty":demo()?"Sign in":"Sign out";
  $("who").textContent=demo()?"Demo mode":session.username;
  $("foot").textContent=demo()?"Sample data only. Changes reset when you refresh.":"Saved to your account · INR";
  $("reset").hidden=!demo();
  $("manage-code").hidden=demo();
  $("recovery-tip").hidden=demo()||!session.needs_code;
  $("period").innerHTML=icon("calendar")+periodName();
  $("monthly").setAttribute("aria-pressed",String(!annual));
  $("annual").setAttribute("aria-pressed",String(annual));
  document.querySelectorAll("nav a").forEach(a=>a.setAttribute("aria-current",a.hash==="#"+mode?"page":"false"));
  errorMessage($("error"),"");
  try{
    if(!demo())$("dashboard").hidden=true;
    const report=demo()?localReport(period()):await api("report?period="+period());
    if(ticket!==requestId)return;
    data=report;renderCards();renderBudget();renderRows();$("dashboard").hidden=false;
  }catch(e){$("dashboard").hidden=true;errorMessage($("error"),e.message);}
}
function confirmAction(title,details,verb){
  const box=$("confirm");
  $("question").textContent=title;$("detail").textContent=details;$("yes").textContent=verb;
  box.returnValue="no";box.showModal();
  return new Promise(resolve=>box.addEventListener("close",()=>resolve(box.returnValue==="yes"),{once:true}));
}
function openEntry(row){
  editing=row?.id;
  const f=$("entry");
  f.reset();
  errorMessage(f.querySelector(".warning"),"");
  $("editor-title").textContent=row?"Edit expense":"Add expense";
  $("remove").hidden=!row;
  f.elements.spent_on.value=row?.spent_on||(today.startsWith(period())?today:ym+"-01");
  if(row){
    f.elements.description.value=row.description;f.elements.amount.value=String(row.rupees);
    f.elements.category.value=row.category;
  }
  $("editor").showModal();
}
$("entry").onsubmit=async e=>{
  e.preventDefault();
  const f=e.currentTarget,obj=Object.fromEntries(new FormData(f));
  obj.description=obj.description.trim();obj.id=editing;
  const btn=f.querySelector(".primary");btn.disabled=true;
  try{
    if(!obj.description||!/^[0-9]{1,7}$/.test(obj.amount)||Number(obj.amount)<1)throw Error("Use a description and whole rupees from ₹1 to ₹99,99,999.");
    if(demo()){
      obj.rupees=Number(obj.amount);
      obj.id=editing||1+Math.max(0,...demoRows.map(r=>r.id));
      demoRows=demoRows.filter(r=>r.id!==obj.id);demoRows.push(obj);
    }else await api("save",obj);
    ym=obj.spent_on.slice(0,7);$("filter").value=$("search").value="";
    $("editor").close();await render();notify(demo()?"Demo updated · temporary only":"Expense saved");
  }catch(err){errorMessage(f.querySelector(".warning"),err.message);}
  finally{btn.disabled=false;}
};
$("remove").onclick=async()=>{
  if(!await confirmAction("Delete expense?","This entry will be removed from your reports.","Delete"))return;
  try{
    if(demo())demoRows=demoRows.filter(r=>r.id!==editing);else await api("delete",{id:editing});
    $("editor").close();await render();notify("Expense removed");
  }catch(err){errorMessage($("entry").querySelector(".warning"),err.message);}
};
$("rows").onclick=e=>{
  const month=e.target.closest("[data-month]");
  if(month){
    ym=month.dataset.month;
    annual=false;
    render();
    window.scrollTo(0,0);
    return;
  }
  const b=e.target.closest("[data-id]");if(b)openEntry(data.rows.find(r=>r.id===Number(b.dataset.id)));
};
$("zeros").onclick=()=>{includeZero=!includeZero;renderReport();};
$("breakdown").onclick=e=>{
  const link=e.target.closest("[data-category]");
  if(link){
    $("search").value="";
    $("filter").value=link.dataset.category;
  }
};
$("all").onclick=()=>{$("search").value=$("filter").value="";};
$("add").onclick=()=>openEntry();
$("monthly").onclick=()=>{annual=false;render();};
$("annual").onclick=()=>{annual=true;render();};
$("amounts").onclick=()=>{percent=!percent;renderCards();};
$("period").onclick=()=>{
  $("mo-label").hidden=annual;$("yr").value=ym.slice(0,4);
  $("mo").selectedIndex=+ym.slice(5)-1;$("picker").showModal();
};
$("choose").onsubmit=e=>{
  e.preventDefault();ym=Number($("yr").value)+"-"+pad($("mo").selectedIndex+1);
  $("picker").close();render();
};
$("now").onclick=()=>{ym=today.slice(0,7);$("picker").close();render();};
$("prev").onclick=()=>{page--;renderRows();};
$("next").onclick=()=>{page++;renderRows();};
$("filter").onchange=$("search").oninput=()=>{page=1;if(data)renderRows();};
$("reset").onclick=async()=>{
  if(await confirmAction("Reset sample data?","Discard your demo edits and restore the example expenses.","Reset")){
    demoRows=sampleRows();ym=today.slice(0,7);demoBudgets.clear();demoBudgets.set(ym,18000);
    $("search").value=$("filter").value="";render();
  }
};
function authMode(create){
  signup=create;$("auth-title").textContent=$("submit-auth").textContent=create?"Create account":"Sign in";
  $("forgot").hidden=create;
  $("switch").textContent=create?"Sign in instead":"Create account";
  $("credentials").elements.password.autocomplete=create?"new-password":"current-password";
  errorMessage($("credentials").querySelector(".warning"),"");
}
$("switch").onclick=()=>authMode(!signup);
$("account").onclick=async()=>{
  if(hostedDemo){
    if(await confirmAction("Start with an empty demo?","This clears your example expenses until you refresh. Use fictional details only.","Start empty")){
      demoRows=[];demoBudgets.clear();render();
    }
  }else if(demo()){
    authMode(false);$("auth").showModal();
  }else{
    try{await api("logout",{});location.reload();}catch(e){errorMessage($("error"),e.message);}
  }
};
$("credentials").onsubmit=async e=>{
  e.preventDefault();
  const form=e.currentTarget;
  const create=signup;
  $("submit-auth").disabled=$("switch").disabled=$("forgot").disabled=true;
  try{
    const {code,expires,...profile}=await api(create?"register":"login",Object.fromEntries(new FormData(form)));
    session=profile;
    form.reset();$("auth").close();$("filter").value=$("search").value="";
    if(code)showCode({code,expires},"Account created for "+session.username+".");
    ym=today.slice(0,7);await render();if(!code)notify("Signed in as "+session.username);
  }catch(err){errorMessage(form.querySelector(".warning"),err.message);}
  finally{$("submit-auth").disabled=$("switch").disabled=$("forgot").disabled=false;}
};
$("auth").onclose=()=>$("credentials").reset();
function showCode(result,message){
  $("issued-status").textContent=message;
  $("one-time").textContent=result.code;
  const expires=new Date(result.expires*1000).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"});
  $("expires").textContent="Shown once. Valid for one reset until "+expires+".";
  $("copy-status").textContent="";
  $("issued").showModal();
}
$("code-saved").onclick=()=>$("issued").close();
$("issued").onclose=()=>{
  $("one-time").textContent="";
  $("issued-status").textContent="";
  if(demo()){authMode(false);$("auth").showModal();}
};
$("copy-code").onclick=async()=>{
  try{
    await navigator.clipboard.writeText($("one-time").textContent);
    $("copy-status").textContent="Copied. Save it privately and clear your clipboard.";
  }catch{
    $("copy-status").textContent="Select the code above to copy it manually.";
  }
};
$("forgot").onclick=()=>{
  $("recover-form").elements.username.value=$("credentials").elements.username.value;
  $("auth").close();$("recover").showModal();
};
$("back-login").onclick=()=>{
  $("recover").close();authMode(false);$("auth").showModal();
};
$("manage-code").onclick=$("setup-code").onclick=()=>$("replace").showModal();
for(const id of ["recover","replace"]){
  const box=$(id),form=$(id+"-form"),warning=form.querySelector(".warning");
  const reset=id==="recover";
  box.onclose=()=>{form.reset();errorMessage(warning,"");};
  form.onsubmit=async e=>{
    e.preventDefault();
    const fields=form.elements;
    const payload={password:fields.password.value};
    if(reset){
      if(payload.password!==fields.confirm.value){
        errorMessage(warning,"The two passwords must match.");return;
      }
      payload.username=fields.username.value;
      payload.code=fields.code.value;
    }
    const buttons=form.querySelectorAll("button");
    buttons.forEach(b=>b.disabled=true);
    box.oncancel=event=>event.preventDefault();
    try{
      const result=await api(reset?"reset-password":"recovery-code",payload);
      form.reset();box.close();
      if(!reset){session.needs_code=false;$("recovery-tip").hidden=true;}
      showCode(result,reset?"Password changed. Save your replacement code, then sign in with your new password.":"Your new code is ready. Older codes no longer work.");
    }catch(err){errorMessage(warning,err.message);}
    finally{buttons.forEach(b=>b.disabled=false);box.oncancel=null;}
  };
}
$("print").onclick=()=>window.print();
$("csv").onclick=()=>{
  const rows=[["Date","Description","Category","Amount (INR)"],...data.rows.map(r=>[r.spent_on,r.description,r.category,String(r.rupees)])];
  function field(s){
    const safe=/^\s*[=+@\-\t\r]/.test(s)?"'"+s:s;
    return '"'+safe.replaceAll('"','""')+'"';
  }
  const csv=rows.map(r=>r.map(field).join(",")).join("\r\n");
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));
  link.download="spendy-span-"+data.period+".csv";link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
document.querySelectorAll(".close").forEach(b=>b.onclick=()=>b.closest("dialog").close());
window.onhashchange=()=>{render();window.scrollTo(0,0);};
window.addEventListener("pageshow",e=>{if(e.persisted&&!hostedDemo)location.reload();});
(async()=>{
  try{
    if(!hostedDemo)session=await api("session");
    await render();
  }catch(e){errorMessage($("error"),"Could not connect. Start Python and open the server URL. "+e.message);}
})();
