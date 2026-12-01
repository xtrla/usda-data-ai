const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const api = readFileSync(path.join(__dirname, '../../frontend/js/api.js'), 'utf8');
test('dated report API client encodes the publication scope and preserves legacy calls', async () => {
  const urls = [];
  const window = { AGRAX_API_BASE: 'https://example.test' };
  vm.runInNewContext(api, {window, URLSearchParams,
    fetch: async url => {
      urls.push(new URL(url));
      return {ok:true, json:async () => []};
    },
  });
  await window.agraxAPI.reportTerminal('2026-11-30', {market:'New York', category:'fruits'});
  await window.agraxAPI.reportTerminal('2026-11-30');
  await window.agraxAPI.reportTerminal();
  assert.deepEqual(urls.map(url => [url.pathname, Object.fromEntries(url.searchParams)]), [
    ['/reports/terminal', {date:'2026-11-30', market:'New York', category:'fruits'}],
    ['/reports/terminal', {date:'2026-11-30'}],
    ['/reports/terminal', {}],
  ]);
});
