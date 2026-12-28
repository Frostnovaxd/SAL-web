(function () {
  try {
    var stored = localStorage.getItem('sal-theme');
    if (stored === 'light' || stored === 'dark') {
      document.documentElement.setAttribute('data-theme', stored);
    }
  } catch (e) {
    // Ignore storage access errors in restricted contexts.
  }
})();
