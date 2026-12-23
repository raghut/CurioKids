import { API_BASE, IS_APP } from './platform';
import { loadContent, pictureUrls, replaceStrings, type Store } from './contentStore';

let opening: Promise<IDBDatabase> | undefined;

function db(): Promise<IDBDatabase> {
	opening ??= new Promise((resolve, reject) => {
		const req = indexedDB.open('curiokids', 1);
		req.onupgradeneeded = () => {
			req.result.createObjectStore('content');
			req.result.createObjectStore('pictures');
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => {
			opening = undefined;
			reject(req.error);
		};
	});
	return opening;
}

function idbStore<T>(name: 'content' | 'pictures'): Store<T> {
	const run = async <R>(mode: IDBTransactionMode, make: (s: IDBObjectStore) => IDBRequest<R>): Promise<R> => {
		const req = make((await db()).transaction(name, mode).objectStore(name));
		return new Promise((resolve, reject) => {
			req.onsuccess = () => resolve(req.result);
			req.onerror = () => reject(req.error);
		});
	};
	return {
		get: (key) => run('readonly', (s) => s.get(key)),
		set: async (key, value) => void (await run('readwrite', (s) => s.put(value, key))),
		delete: async (key) => void (await run('readwrite', (s) => s.delete(key))),
		entries: async () => {
			const [keys, values] = await Promise.all([
				run('readonly', (s) => s.getAllKeys()),
				run('readonly', (s) => s.getAll())
			]);
			return keys.map((k, i) => [String(k), values[i] as T]);
		}
	};
}

const content = idbStore<unknown>('content');
const pictures = idbStore<Blob>('pictures');

let seeding: Promise<Record<string, unknown>> | undefined;
const seed = (): Promise<Record<string, unknown>> =>
	(seeding ??= fetch('/seed.json').then((r) => (r.ok ? r.json() : {})));

const shown = new Map<string, string>();

async function localPictures(body: unknown): Promise<unknown> {
	for (const url of pictureUrls(body)) {
		if (shown.has(url)) continue;
		const blob = await pictures.get(url).catch(() => undefined);
		if (blob) shown.set(url, URL.createObjectURL(blob));
	}
	return replaceStrings(body, shown);
}

/** fetch() for the kid content APIs. On the website this is plain fetch. */
export function contentFetch(path: string): Promise<Response> {
	if (!IS_APP) return fetch(path);
	return loadContent(path, { store: content, seed, localPictures, network: (p) => fetch(API_BASE + p) });
}

/** What this device already holds for a content call, without touching the network. */
export async function savedContent(path: string): Promise<unknown> {
	if (IS_APP) {
		const kept = (await content.get(path).catch(() => undefined)) ?? (await seed())[path];
		return kept === undefined ? undefined : localPictures(kept);
	}
	// On the website the service worker did the saving.
	if (typeof caches === 'undefined') return undefined;
	return (await caches.match(path))?.json();
}

/** Keep a picture on the phone. A picture's address never changes, so once is enough. */
export async function savePicture(url: string): Promise<void> {
	if (await pictures.get(url)) return;
	const res = await fetch(url);
	if (res.ok) await pictures.set(url, await res.blob());
}
