/**
 * The Archivo trial (design refresh Phase 2, D5, Ikram 7 Dec 2026): a lab-only switch that sets
 * figures (KPI and hero numerals) and page titles in Archivo in place of Inter, so the two can be
 * compared on the real lab screens. The live app keeps Inter until Ikram picks.
 */
export const FIGURES_STORAGE_KEY = "chartemis.figures";

/**
 * Runs before paint (root layout). Only under /lab; `?figures=archivo|inter` sets the choice too,
 * so a capture or a shared link can open either.
 */
export const FIGURES_SCRIPT = `try{if(location.pathname.indexOf("/lab")===0){var q=new URLSearchParams(location.search).get("figures");if(q==="archivo"||q==="inter")localStorage.setItem("${FIGURES_STORAGE_KEY}",q);if(localStorage.getItem("${FIGURES_STORAGE_KEY}")==="archivo")document.documentElement.dataset.figures="archivo"}}catch(e){}`;
