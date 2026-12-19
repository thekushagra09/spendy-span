/* Run with node tests/dashboard.cjs. No browser, database, or network is needed. */
const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root,"docs","index.html"),"utf8");
const script = fs.readFileSync(path.join(root,"static","app.js"),"utf8").replace(/\r\n/g, "\n");
assert.ok(html.replace(/\r\n/g, "\n").includes("<script>"+script+"</script>"),"Rebuild the demo with python build_demo.py");
assert.ok(html.includes('data-mode="demo"'));

const elements = {};
for (const [,id] of html.matchAll(/ id="([\w-]+)"/g)) {
  assert.ok(!elements[id], "Duplicate element ID " + id);
  elements[id] = {
    value:"", dataset:{}, setAttribute(){}, close(){}, reset(){}, focus(){},
    showModal(){}, querySelector(){return {};}, addEventListener(){}
  };
}
const document = {
  documentElement:{dataset:{mode:"demo"}},
  getElementById:id=>elements[id],
  querySelectorAll:()=>[]
};
const location = {hash:""};
const context = vm.createContext({document, location, window:{addEventListener(){},scrollTo(){}},
                                    setTimeout:()=>{},clearTimeout(){}});
const run = src => vm.runInContext(src,context);
run(script);
(async()=>{
  assert.equal(elements.error.textContent, "");
  assert.equal(run("data.total"),14282);
  assert.equal(elements.balance.textContent,"₹3,718 left");
  for(const [spent,level] of [[0,"ok"],[1599,"ok"],[1600,"near"],[1800,"near"],[2000,"reached"],[2001,"over"]]){
    assert.equal(run("budgetStatus("+spent+",2000).level"),level);
  }
  assert.equal(run("budgetStatus(1800,2000).text"),"Near limit · ₹200 left");
  assert.equal(run("budgetStatus(1800,1500).text"),"₹300 over budget");
  elements["edit-budget"].onclick();
  const initial = run("data.total");
  for (const value of ["0","0.50","1e3","-5",""]) {
    elements["budget-input"].value=value;
    await run("changeBudget('save')");
    assert.equal(run("data.budget"),18000);
    assert.ok(elements["budget-error"].textContent);
  }
  for (const [value,expected] of [["15000","near"],["14282","reached"],["14000","over"]]){
    elements["budget-input"].value=value;
    await run("changeBudget('save')");
    assert.equal(elements.budget.dataset.state,expected);
  }
  assert.equal(elements.balance.textContent,"₹282 over budget");
  await run("const previousMonth=ym;ym=ym==='2024-02'?'2025-02':'2024-02';render()");
  assert.equal(run("data.budget"),null);
  await run("ym=previousMonth;render()");
  assert.equal(run("data.budget"),14000);
  await run("changeBudget('remove')");
  assert.equal(run("data.budget"),null);
  assert.equal(run("data.total"),initial);
  location.hash="#reports";
  await run("annual=true;render()");
  assert.equal(elements.budget.hidden,true);
  assert.ok(elements.rows.innerHTML.includes("Share of total"));
  await run("annual=false;ym='2024-02';demoRows=[];render()");
  assert.ok(elements.rows.innerHTML.includes("No spending"));
  elements.zeros.onclick();
  assert.equal((elements.rows.innerHTML.match(/<tbody>(.*?)<\/tbody>/s)[1].match(/<tr>/g)||[]).length,29);
  console.log("Dashboard checks passed: alerts, per-month budgets, editing, removal, totals and empty periods.");
})().catch(error=>{console.error(error);process.exitCode=1;});
