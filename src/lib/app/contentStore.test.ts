import { describe, it, expect } from 'vitest';
import { loadContent, pictureUrls, replaceStrings, type ContentDeps, type Store } from './contentStore';

function memory(initial: Record<string, unknown> = {}): Store<unknown> & { map: Map<string, unknown> } {
	const map = new Map(Object.entries(initial));
	return {
		map,
		get: async (k) => map.get(k),
		set: async (k, v) => void map.set(k, v),
		delete: async (k) => void map.delete(k),
		entries: async () => [...map.entries()]
	};
}
const ok = (body: unknown) => async () => new Response(JSON.stringify(body));
const offline = async () => {
	throw new TypeError('offline');
};
const deps = (extra: Partial<ContentDeps>): ContentDeps => ({
	store: memory(),
	seed: async () => ({}),
	network: offline,
	localPictures: async (b) => b,
	timeoutMs: 20,
	...extra
});
const LIST = '/api/facts?language=en';

describe('loadContent', () => {
	it('prefers the network and saves what it gets', async () => {
		const store = memory({ [LIST]: { facts: [] } });
		const res = await loadContent(LIST, deps({ store, network: ok({ facts: [{ id: 'new' }] }) }));
		expect(await res.json()).toEqual({ facts: [{ id: 'new' }] });
		expect(store.map.get(LIST)).toEqual({ facts: [{ id: 'new' }] });
	});

	it('uses the saved copy offline, on a server error, and on a slow line', async () => {
		const store = memory({ [LIST]: { facts: [{ id: 'saved' }] } });
		for (const network of [
			offline,
			async () => new Response('x', { status: 500 }),
			() => new Promise<Response>(() => {})
		]) {
			const res = await loadContent(LIST, deps({ store, network }));
			expect(await res.json()).toEqual({ facts: [{ id: 'saved' }] });
		}
	});

	it('falls back to the starter set on a first launch without wifi, but saved content wins', async () => {
		const seed = async () => ({ [LIST]: { facts: [{ id: 'starter' }] } });
		expect(await (await loadContent(LIST, deps({ seed }))).json()).toEqual({ facts: [{ id: 'starter' }] });
		const store = memory({ [LIST]: { facts: [] } });
		expect(await (await loadContent(LIST, deps({ seed, store }))).json()).toEqual({ facts: [] });
	});

	it('fails when offline with nothing kept, and works online when storage is broken', async () => {
		await expect(loadContent(LIST, deps({}))).rejects.toThrow('offline');
		const broken = memory();
		broken.get = broken.set = async () => {
			throw new Error('no storage');
		};
		const res = await loadContent(LIST, deps({ store: broken, network: ok({ facts: [] }) }));
		expect(await res.json()).toEqual({ facts: [] });
	});

	it('passes on a 404 and forgets the item', async () => {
		const store = memory({ '/api/stories/a': { story: { id: 'a' } } });
		const res = await loadContent('/api/stories/a', deps({ store, network: async () => new Response('{}', { status: 404 }) }));
		expect(res.status).toBe(404);
		expect(store.map.size).toBe(0);
	});

	it('removes unpublished items of that language only', async () => {
		const story = (id: string, language: string) => ({ story: { id, language } });
		const store = memory({
			'/api/stories/a': story('a', 'en'),
			'/api/stories/b': story('b', 'en'),
			'/api/stories/t': story('t', 'te'),
			'/api/facts/f?language=en': { fact: { id: 'f', language: 'en' } }
		});
		await loadContent('/api/stories?language=en', deps({ store, network: ok({ stories: [{ id: 'a' }] }) }));
		expect([...store.map.keys()].sort()).toEqual([
			'/api/facts/f?language=en',
			'/api/stories/a',
			'/api/stories/t',
			'/api/stories?language=en'
		]);
	});
});

describe('pictures', () => {
	it('finds and swaps picture addresses anywhere in a body', () => {
		const url = 'https://x.blob/a.jpg';
		const body = { story: { cover: url, pages: [{ image_url: url, text: 'https://not-a-picture' }] } };
		expect([...pictureUrls(body)]).toEqual([url]);
		expect(replaceStrings(body, new Map([[url, 'blob:1']]))).toEqual({
			story: { cover: 'blob:1', pages: [{ image_url: 'blob:1', text: 'https://not-a-picture' }] }
		});
	});
});
