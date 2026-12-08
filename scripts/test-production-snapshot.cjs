'use strict';
const assert=require('node:assert/strict');

const {productionSnapshot,reviewSections}=require('../ui/shared-relationship-history.js');
const sample='Power BI (Dec 7, rolling 12 months): 13 leads · 4 closings · Level A. Last lead: Nov 30, 2026. Last closing: Dec 4, 2026.\nGrowth opportunity: Protect the relationship.';
const p=productionSnapshot(reviewSections(sample).production,'2026-12-07');
assert.deepEqual(p,{reportDate:'12/7/26',leads:'13',closings:'4',level:'A',lastLead:'11/30/26',lastClosing:'12/4/26',context:''});
const pending=productionSnapshot('Power BI (Dec 7, 2026, rolling 12 months): 84 leads · 7 closings · Level A. 3 more closings to reach Channel at the current rolling-year count. Last lead: Nov 16, 2026. Report lists Dec 18, 2026 as a closing date; confirm funding.','2026-12-07');
assert.equal(pending.lastClosing,'');assert.match(pending.context,/3 more closings/);assert.match(pending.context,/12\/18\/26.*confirm funding/);
const older=productionSnapshot('Power BI (Nov 25, 2026, rolling 12 months): 1 lead · 0 closings · Level C. Not in the Dec 7 import; these are the last verified figures. Last lead: Aug 27, 2026.','2026-12-07');
assert.equal(older.closings,'0');assert.equal(older.reportDate,'11/25/26');assert.match(older.context,/last verified figures/);
assert.equal(productionSnapshot('Power BI (Dec 7): Not listed in the report I reviewed; leads and closings are not confirmed.','2026-12-07'),null);
