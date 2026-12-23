import { IS_APP } from '$lib/app/platform';
import { contentFetch, savePicture } from '$lib/app/contentFetch';
import { pictureUrls } from '$lib/app/contentStore';
import type { Language } from '$lib/types';

/**
 * Save every published item for offline reading. A list page calls this after it loads:
 * each item (and its pictures) is fetched quietly in the background, and the service
 * worker keeps the responses. Fetching is all it takes — the service worker does the
 * saving, so nothing here touches storage. In the store app, contentFetch saves instead.
 */

const warmed = new Set<string>();
const PARALLEL = 3;

/** True once a service worker controls the page, so fetches are actually saved. */
async function swReady(): Promise<boolean> {
	if (IS_APP) return navigator.onLine;
	if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !navigator.onLine) return false;
	await navigator.serviceWorker.ready;
	if (navigator.serviceWorker.controller) return true;
	// First visit: the worker claims the page right after it installs.
	return new Promise((resolve) => {
		const t = setTimeout(() => resolve(false), 5000);
		navigator.serviceWorker.addEventListener(
			'controllerchange',
			() => {
				clearTimeout(t);
				resolve(true);
			},
			{ once: true }
		);
	});
}

async function warm(listUrl: string, itemUrls: string[]) {
	// Per item, not per list: a list is shown from the saved copy first and again when the
	// server adds something, and only the additions still need fetching.
	const queue = [listUrl, ...itemUrls].filter((url) => !warmed.has(url));
	queue.forEach((url) => warmed.add(url));
	if (!(await swReady())) return queue.forEach((url) => warmed.delete(url));

	const work = async () => {
		for (let url = queue.shift(); url; url = queue.shift()) {
			try {
				// The list itself is here because on a very first visit it loaded before the
				// service worker took over.
				const res = await contentFetch(url);
				if (!res.ok || url === listUrl) continue;
				for (const src of pictureUrls(await res.json())) {
					if (IS_APP) await savePicture(src);
					else new Image().src = src;
				}
			} catch {
				// Offline mid-way or one bad item: the rest still get saved.
				warmed.delete(url);
			}
		}
	};
	await Promise.all(Array.from({ length: PARALLEL }, work));
}

export function warmFacts(ids: string[], language: Language) {
	void warm(
		`/api/facts?language=${language}`,
		ids.map((id) => `/api/facts/${encodeURIComponent(id)}?language=${language}`)
	);
}

export function warmStories(ids: string[], language: Language) {
	void warm(
		`/api/stories?language=${language}`,
		ids.map((id) => `/api/stories/${encodeURIComponent(id)}`)
	);
}
