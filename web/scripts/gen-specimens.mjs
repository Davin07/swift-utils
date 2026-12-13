// Round 11 document specimens: real rendered pages via HTML screenshots.
// Two typographic pages (a PDF report and a DOCX memo) are composed in HTML
// with real text and tables, then rasterized by Chromium at 800x600.
import { chromium } from '@playwright/test';

const pageCss = `
  * { margin: 0; box-sizing: border-box; }
  body { width: 800px; height: 600px; background: #232c3d; font-family: Georgia, 'Times New Roman', serif; overflow: hidden; }
  .sheet { position: absolute; width: 340px; height: 452px; background: #fbfaf6; box-shadow: 0 18px 40px rgba(0,0,0,.5); padding: 30px 32px; color: #23272e; }
  .back { left: 96px; top: 104px; transform: rotate(-4deg); background: #e3e7ee; }
  .front { left: 300px; top: 74px; transform: rotate(2deg); }
  .chip { display: inline-block; color: #fff; font-family: Arial, sans-serif; font-size: 13px; font-weight: 700; letter-spacing: .04em; padding: 4px 10px; border-radius: 3px; margin-bottom: 14px; }
  h1 { font-size: 21px; line-height: 1.2; margin-bottom: 10px; }
  p { font-size: 12.5px; line-height: 1.55; color: #3c434e; margin-bottom: 10px; }
  table { border-collapse: collapse; width: 100%; font-family: Arial, sans-serif; font-size: 11px; margin-top: 6px; }
  th { text-align: left; padding: 5px 6px; border-bottom: 2px solid #23272e; }
  td { padding: 5px 6px; border-bottom: 1px solid #c9ced8; }
  .num { text-align: right; }
  .foot { position: absolute; bottom: 18px; left: 32px; right: 32px; font-size: 10px; color: #8a93a3; display: flex; justify-content: space-between; }
  ul { font-size: 12.5px; line-height: 1.6; color: #3c434e; margin-left: 18px; }
`;

const pdfHtml = `<!doctype html><style>${pageCss}</style>
<div class="sheet back"><span class="chip" style="background:#8d97a7">PDF</span><h1>Appendix C</h1><p>Survey tables and field notes follow in the annex. Figures are reproduced without alteration from the original workbook.</p></div>
<div class="sheet front"><span class="chip" style="background:#b3402e">PDF</span>
<h1>Quarterly Field Report</h1>
<p>Water levels at the north station held steady through March. Rainfall was six percent below the seasonal average, yet the reservoir closed the quarter within tolerance.</p>
<table><tr><th>Station</th><th class="num">Level (m)</th><th class="num">Change</th></tr>
<tr><td>North intake</td><td class="num">41.2</td><td class="num">+0.3</td></tr>
<tr><td>South basin</td><td class="num">38.7</td><td class="num">-0.1</td></tr>
<tr><td>East channel</td><td class="num">39.4</td><td class="num">+0.8</td></tr>
<tr><td>West sluice</td><td class="num">40.1</td><td class="num">0.0</td></tr></table>
<div class="foot"><span>SwiftUtils sample</span><span>Page 2 of 2</span></div></div>`;

const wordHtml = `<!doctype html><style>${pageCss}</style>
<div class="sheet back"><span class="chip" style="background:#7d94b8">DOCX</span><h1>Draft agenda</h1><p>Items for Thursday were circulated on Monday. Additions are welcome before the draft closes at noon.</p></div>
<div class="sheet front"><span class="chip" style="background:#2e6db3">DOCX</span>
<h1>Project memo</h1>
<p>The redesign is ready for review. This draft replaces the outline from last week and folds in the comments from staging.</p>
<ul><li>Cover the local processing model</li><li>Walk through the worked examples</li><li>Confirm offline behaviour</li></ul>
<p style="margin-top:12px">Next step is a read-through on Thursday. Bring a printed copy if you want to mark it up by hand.</p>
<div class="foot"><span>Draft — do not circulate</span><span>1</span></div></div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
for (const [name, html] of [
  ['public/images/spec-pdf.jpg', pdfHtml],
  ['public/images/spec-word.jpg', wordHtml],
]) {
  await page.setContent(html);
  await page.waitForTimeout(150);
  await page.screenshot({ path: name, type: 'jpeg', quality: 86 });
  console.log(name);
}
await browser.close();
