import { contentFetch, savedContent } from '$lib/app/contentFetch';

/**
 * Show what is already on the device at once, then update if the server has something
 * newer. Waiting for the server first made every list, and every return to it, as slow as
 * the connection.
 */
export type WatchDeps = {
	saved: (path: string) => Promise<unknown>;
	fresh: (path: string) => Promise<{ status: number; body: unknown }>;
	/** Bodies seen since the app opened, so going back to a list is instant. */
	memory: Map<string, unknown>;
};

export type Watcher<T> = {
	/** Called with the saved copy, and again only if the server's copy differs. */
	data: (body: T, from: 'saved' | 'server') => void;
	/** The server says it does not exist, and nothing was shown. */
	missing?: () => void;
	/** Nothing saved and the server could not be reached. */
	failed: () => void;
};

export function watchWith<T>(path: string, on: Watcher<T>, deps: WatchDeps): () => void {
	let stopped = false;
	let shown: string | undefined;

	const show = (body: unknown, from: 'saved' | 'server') => {
		const text = JSON.stringify(body);
		if (stopped || text === shown) return;
		shown = text;
		on.data(body as T, from);
	};

	const kept = deps.memory.get(path);
	if (kept !== undefined) show(kept, 'saved');

	let answered = false;
	const local =
		kept !== undefined
			? Promise.resolve()
			: deps
					.saved(path)
					.then((body) => {
						// The server may have won the race; never step back to an older copy.
						if (body !== undefined && !answered) show(body, 'saved');
					})
					.catch(() => {});

	void deps
		.fresh(path)
		.then(async ({ status, body }) => {
			if (status === 200) {
				answered = true;
				deps.memory.set(path, body);
				return show(body, 'server');
			}
			if (status === 404) deps.memory.delete(path);
			await local;
			// Never take away what a child is already reading.
			if (stopped || shown !== undefined) return;
			if (status === 404 && on.missing) on.missing();
			else on.failed();
		})
		.catch(async () => {
			await local;
			if (!stopped && shown === undefined) on.failed();
		});

	return () => (stopped = true);
}

const memory = new Map<string, unknown>();

export function watchContent<T>(path: string, on: Watcher<T>): () => void {
	return watchWith(path, on, {
		memory,
		saved: savedContent,
		fresh: async (p) => {
			const res = await contentFetch(p);
			return { status: res.status, body: res.ok ? await res.json() : undefined };
		}
	});
}
