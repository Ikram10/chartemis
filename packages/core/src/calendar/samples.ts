/**
 * Trimmed copies of each official schedule, as served on 28 Nov 2026, for the parser tests. Re-fetch
 * and replace one when its source changes format (the job logs a source that parses to no events).
 * BLS refuses requests without a contact User-Agent, so its sample is synthetic until the first real fetch.
 */

/** BEA's release calendar (bea.gov/news/schedule/ics/online-calendar-subscription.ics), fetched 28 Nov 2026, six events kept. Both DTSTART forms, a folded title and a fold inside an escape. */
export const BEA_ICS = String.raw`BEGIN:VCALENDAR
VERSION:2.0
PRODID://BEA-Release-Calendar-Subscription//
NAME:BEA-Release-Calendar-Subscription
X-WR-CALNAME:BEA-Release-Calendar-Subscription
TZID:America/New_York
X-WR-TIMEZONE:America/New_York
BEGIN:VEVENT
SUMMARY:U.S. International Trade in Goods and Services\, November 2024
DTSTART;VALUE=DATE-TIME:20250107T133000Z
DURATION:PT30M
DTSTAMP;VALUE=DATE-TIME:20250923T143030Z
UID:0fa03438-49ca-472e-a96c-02e3c21ad4b7
SEQUENCE:0
DESCRIPTION:www.bea.gov
END:VEVENT
BEGIN:VEVENT
SUMMARY:Gross Domestic Product\, 4th Quarter and Year 2024 (Advance Estima
 te)
DTSTART;VALUE=DATE-TIME:20250130T133000Z
DURATION:PT30M
DTSTAMP;VALUE=DATE-TIME:20250923T143030Z
UID:2ec758be-402b-4164-9af0-55c3c0edb310
SEQUENCE:0
DESCRIPTION:www.bea.gov
END:VEVENT
BEGIN:VEVENT
SUMMARY:GDP (Second Estimate) and Corporate Profits\, 3rd Quarter 2026
DTSTART:20261125T133000Z
DURATION:PT30M
DTSTAMP:20250929T114611Z
UID:395d58c3-51cf-44ef-b5bd-d35240623299
SEQUENCE:0
DESCRIPTION:www.bea.gov
END:VEVENT
BEGIN:VEVENT
SUMMARY:Personal Income and Outlays\, October 2026
DTSTART:20261125T133000Z
DURATION:PT30M
DTSTAMP:20250929T114611Z
UID:c6b23055-287a-4975-bcf7-026c2c6dd8e1
SEQUENCE:0
DESCRIPTION:www.bea.gov
END:VEVENT
BEGIN:VEVENT
SUMMARY:GDP (Third Estimate)\, Industries\, Corporate Profits\, State GDP\
 , and State Personal Income\, 3rd Quarter 2026
DTSTART:20261223T133000Z
DURATION:PT30M
DTSTAMP:20250929T114611Z
UID:0a2682b1-41aa-4ec7-992e-07c8bfc1b92e
SEQUENCE:0
DESCRIPTION:www.bea.gov
END:VEVENT
BEGIN:VEVENT
SUMMARY:Personal Income and Outlays\, November 2026
DTSTART:20261223T133000Z
DURATION:PT30M
DTSTAMP:20250929T114611Z
UID:715d281b-925d-40f9-8400-6a9096a861ec
SEQUENCE:0
DESCRIPTION:www.bea.gov
END:VEVENT
END:VCALENDAR
`;

