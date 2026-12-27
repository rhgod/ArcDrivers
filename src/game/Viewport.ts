/**
 * The window size, read once per resize. Reading `innerWidth` in the middle of a frame makes the browser lay the page
 * out there and then, and on a phone that alone can cost a frame once the HUD has changed.
 */
export const viewport = { width: window.innerWidth, height: window.innerHeight };

window.addEventListener('resize', () => {
  viewport.width = window.innerWidth;
  viewport.height = window.innerHeight;
});
