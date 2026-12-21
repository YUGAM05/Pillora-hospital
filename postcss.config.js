const path = require('path');

module.exports = {
    plugins: {
        // Point Tailwind at its config explicitly, so styles build no matter
        // which folder the dev server is started from (e.g. a git worktree).
        tailwindcss: { config: path.join(__dirname, 'tailwind.config.ts') },
        autoprefixer: {},
    },
}