/** The Bank of Canada's upcoming-events iCal feed (bankofcanada.ca/?feed=ical&content_type=upcoming-events), fetched 28 Nov 2026, four events kept (HTML descriptions removed). */
export const BOC_ICS = String.raw`BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Bank of Canada//iCal feed generator//EN
X-WR-CALNAME:Upcoming Events
BEGIN:VEVENT
UID:256071@bank-banque-canada.ca
DTSTAMP:20261124T231900Z
DTSTART:20261124T231900Z
DTEND:20261124T234900Z
LOCATION:
SUMMARY:Speech: Tiff Macklem, Governor
DESCRIPTION:Economic Club of Canada\nToronto, ON\nRemarks will be publish
 ed on the Bank’s website.Live audio and video webcasts of the speech will
  be available on the Bank’s website.There will be a press conference foll
 owing this event.InformationSee the .\n
END:VEVENT
BEGIN:VEVENT
UID:247290@bank-banque-canada.ca
DTSTAMP:20261209T144500Z
DTSTART:20261209T144500Z
DTEND:20261209T151500Z
LOCATION:
SUMMARY:Interest Rate Announcement
DESCRIPTION:09:45 (ET)\nOn  each year, the Bank of Canada announces the s
 etting for the overnight rate target in a press release explaining the fa
 ctors behind the decision.\n
END:VEVENT
BEGIN:VEVENT
UID:256077@bank-banque-canada.ca
DTSTAMP:20261215T232600Z
DTSTART:20261215T232600Z
DTEND:20261215T235600Z
LOCATION:
SUMMARY:Speech: Tiff Macklem, Governor
DESCRIPTION:Greater Vancouver Board of Trade\nVancouver, British Columbia
 \nRemarks will be published on the Bank’s website.Live audio and video we
 bcasts of the speech will be available on the Bank’s website.There will b
 e a press conference following this event.InformationMedia advisory to co
 me.\n
END:VEVENT
BEGIN:VEVENT
UID:256974@bank-banque-canada.ca
DTSTAMP:20270127T144500Z
DTSTART:20270127T144500Z
DTEND:20270127T151500Z
LOCATION:
SUMMARY:Interest Rate Announcement and Monetary Policy Report
DESCRIPTION:09:45 (ET)\nOn  each year, the Bank of Canada announces the s
 etting for the overnight rate target in a press release explaining the fa
 ctors behind the decision. Four times a year, Governing Council presents 
 the : the Bank’s base-case projection for inflation and growth in the Can
 adian economy, and its assessment of risks.\n
END:VEVENT
END:VCALENDAR
`;

/** The Fed Board's calendar JSON (federalreserve.gov/json/calendar.json), fetched 28 Nov 2026, twelve events kept. */
export const FED_JSON = String.raw`{
 "events": [
  {
   "description": "&lt;p&gt;Two-day meeting, December 8 - 9&lt;/p&gt;&#10;&#10;&lt;p&gt;Press Conference&lt;/p&gt;",
   "title": "FOMC Meeting",
   "time": "2:00 p.m.",
   "month": "2026-12",
   "days": "9",
   "type": "FOMC"
  },
  {
   "link": "https://www.federalreserve.gov/live-broadcast.htm",
   "title": "FOMC Press Conference",
   "time": "2:30 p.m.",
   "month": "2026-12",
   "days": "9",
   "type": "FOMC"
  },
  {
   "description": "&lt;p&gt;Meeting of December 8-9&lt;/p&gt;",
   "title": "FOMC Minutes",
   "time": "2:00 p.m.",
   "month": "2026-12",
   "days": "30",
   "type": "FOMC"
  },
  {
   "description": "Artificial Intelligence",
   "live": "https://aisymposium.finreglab.org/press",
   "location": "At the FinRegLab 2026 AI Symposium, Washington, D.C.",
   "title": "Discussion - Governor Michael S. Barr",
   "time": "2:15 p.m.",
   "month": "2026-11",
   "days": "19",
   "type": "Speeches"
  },
  {
   "description": "Economic Shocks",
   "live": "https://teams.microsoft.com/meet/2130457444862160?p=ynp4cqfcaAtsBBBsTM",
   "location": "At the International Monetary Fund (IMF) and Central Bank of Brazil conference &quot;A Quarter Century of Inflation Targeting in Latin America: Progress, Challenges, and the Road Ahead&quot; (virtual)",
   "title": "Discussion - Vice Chair Philip N. Jefferson",
   "time": "9:25 a.m.",
   "month": "2026-11",
   "days": "19",
   "type": "Speeches"
  },
  {
   "description": "Modernizing Banking Supervision: A Shared Agenda for the Americas (via pre-recorded video)",
   "location": "At a meeting with the Association of Supervisors of Banks of the Americas, Basel Committee on Banking Supervision, and Financial Stability Institute",
   "title": "Speech - Vice Chair for Supervision Michelle W. Bowman",
   "time": "7:25 a.m.",
   "month": "2026-11",
   "days": "25",
   "type": "Speeches"
  },
  {
   "description": "Hearing on Oversight of Prudential Regulators",
   "live": "https://financialservices.house.gov/",
   "location": "Before the U.S. House Financial Services Committee",
   "title": "Testimony - Vice Chair for Supervision Michelle W. Bowman",
   "time": "10:00 a.m.",
   "month": "2026-12",
   "days": "1",
   "type": "Testimony"
  },
  {
   "title": "Senior Credit Officer Opinion Survey on Dealer Financing Terms (SCOOS)",
   "time": "2:00 p.m.",
   "month": "2026-12",
   "days": "17",
   "type": "Stat"
  },
  {
   "title": "G.5 - Foreign Exchange Rates",
   "time": "4:15 p.m.",
   "month": "2026-12",
   "days": "1",
   "type": "Stat"
  },
  {
   "description": "&lt;p&gt;Publication date for this release is approximate.&lt;/p&gt;",
   "title": "G.20 - Finance Companies",
   "time": "",
   "month": "2026-12",
   "days": "31",
   "type": "Stat"
  },
  {
   "title": "Z.1 - Financial Accounts of the United States",
   "time": "12:00 p.m.",
   "month": "2026-12",
   "days": "10",
   "type": "Stat"
  },
  {
   "title": "G.19 - Consumer Credit",
   "time": "3:00 p.m.",
   "month": "2026-12",
   "days": "7",
   "type": "Stat"
  }
 ]
}`;

