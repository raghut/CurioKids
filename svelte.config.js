import vercel from '@sveltejs/adapter-vercel';
import appStatic from '@sveltejs/adapter-static';

// Set by scripts/build-app.mjs. The store app is a static bundle of the kid screens only.
const forApp = process.env.VITE_APP === '1';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	compilerOptions: {
		// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
		runes: ({ filename }) => filename.split(/[/\\]/).includes('node_modules') ? undefined : true
	},
	kit: forApp
		? {
				adapter: appStatic({ pages: 'build-app', fallback: 'index.html' }),
				outDir: '.app-build/kit',
				files: {
					routes: '.app-build/routes',
					hooks: { server: '.app-build/none' },
					serviceWorker: '.app-build/none'
				}
			}
		: { adapter: vercel({ runtime: 'nodejs22.x' }) }
};

export default config;
