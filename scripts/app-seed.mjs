// Saves the starter set bundled in the store app, so a first launch works without wifi.
// It reads the live public API, so only PUBLISHED content gets in. Stories are limited to
// animated-scene ones: they were written for the app, need no picture downloads, and
// cannot contain a name that a child typed on the Create screen.
import { writeFileSync } from 'node:fs';

const BASE = process.env.VITE_API_BASE ?? 'https://curio-kids-alpha.vercel.app';
const seed = {};

async function get(path) {
	const res = await fetch(BASE + path);
	if (!res.ok) throw new Error(`${path} answered ${res.status}`);
	return res.json();
}

for (const language of ['en', 'te']) {
	const facts = await get(`/api/facts?language=${language}`);
	seed[`/api/facts?language=${language}`] = facts;
	for (const { id } of facts.facts) {
		const path = `/api/facts/${encodeURIComponent(id)}?language=${language}`;
		seed[path] = await get(path);
	}
	const stories = (await get(`/api/stories?language=${language}`)).stories.filter((s) => s.scene);
	// With no list, a first launch offline says it needs wifi, not that there are no stories.
	if (stories.length) seed[`/api/stories?language=${language}`] = { stories };
	for (const { id } of stories) {
		const path = `/api/stories/${encodeURIComponent(id)}`;
		const { story } = await get(path);
		seed[path] = { story: { ...story, child_name: null } };
	}
	console.log(`${language}: ${facts.facts.length} facts, ${stories.length} stories`);
}
seed['/api/themes'] = await get('/api/themes');
writeFileSync('content/app-seed.json', JSON.stringify(seed) + '\n');