/** Census's 2026 economic indicator list view (census.gov/economic-indicators/calendar-listview-2026.html), fetched 28 Nov 2026: the header and five December rows. */
export const CENSUS_HTML = String.raw`        <table class="sortable" width="100%" border="0" id="calendar">
            <tr height="20">
               <th width="62%" height="20"><span class="list">Indicator</span></th>
               <th width="14%">Release Date</th>
               <th width="9%">Time</th>
               <th width="15%">Period Covered</th>
            </tr>
            <tr height="20">
               <td height="20"><a href="/services/index.html">Quarterly Services Survey</a></td>
               <td sorttable_customkey="202612101000">December 10, 2026</td>
               <td>10:00 AM</td>
               <td>Third Quarter 2026</td>
			      <td class="hiden" >A202612101000</td>
               <td class="hiden" >A202603</td>
            </tr>
            <tr height="20">
               <td height="20"><a href="/econ/bfs/index.html">Business Formation Statistics</a></td>
               <td sorttable_customkey="202612111000">December 11, 2026</td>
               <td>10:00 AM</td>
               <td>November 2026</td>
			      <td class="hiden" >A202612111000</td>
               <td class="hiden" >A202611</td>
            </tr>
            <tr height="20">
               <td height="20"><a href="/retail">Advance Monthly Sales for Retail and Food Services</a></td>
               <td sorttable_customkey="202612160830">December 16, 2026</td>
               <td>8:30 AM</td>
               <td>November 2026</td>
			      <td class="hiden" >A202612160830</td>
               <td class="hiden" >A202611</td>
            </tr>
            <tr height="20">
               <td height="20"><a href="/mtis/">Manufacturing and Trade: Inventories and Sales</a></td>
               <td sorttable_customkey="202612161000">December 16, 2026</td>
               <td>10:00 AM</td>
               <td>October 2026</td>
			      <td class="hiden" >A202612161000</td>
               <td class="hiden" >A202610</td>
            </tr>
            <tr height="20">
               <td height="20"><a href="/construction/nrc">New Residential Construction (Building Permits, Housing Starts, and Housing Completions)</a></td>
               <td sorttable_customkey="202612170830">December 17, 2026</td>
               <td>8:30 AM</td>
               <td>November 2026</td>
			      <td class="hiden" >A202612170830</td>
               <td class="hiden" >A202611</td>
        </table>`;

