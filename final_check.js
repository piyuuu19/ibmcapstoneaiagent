const fs = require('fs');
const js   = fs.readFileSync('./script.js', 'utf8');
const html = fs.readFileSync('./index.html', 'utf8');
const css  = fs.readFileSync('./style.css',  'utf8');

const fnCount    = (js.match(/^function /gm)   || []).length;
const jsdocCount = (js.match(/\/\*\*/g)         || []).length;
const lineCount  = js.split('\n').length;

console.log('=== script.js stats ===');
console.log('Lines:', lineCount, '| Functions:', fnCount, '| JSDoc blocks:', jsdocCount);

console.log('\n=== Project file sizes ===');
['coffee_shop_dataset.json','index.html','style.css','script.js'].forEach(f => {
  const s = fs.statSync('./' + f);
  console.log(' ', f, '-', (s.size / 1024).toFixed(1) + ' KB');
});

console.log('\n=== KPI Presence ===');
const kpis = [
  'Total Revenue','Total Transactions','Total Customers',
  'Average Transaction Value','Total Quantity Sold',
  'Average Discount','Member Ratio','Repeat Customer Ratio'
];
kpis.forEach(k => console.log(' ', k, js.includes(k) ? 'OK' : 'MISSING'));

console.log('\n=== Filter IDs in HTML ===');
const filterIds = [
  'f-dateFrom','f-dateTo','f-branch','f-city','f-customerType',
  'f-membership','f-segment','f-category','f-payment','f-channel'
];
filterIds.forEach(id => {
  const found = html.indexOf('id="' + id + '"') !== -1;
  console.log(' ', id, found ? 'OK' : 'MISSING');
});

console.log('\n=== Dark mode in CSS ===');
const darkRules = (css.match(/\.dark /g) || []).length;
console.log('Dark mode rules:', darkRules);

console.log('\n=== Semantic HTML Tags ===');
['<main','<nav','<section','<footer','<aside'].forEach(t => {
  console.log(' ', t, html.includes(t) ? 'OK' : 'MISSING');
});

console.log('\nAll checks done.');
