import { describe, it, expect } from 'vitest';
import { watchWith, type WatchDeps } from './watchContent';

const later = <T>(value: T, ms: number) => new Promise<T>((r) => setTimeout(() => r(value), ms));
const wait = (ms = 30) => later(null, ms);

function run(deps: Partial<WatchDeps>) {
	const log: string[] = [];
	const memory = deps.memory ?? new Map();
	const stop = watchWith<{ v: string }>(
		'/p',
		{
			data: (b, from) => log.push(`${from}:${b.v}`),
			missing: () => log.push('missing'),
			failed: () => log.push('failed')
		},
		{ saved: async () => undefined, fresh: async () => ({ status: 200, body: { v: 'new' } }), ...deps, memory }
	);
	return { log, stop, memory };
}
const offline = async () => {
	throw new Error('offline');
};

describe('watchWith', () => {
	it('shows the saved copy without waiting, then the newer one', async () => {
		const { log } = run({ saved: async () => ({ v: 'old' }), fresh: () => later({ status: 200, body: { v: 'new' } }, 20) });
		await wait(5);
		expect(log).toEqual(['saved:old']);
		await wait();
		expect(log).toEqual(['saved:old', 'server:new']);
	});

	it('does not repaint when nothing changed', async () => {
		const { log } = run({ saved: async () => ({ v: 'new' }) , fresh: () => later({ status: 200, body: { v: 'new' } }, 5) });
		await wait();
		expect(log).toEqual(['saved:new']);
	});

	it('is instant on the way back, from memory', () => {
		const { log } = run({ memory: new Map([['/p', { v: 'mem' }]]), fresh: offline });
		expect(log).toEqual(['saved:mem']);
	});

	it('never replaces the server copy with a slower saved one', async () => {
		const { log } = run({ saved: () => later({ v: 'old' }, 15) });
		await wait();
		expect(log).toEqual(['server:new']);
	});

	it('reports failure only when there is nothing to show', async () => {
		const none = run({ fresh: offline });
		const some = run({ fresh: offline, saved: () => later({ v: 'old' }, 10) });
		const gone = run({ fresh: async () => ({ status: 404, body: undefined }) });
		const reading = run({ fresh: async () => ({ status: 404, body: undefined }), saved: async () => ({ v: 'old' }) });
		await wait();
		expect(none.log).toEqual(['failed']);
		expect(some.log).toEqual(['saved:old']);
		expect(gone.log).toEqual(['missing']);
		expect(reading.log).toEqual(['saved:old']);
	});

	it('stays quiet once the screen is left', async () => {
		const { log, stop } = run({});
		stop();
		await wait();
		expect(log).toEqual([]);
	});
});
