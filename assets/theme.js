(() => {
    const root = document.documentElement;
    const key = 'sg-theme';
    function applyTheme(theme) {
        root.dataset.theme = theme;
        document.querySelectorAll('.theme-toggle').forEach(button => {
            button.textContent = theme === 'dark' ? 'Light' : 'Dark';
            button.setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`);
        });
    }
    let saved;
    try { saved = localStorage.getItem(key); } catch {}
    applyTheme(saved === 'dark' || saved === 'light' ? saved
        : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    window.toggleIOTheme = () => {
        applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
        try { localStorage.setItem(key, root.dataset.theme); } catch {}
    };
    document.querySelectorAll('.theme-toggle').forEach(button => {
        button.addEventListener('click', window.toggleIOTheme);
    });
})();
