/** Moves focus to a page's content, which can only hold it this once: clicking in it later never does. */
export function focusContent(main: HTMLElement | null) {
  if (!main) return;
  main.tabIndex = -1;
  main.focus({ preventScroll: true });
  main.addEventListener("blur", () => main.removeAttribute("tabindex"), { once: true });
}
