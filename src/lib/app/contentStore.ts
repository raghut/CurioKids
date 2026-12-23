/**
 * Offline rules for the store app. The website uses the service worker, which iPhone apps
 * do not support, so the app keeps content in IndexedDB with the same behaviour: network
 * first, the saved copy when offline or slow, the bundled starter set before anything has
 * been saved. Storage and network are passed in, so this is tested without a phone.
 */
export type Store<T> = {
	get(key: string): Promise<T | undefined>;
	set(key: string, value: T): Promise<void>;
	delete(key: string): Promise<void>;
	entries(): Promise<Array<[string, T]>>;
};

export type ContentDeps = {
	store: Store<unknown>;
	/** Starter content bundled in the app: request path -> response body. */
	seed: () => Promise<Record<string, unknown>>;
	network: (path: string) => Promise<Response>;
	/** Swap picture addresses for copies saved on the phone. */
	localPictures: (body: unknown) => Promise<unknown>;
	timeoutMs?: number;
};

const reply = (body: unknown) =>
	new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

export async function loadContent(path: string, deps: ContentDeps): Promise<Response> {
	// Storage can fail (full, or blocked); reading online must still work.
	const kept =
		(await deps.store.get(path).catch(() => undefined)) ?? (await deps.seed().catch(() => ({})) as Record<string, unknown>)[path];

	const network = deps.network(path).then(async (res) => {
		if (res.ok) {
			const body = await res.clone().json();
			await deps.store
				.set(path, body)
				.then(() => prune(path, body, deps.store))
				.catch(() => {});
		} else if (res.status === 404) {
			await deps.store.delete(path).catch(() => {});
		}
		return res;
	});
	if (kept === undefined) return network;

	let timer: ReturnType<typeof setTimeout> | undefined;
	const slow = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), deps.timeoutMs ?? 4000)));
	const res = await Promise.race([network.catch(() => null), slow]);
	clearTimeout(timer);
	if (res && (res.ok || res.status === 404)) return res;
	return reply(await deps.localPictures(kept));
}

/** Unpublished or deleted items leave the phone the next time its list loads online. */
async function prune(path: string, body: unknown, store: Store<unknown>) {
	const url = new URL(path, 'https://app');
	const language = url.searchParams.get('language');
	const kind = { '/api/facts': 'fact', '/api/stories': 'story' }[url.pathname];
	const list = (body as Record<string, unknown>)?.[url.pathname === '/api/facts' ? 'facts' : 'stories'];
	if (!kind || !language || !Array.isArray(list)) return;
	const live = new Set(list.map((item: { id: string }) => item.id));
	for (const [key, value] of await store.entries()) {
		if (!key.startsWith(`${url.pathname}/`)) continue;
		const item = (value as Record<string, { id: string; language: string } | undefined>)[kind];
		if (item?.language === language && !live.has(item.id)) await store.delete(key);
	}
}

/** Every https picture address inside a response body. */
export function pictureUrls(value: unknown, out = new Set<string>()): Set<string> {
	if (typeof value === 'string') {
		if (/^https:\/\//.test(value) && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(value)) out.add(value);
	} else if (Array.isArray(value)) value.forEach((v) => pictureUrls(v, out));
	else if (value && typeof value === 'object') Object.values(value).forEach((v) => pictureUrls(v, out));
	return out;
}

export function replaceStrings(value: unknown, map: ReadonlyMap<string, string>): unknown {
	if (typeof value === 'string') return map.get(value) ?? value;
	if (Array.isArray(value)) return value.map((v) => replaceStrings(v, map));
	if (value && typeof value === 'object')
		return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, replaceStrings(v, map)]));
	return value;
}
