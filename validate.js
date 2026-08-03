const fs = require('fs');
const js   = fs.readFileSync('./script.js', 'utf8');
const html = fs.readFileSync('./index.html', 'utf8');

// Check all chart canvas IDs referenced in JS exist in HTML
const chartIds = [...js.matchAll(/upsertChart\('([^']+)'/g)].map(m => m[1]);
const missing  = chartIds.filter(id => !html.includes('id="' + id + '"'));
console.log('Chart IDs in JS:', chartIds.length);
console.log('Missing canvas IDs in HTML:', missing.length ? missing : 'None');

// Check key filter IDs referenced in JS exist in HTML
const filterIds = ['f-dateFrom','f-dateTo','f-branch','f-city','f-customerType','f-membership','f-segment','f-category','f-payment','f-channel','applyFilters','resetFilters','filterCount','globalSearch','darkModeToggle','exportCSV','exportPNG','filterToggleBtn','filterPanel','dashboardMain','kpiGrid','insightsGrid','recsGrid','loadingOverlay'];
const missingEl = filterIds.filter(id => !html.includes('id="' + id + '"'));
console.log('Missing element IDs:', missingEl.length ? missingEl : 'None');

console.log('\nFile sizes:');
console.log('  index.html:', fs.statSync('./index.html').size, 'bytes');
console.log('  style.css: ', fs.statSync('./style.css').size, 'bytes');
console.log('  script.js: ', fs.statSync('./script.js').size, 'bytes');
console.log('  dataset:   ', fs.statSync('./coffee_shop_dataset.json').size, 'bytes');
