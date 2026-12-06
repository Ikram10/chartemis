/** Where the colour-blind P&L choice is kept in this browser (V1.1 P1-12, F12). */
export const PNL_STORAGE_KEY = "chartemis.pnl";

/** Runs before the page paints (root layout), so the colours never flash. */
export const PNL_SCRIPT = `try{if(localStorage.getItem("${PNL_STORAGE_KEY}")==="cb")document.documentElement.dataset.pnl="cb"}catch(e){}`;
