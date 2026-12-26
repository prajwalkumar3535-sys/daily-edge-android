/* Runs before first paint so the saved theme is applied with no flash. */
(function () {
  var t = 'light';
  try { t = localStorage.getItem('daily_edge_theme') || localStorage.getItem('ledger_theme') || 'light'; } catch (e) {}
  document.documentElement.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
})();
