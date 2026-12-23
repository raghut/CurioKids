// Builds the web bundle that ships inside the store app: the kid screens only, without
// admin, Create or any server code. Then run `npx cap sync` to copy it into android/.
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { MIN_CHROME, convertCss } from './app-css.mjs';

const API_BASE = process.env.VITE_API_BASE ?? 'https://curio-kids-alpha.vercel.app';
const LEFT_OUT = new Set(['src/routes/admin', 'src/routes/api', 'src/routes/create']);

rmSync('.app-build', { recursive: true, force: true });
rmSync('build-app', { recursive: true, force: true });
cpSync('src/routes', '.app-build/routes', {
	recursive: true,
	filter: (path) => !LEFT_OUT.has(path.replaceAll('\\', '/'))
});
writeFileSync('.app-build/routes/+layout.ts', 'export const ssr = false;\n');

execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], {
	stdio: 'inherit',
	env: { ...process.env, VITE_APP: '1', VITE_API_BASE: API_BASE, APP_TARGET: `chrome${MIN_CHROME}` }
});
convertCss('build-app/_app/immutable/assets');

const page = readFileSync('build-app/index.html', 'utf8');
writeFileSync('build-app/index.html', page.replace('<head>', '<head>\n\t\t<script src="/polyfill.js"></script>'));
cpSync('scripts/app-polyfill.js', 'build-app/polyfill.js');
cpSync('scripts/app-too-old.html', 'build-app/too-old.html');

if (existsSync('content/app-seed.json')) cpSync('content/app-seed.json', 'build-app/seed.json');
else console.warn('No content/app-seed.json: the first launch will need wifi. Run `npm run app:seed`.');
