// Applies the saved theme before first paint (see src/store/useThemeStore.ts).
// A separate file, not inline, so the Content-Security-Policy can refuse every inline script.
try {
  if (JSON.parse(localStorage.getItem('edunova.theme') || '{}').state?.theme === 'dark') {
    document.documentElement.dataset.theme = 'dark';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0F172A');
  }
} catch {
  /* storage unavailable: light theme */
}