/** The ECB's Governing Council meeting schedule (ecb.europa.eu/press/calendars/mgcgc/html/index.en.html), fetched 28 Nov 2026: the first eight entries. */
export const ECB_HTML = String.raw`<dl>
<dt>  
16/12/2026
</dt>
<dd>        
Governing Council of the ECB: monetary policy meeting in Frankfurt (Day 1)<br>
</dd>          
<dt>  
17/12/2026
</dt>
<dd>        
Governing Council of the ECB: monetary policy meeting in Frankfurt (Day 2), followed by press conference<br>
</dd>          
<dt>  
03/02/2027
</dt>
<dd>        
Governing Council of the ECB: monetary policy meeting in Frankfurt (Day 1)<br>
</dd>          
<dt>  
04/02/2027
</dt>
<dd>        
Governing Council of the ECB: monetary policy meeting in Frankfurt (Day 2), followed by press conference<br>
</dd>          
<dt>  
24/02/2027
</dt>
<dd>        
Governing Council of the ECB: non-monetary policy meeting (virtual)<br>
</dd>          
<dt>  
17/03/2027
</dt>
<dd>        
Governing Council of the ECB: monetary policy meeting in Frankfurt (Day 1)<br>
</dd>          
<dt>  
18/03/2027
</dt>
<dd>        
Governing Council of the ECB: monetary policy meeting in Frankfurt (Day 2), followed by press conference<br>
</dd>          
<dt>  
07/04/2027
</dt>
<dd>        
Governing Council of the ECB: non-monetary policy meeting (virtual)<br>
</dd>          
<dt>  
</dd>
</dl>`;

/** Statistics Canada's upcoming releases (www150.statcan.gc.ca/n1/dai-quo/cal2-eng.htm), fetched 28 Nov 2026: the range heading and two days (staff contact lines removed). */
export const STATCAN_HTML = String.raw`<h2>November 30<span class="hd3">&#160;to&#160;</span>December 11, 2026</h2>
<p>This list is compiled for planning purposes only. The list may also be updated periodically online. Releases are published in <em>The Daily</em> each working day at 8:30 a.m. Eastern.</p>
<div class="calendar">
<h3 class="hd1">November&#160;30</h3>
<hr /><ol class="upcominglist">

<li><div class="releaseblock">
<div class="lockup">(lockup)</div>
<div class="releaseinfo">
<div class="rtitle">Gross domestic product, income and expenditure, <span class="refper">third quarter 2026</span></div>
</div></div>
</ol><h3 class="hd1">December&#160;3</h3>
<hr /><ol class="upcominglist">

<li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Indigenous people with disabilities in Canada: Updated findings for First Nations people living off reserve, M&#233;tis and Inuit, <span class="refper">2022</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Labour productivity, hourly compensation and unit labour cost, <span class="refper">third quarter 2026</span></div>
</div></div>
</ol><h3 class="hd1">December&#160;4</h3>
<hr /><ol class="upcominglist">

<li><div class="releaseblock">
<div class="lockup">(lockup)</div>
<div class="releaseinfo">
<div class="rtitle">Labour Force Survey, <span class="refper">November 2026</span></div>
</div></div>
</li></ol></div></div></div>`;

/**
 * SYNTHETIC: BLS refused this fetch on 28 Nov 2026 (its usage policy needs a contact User-Agent).
 * Shaped as a standard iCalendar with a zoned start (the alias "US-Eastern") and one UTC start;
 * the dates are BLS's usual pattern, not its schedule. Replace with a real copy after the first run.
 */
export const BLS_ICS_SYNTHETIC = String.raw`BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Synthetic//BLS shape//EN
BEGIN:VEVENT
UID:synthetic-cpi-2026-11
DTSTART;TZID=US-Eastern:20261210T083000
SUMMARY:Consumer Price Index for November 2026
END:VEVENT
BEGIN:VEVENT
UID:synthetic-empsit-2026-11
DTSTART;TZID=US-Eastern:20261204T083000
SUMMARY:Employment Situation for November 2026
END:VEVENT
BEGIN:VEVENT
UID:synthetic-state-2026-10
DTSTART:20261218T150000Z
SUMMARY:State Employment and Unemployment for October 2026
END:VEVENT
BEGIN:VEVENT
UID:synthetic-holiday
DTSTART;VALUE=DATE:20261225
SUMMARY:Federal holiday
END:VEVENT
END:VCALENDAR
`;
