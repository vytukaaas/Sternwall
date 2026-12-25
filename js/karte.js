/* Sternwall – kleine Helfer rund um Karten. Rein, ohne DOM. */
(function (root) {
  'use strict';
  const TD = root.TD = root.TD || {};
  TD.mische = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  if (typeof module !== 'undefined' && module.exports) module.exports = TD;
})(typeof globalThis !== 'undefined' ? globalThis : this);
