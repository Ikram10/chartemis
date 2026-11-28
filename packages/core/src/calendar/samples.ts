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

/** Statistics Canada's upcoming releases (www150.statcan.gc.ca/n1/dai-quo/cal2-eng.htm), fetched 28 Nov 2026: the whole page, its menus and headings included (rules audit D1), with staff contact lines and scripts removed. */
export const STATCAN_HTML = String.raw`<!DOCTYPE html>
<!--[if lt IE 9]><html class="no-js lt-ie9" lang="en" dir="ltr"><![endif]--><!--[if gt IE 8]><!-->
<html class="no-js" lang="en" dir="ltr">
<!--<![endif]-->
<head>
<meta charset="utf-8" />
<!-- Web Experience Toolkit (WET) / Bo&#238;te &#224; outils de l'exp&#233;rience Web (BOEW)
     wet-boew.github.io/wet-boew/License-en.html / wet-boew.github.io/wet-boew/Licence-fr.html -->
<title>Release schedule</title>
<meta content="width=device-width,initial-scale=1" name="viewport" />
<meta property="dcterms:service" content="StatCan"/> 
<meta property="dcterms:accessRights" content="2"/>

<link href="/wet-boew4b/assets/favicon.ico" rel="icon" type="image/x-icon">
<link rel="stylesheet" href="/wet-boew4b/css/wet-boew.min.css">

<link rel="stylesheet" href="/wet-boew4b/css/theme.min.css">
<link rel="stylesheet" href="/wet-boew4b/css/statcan.css">
<link rel="stylesheet" href="/wet-boew4b/invitation-manager/Overlay.css"> 

<noscript><link rel="stylesheet" href="/wet-boew4b/css/noscript.min.css" /></noscript>
<!-- Adobe Analytics v5 production version --><!--script src="//assets.adobedtm.com/be5dfd287373/8cdb3d539c44/launch-6df9e9b447f9.min.js"></script-->
<!-- Adobe Analytics v5 staging version --><!--script src="//assets.adobedtm.com/be5dfd287373/8cdb3d539c44/launch-dfa8abb35555-staging.min.js"></script-->
<!-- Adobe Analytics v10 production version -->

<link rel="stylesheet" href="/DailyWet4b/css/daily-wet4b-min.css" /><!-- CustomScriptsCSSEnd -->

</head>
<body vocab="http://schema.org/" typeof="WebPage">
<ul id="wb-tphp">
<li class="wb-slc">
<a class="wb-sl" href="#wb-cont">Skip to main content</a>
</li>
<li class="wb-slc visible-sm visible-md visible-lg">
<a class="wb-sl" href="#wb-info">Skip to "About this site"</a>
</li>
</ul>
<header role="banner">
<div id="wb-bnr" class="container">
<section id="wb-lng" class="visible-md visible-lg text-right">
<h2 class="wb-inv">Language selection</h2>
<div class="row">
<div class="col-md-12">
<ul class="list-inline margin-bottom-none">
<li><a lang="fr" href="/cgi-bin/change.cgi">Fran&#231;ais</a></li>
</ul>
</div>
</div>
</section>
<div class="row">
<div class="brand col-xs-9 col-sm-5 col-md-4">
<a href="https://www.canada.ca/en.html"><img src="/wet-boew4b/assets/sig-blk-gov-en.svg" alt="Government of Canada"><span class="wb-inv"> / <span lang="fr">Gouvernement du Canada</span></span></a>
</div>
<section class="wb-mb-links col-sm-offset-4 col-xs-4 col-sm-3 visible-sm visible-xs" id="wb-glb-mn">
<h2>Search and menus</h2>
<ul class="list-inline text-right chvrn">
<li><a href="#mb-pnl" title="Search and menus" aria-controls="mb-pnl" class="overlay-lnk" role="button"><span class="glyphicon glyphicon-search"><span class="glyphicon glyphicon-th-list"><span class="wb-inv">Search and menus</span></span></span></a></li>
</ul>
<div id="mb-pnl"></div>
</section>

<section id="wb-srch" class="col-lg-offset-2 col-md-offset-2 col-xs-6 text-right visible-md visible-lg">
<h2 class="wb-inv">Search</h2>
<form action="https://www.statcan.gc.ca/search/results/site-search" method="get" name="cse-search-box" role="search" class="form-inline">
<div class="form-group wb-srch-qry">
<label for="wb-srch-q" class="wb-inv">Search Statistics Canada</label>
<input type="hidden" name="fq" value="stclac:2" />
<input id="wb-srch-q" list="wb-srch-q-ac" class="wb-srch-q form-control" name="q" type="search" value="" size="27" maxlength="150" placeholder="Search Statistics Canada">
<datalist id="wb-srch-q-ac">
</datalist>
</div>
<div class="form-group submit">
<button type="submit" id="wb-srch-sub" class="btn btn-primary btn-small" name="wb-srch-sub"><span class="glyphicon-search glyphicon"></span><span class="wb-inv">Search</span></button>
</div>
</form>
</section>
</div>
</div>

<nav role="navigation" id="wb-sm" class="wb-menu visible-md visible-lg" data-trgt="mb-pnl" data-ajax-replace="/wet-boew4b/ajax/sitemenu-en.html" typeof="SiteNavigationElement">
	<div class="container nvbar">
		<h2 class="wb-inv">Topics menu</h2>
		<div class="row">
			<ul class="list-inline menu">
				<li><a href="https://www150.statcan.gc.ca/n1/en/subjects?MM=1">Subjects</a></li>
				<li><a href="https://www150.statcan.gc.ca/n1/en/type/data?MM=1">Data</a></li>
				<li><a href="https://www150.statcan.gc.ca/n1/en/type/analysis?MM=1">Analysis</a></li>
				<li><a href="https://www.statcan.gc.ca/en/reference?MM=1">Reference</a></li>
				<li><a href="https://www.statcan.gc.ca/en/geography?MM=1">Geography</a></li>
				<li><a href="https://www.statcan.gc.ca/en/census?MM=1">Census</a></li>
				<li><a href="https://www.statcan.gc.ca/en/surveys?MM=1">Surveys and statistical programs</a></li>
				<li><a href="https://www.statcan.gc.ca/en/about/statcan?MM=1">About StatCan</a></li>
				<li><a href="https://www.canada.ca/en.html">Canada.ca</a></li>
			</ul>
		</div>
	</div>
</nav>

<nav role="navigation" id="wb-bc" class="" property="breadcrumb">
	<div class="container">
		<div class="row">
<!-- Breadcrumb trail -->
<ol class="breadcrumb">
<li><a href="/start-debut-eng.html">Home</a></li>
<li><em>The Daily</em></li>
</ol>
</div>
</div>
</nav>
</header>

<main role="main" property="mainContentOfPage" class="container">
<h1 property="name" id="wb-cont">Release schedule</h1>

<section>
<div class="moduleHeading">
  <div class="DailyHeading">The Daily</div>	
  <div class="DailySeperator">|</div>
  <div class="DailySearch">
    <a title="Search The Daily" href="#search01" aria-controls="search01" class="wb-lbx btn DailySearchLink" role="button">
       <span class="glyphicon glyphicon-search"></span>
	   <span class="wb-inv">Search The Daily</span>
    </a>
  </div>

  <section id="search01" class="mfp-hide modal-dialog modal-content overlay-def">
    <header class="modal-header">
      <h2 class="modal-title">Search <em>The Daily</em></h2>
    </header>
    <div class="modal-body">
      <form action="//www.statcan.gc.ca/search/results/module-search" method="get" name="daily-search-box" role="search" class="form-inline">
        <label for="daily-srch-q" class="wb-inv">Search website</label>
        <input id="daily-srch-q" list="wb-srch-q-ac" class="wb-srch-q form-control daily-search-input" name="q" type="search" value="" size="27" maxlength="150" placeholder="Search The Daily">
	    <input type="hidden" name="mc" value="dailyle" />
        <button type="submit" class="btn btn-primary daily-search-btn">Search</button>
      </form>
    </div>
  </section>
</div>

<div class="btn-group btn-group-justified" role="group">
	<a class="btn btn-default" href="index-eng.htm"><span class="glyphicon glyphicon-flash"></span>&nbsp;In the news</a>
	<a class="btn btn-default" href="ind1-eng.htm"><span class="glyphicon glyphicon-star"></span>&nbsp;Indicators</a>
	<a class="btn btn-default" href="subjects_sujets-eng.htm"><span class="glyphicon glyphicon-book"></span>&nbsp;Releases by subject</a>
</div>

<div class="btn-group btn-group-justified" role="group">
	<a class="btn btn-default" href="special-eng.htm"><span class="glyphicon glyphicon-link"></span>&nbsp;Special interest</a>
	<a class="btn btn-default btn-primary" href="cal3-eng.htm"><span class="glyphicon glyphicon-calendar"></span>&nbsp;Release schedule</a>
	<a class="btn btn-default" href="info1-eng.htm"><span class="glyphicon glyphicon-info-sign"></span>&nbsp;Information</a>	
</div>

<br /><div class="release_nav">  <a class="btn btn-default btn-sm" href="cal3-eng.htm">All releases</a>  <a class="btn btn-default btn-sm" href="cal1-eng.htm">Major economic releases</a>  <a class="btn btn-default btn-primary btn-sm" href="cal2-eng.htm">Upcoming releases<span class="wb-inv">&#160;- Selected</span></a>  <a class="btn btn-default btn-sm" href="cal4-eng.htm">Products</a></div><h2 class="wb-inv">Upcoming releases</h2><p>View the release dates for the next two weeks.</p><p><a title="PDF version of the upcoming releases" href="/dai-quo/upcoming-a_venir-eng.pdf">PDF version (90 kb)</a></p>

<h2 class="wb-inv">Upcoming releases</h2>

<div class="upcoming"><div class="master">

<h2>November 30<span class="hd3">&#160;to&#160;</span>December 11, 2026</h2>
<p>This list is compiled for planning purposes only. The list may also be updated periodically online. Releases are published in <em>The Daily</em> each working day at 8:30 a.m. Eastern. For more information, contact Media Relations at Media Relations.</p>
<div class="calendar">
<h3 class="hd1">November&#160;30</h3>
<hr /><ol class="upcominglist">

<li><div class="releaseblock">
<div class="lockup">(lockup)</div>
<div class="releaseinfo">
<div class="rtitle">Gross domestic product, income and expenditure, <span class="refper">third quarter 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">(lockup)</div>
<div class="releaseinfo">
<div class="rtitle">Gross domestic product by industry, <span class="refper">September 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Energy statistics, <span class="refper">September 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">National Travel Survey and Visitor Travel Survey, <span class="refper">second quarter 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Census of Environment: Marine and terrestrial conserved area</div>
</div></div>
</ol><h3 class="hd1">December&#160;1</h3>
<hr /><ol class="upcominglist">

<li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Canadian Health Survey on Children and Youth, <span class="refper">2025</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Quarterly capital spending: Oil and gas industries, <span class="refper">third quarter 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Gross domestic expenditures on research and development, <span class="refper">2024 (final)</span></div>
</div></div>
</ol><h3 class="hd1">December&#160;2</h3>
<hr /><ol class="upcominglist">

<li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Canadian Health Measures Survey: Report on the oral health of Canadians, <span class="refper">2022 to 2024</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Monthly average retail prices for selected products, <span class="refper">October 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Fiscal Arrangements Certificates: Federal Equalization Program, <span class="refper">2027/2028</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Canadian Coroner and Medical Examiner Database, <span class="refper">January 2006 to September 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Foreign-controlled enterprises in Canada, by financial characteristics and selected country of control, <span class="refper">2010 to 2024</span></div>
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
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Production of principal field crops, <span class="refper">November 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Farm operating revenues and expenses, <span class="refper">2025</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Sawmills, <span class="refper">September 2026</span></div>
</div></div>
</ol><h3 class="hd1">December&#160;7</h3>
<hr /><ol class="upcominglist">

<li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Retail Commodity Survey, <span class="refper">September 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Accommodation services, <span class="refper">2025</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Farm Product Price Index, <span class="refper">September 2026</span></div>
</div></div>
</ol><h3 class="hd1">December&#160;8</h3>
<hr /><ol class="upcominglist">

<li><div class="releaseblock">
<div class="lockup">(lockup)</div>
<div class="releaseinfo">
<div class="rtitle">Canadian international merchandise trade, <span class="refper">October 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Securities statistics, <span class="refper">third quarter 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Electric Power Selling Price Index, <span class="refper">October 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Canadian international trade in services, <span class="refper">October 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Real estate agents and brokers, <span class="refper">2025</span></div>
</div></div>
</ol><h3 class="hd1">December&#160;9</h3>
<hr /><ol class="upcominglist">

<li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Activities of multinational enterprises in Canada and abroad, <span class="refper">2024 (actual) and 2025 (preliminary)</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Employment by industry in rural Canada: Interactive dashboard</div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Financial information of colleges, <span class="refper">2024/2025</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Non-financial co-operatives in Canada, <span class="refper">2024 (final)</span></div>
</div></div>
</ol><h3 class="hd1">December&#160;10</h3>
<hr /><ol class="upcominglist">

<li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Canada's international investment position, <span class="refper">third quarter 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Canadian Community Health Survey, <span class="refper">2025</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Leading indicator of international arrivals to Canada, <span class="refper">November 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Maple products, <span class="refper">2026 (final)</span></div>
</div></div>
</ol><h3 class="hd1">December&#160;11</h3>
<hr /><ol class="upcominglist">

<li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">National balance sheet and financial flow accounts, <span class="refper">third quarter 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Building permits, <span class="refper">October 2026</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Canadian Sexual and Reproductive Health Survey, <span class="refper">2024</span></div>
</div></div>
</li><li><div class="releaseblock">
<div class="lockup">&#160;</div>
<div class="releaseinfo">
<div class="rtitle">Farm product prices, <span class="refper">October 2026</span></div>
</div></div></li></ol></div>
<div class="endnote">
<p>Produced by Statistics Canada, November 27, 2026. </p>
<p></p></div></div>
</div>	
</section>
<div class="pagedetails">
	<dl id="wb-dtmd">
		<dt>Date modified:&#32;</dt>
		<dd><time property="dateModified">
  2026-11-27
</time></dd>
	</dl>
</div>
</main>
<footer id="wb-info">
	<h2 class="wb-inv">About this site</h2>
	<div class="gc-contextual">
		<div class="container">
			<nav>
				<h3>Statistics Canada</h3>
				<ul class="list-unstyled colcount-sm-2 colcount-md-3">
					<li><a href="https://www.statcan.gc.ca/en/reference/refcentre/index">Contact StatCan</a></li>
					<li><a href="https://www.statcan.gc.ca/en/trust">Trust Centre</a></li>
				</ul>
			</nav>
		</div>
	</div>
	<div class="gc-main-footer">
		<div class="container">
			<nav>
				<h3>Government of Canada</h3>
				<ul class="list-unstyled colcount-sm-2 colcount-md-3">
					<li><a href="https://www.canada.ca/en/contact.html">All contacts</a></li>
					<li><a href="https://www.canada.ca/en/government/dept.html">Departments and agencies</a></li>
					<li><a href="https://www.canada.ca/en/government/system.html">About government</a></li>
				</ul>
				<h4><span class="wb-inv">Themes and topics</span></h4>
				<ul class="list-unstyled colcount-sm-2 colcount-md-3">
					<li><a href="https://www.canada.ca/en/services/jobs.html">Jobs</a></li>
					<li><a href="https://www.canada.ca/en/services/immigration-citizenship.html">Immigration and citizenship</a></li>
					<li><a href="https://travel.gc.ca/">Travel and tourism</a></li>
					<li><a href="https://www.canada.ca/en/services/business.html">Business</a></li>
					<li><a href="https://www.canada.ca/en/services/benefits.html">Benefits</a></li>
					<li><a href="https://www.canada.ca/en/services/health.html">Health</a></li>
					<li><a href="https://www.canada.ca/en/services/taxes.html">Taxes</a></li>
					<li><a href="https://www.canada.ca/en/services/environment.html">Environment and natural resources</a></li>
					<li><a href="https://www.canada.ca/en/services/defence.html">National security and defence</a></li>
					<li><a href="https://www.canada.ca/en/services/culture.html">Culture, history and sport</a></li>
					<li><a href="https://www.canada.ca/en/services/policing.html">Policing, justice and emergencies</a></li>
					<li><a href="https://www.canada.ca/en/services/transport.html">Transport and infrastructure</a></li>
					<li><a href="https://international.gc.ca/world-monde/index.aspx?lang=eng">Canada and the world</a></li>
					<li><a href="https://www.canada.ca/en/services/finance.html">Money and finance</a></li>
					<li><a href="https://www.canada.ca/en/services/science.html">Science and innovation</a></li>
					<li><a href="https://www.canada.ca/en/services/indigenous-peoples.html">Indigenous peoples</a></li>
					<li><a href="https://www.canada.ca/en/services/veterans.html">Veterans and military</a></li>
					<li><a href="https://www.canada.ca/en/services/youth.html">Youth</a></li>
					<li><a href="https://www.canada.ca/en/services/life-events.html">Manage life events</a></li>
				</ul>
			</nav>
		</div>
	</div>
	<div class="gc-sub-footer">
		<div class="container d-flex align-items-center">
			<nav>
				<h3 class="wb-inv">Government of Canada Corporate</h3>
				<ul>
					<li><a href="https://www.canada.ca/en/social.html">Social media</a></li>
					<li><a href="https://www.canada.ca/en/mobile.html">Mobile applications</a></li>
					<li><a href="https://www.canada.ca/en/government/about-canada-ca.html">About Canada.ca</a></li>
					<li><a href="https://www.statcan.gc.ca/en/terms-conditions">Terms and conditions</a></li>
					<li><a href="https://www.statcan.gc.ca/en/about/transparency/privacy">Privacy</a></li>
				</ul>
			</nav>
			<div class="wtrmrk align-self-end">
				<img src="/wet-boew4b/assets/wmms-blk.svg" alt="Symbol of the Government of Canada">
			</div>
		</div>
	</div>
</footer>

<!--[if gte IE 9 | !IE ]><!-->

<!--<![endif]-->
<!--[if lt IE 9]>

<![endif]-->
<!-- InvitationManager -->

<!-- End InvitationManager -->

<!-- CustomScriptsJSStart -->
	
<!-- CustomScriptsJSEnd -->
</body>
</html>
`;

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
