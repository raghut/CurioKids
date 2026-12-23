import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [tailwindcss(), sveltekit()],
	// Set by scripts/build-app.mjs: phones can have a much older engine than desktop browsers.
	build: process.env.APP_TARGET ? { target: process.env.APP_TARGET } : {},
	test: {
		include: ['src/**/*.test.ts'],
		environment: 'node'
	}
});
