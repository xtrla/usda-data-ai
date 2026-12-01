// Set JSDOM_MODULE to the jsdom package's lib/api.js if installed separately.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {JSDOM}=await import(process.env.JSDOM_MODULE || 'jsdom');
const frontend=(file)=>readFileSync(new URL('../../frontend/'+file,import.meta.url),'utf8');
const date='2026-11-30';
const market='New York';
const category='fruits';
const page='https://www.agra-x.com/reports?'+new URLSearchParams({date,market,category});
const {window}=new JSDOM(frontend('reports/index.html'),{url:page,runScripts:'outside-only'});
try {
  const urls=[];
  const row={market,market_type:'terminal',commodity_type:category,report_date:date,
    row_hash:'mango-kent',source_report:'NX_FV010',commodity:'Mangoes',variety:'KENT',
    origin:'Brazil',package:'4 kg containers',size:'8s',price_low:7,price_high:9};
  window.AGRAX_API_BASE='https://api.example.test';
  window.matchMedia=()=>({matches:true,addEventListener(){}});
  // Force a lookup for this date without launching unrelated background reads.
  window.AGX_SNAPSHOT={generated_at:new Date().toISOString(),rows:[],histories:{}};
  window.fetch=async url=>{
    urls.push(new URL(url));
    if (urls.length===1) return {ok:false,status:500,text:async()=>''};
    return {ok:true,json:async()=>[row,{...row,market:'Boston',row_hash:'other'}]};
  };
  for(const file of ['js/api.js','js/commodity-quotes.js','dashboard/data.js',
    'workspace/routes.js','workspace/app.js']) window.eval(frontend(file));
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  await settle();
  assert.match(window.document.querySelector('#report-content').textContent,/Report unavailable/);
  window.document.querySelector('#report-retry').click();
  await settle();
  assert.deepEqual(urls.map(url=>[url.pathname,Object.fromEntries(url.searchParams)]),[
    ['/reports/terminal',{date,market,category}],
    ['/reports/terminal',{date,market,category}],
  ]);
  assert.match(window.document.querySelector('#report-content').textContent,/Mangoes/);
  assert.equal(window.document.querySelector('#report-line-count').textContent,'1 price lines');
  assert.equal(window.document.querySelector('#print-report').disabled,false);
} finally {
  window.close();
}
console.log('PASS dated report page scopes requests and renders the exact publication after Retry');
