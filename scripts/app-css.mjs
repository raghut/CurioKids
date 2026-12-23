// Tailwind 4 writes CSS for browsers from 2023 on. Android phones that have not updated
// "Android System WebView" are older, and they drop everything inside @layer, which leaves
// the app unstyled. This rewrites the built CSS for the app's oldest supported engine.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { transform } from 'lightningcss';
import postcss from 'postcss';

export const MIN_CHROME = 80;

const SIDES = {
	'padding-inline': ['padding-left', 'padding-right'],
	'padding-block': ['padding-top', 'padding-bottom'],
	'margin-inline': ['margin-left', 'margin-right'],
	'margin-block': ['margin-top', 'margin-bottom'],
	inset: ['top', 'right', 'bottom', 'left']
};

function modernToOld(filename, code) {
	const root = postcss.parse(code, { from: filename });
	// Tailwind already writes its layers in priority order, so source order alone gives
	// the same result once the wrappers are gone.
	root.walkAtRules('layer', (layer) => {
		if (!layer.nodes) return void layer.remove();
		// Defaults for --tw-* variables, meant for browsers without @property.
		if (layer.params === 'properties')
			layer.each((r) => {
				if (r.type === 'atrule' && r.name === 'supports') r.replaceWith(r.nodes);
			});
		layer.replaceWith(layer.nodes);
	});
	// Shorthands from Chrome 87. The app is only ever left-to-right.
	root.walkDecls(/^(padding|margin|inset)(-inline|-block)?$/, (decl) => {
		const sides = SIDES[decl.prop];
		if (!sides) return;
		const v = postcss.list.space(decl.value);
		const values = sides.length === 2 ? [v[0], v[1] ?? v[0]] : [v[0], v[1] ?? v[0], v[2] ?? v[0], v[3] ?? v[1] ?? v[0]];
		decl.replaceWith(sides.map((prop, i) => decl.clone({ prop, value: values[i] })));
	});
	const flat = root.toString();

	// Flex gaps arrived in Chrome 84 together with the `revert` keyword, which unlike gaps
	// can be tested for.
	const gaps = [...flat.matchAll(/\.(gap-\d+)\s*\{\s*gap:\s*([^;}]+)/g)]
		.map(
			([, name, size]) =>
				`.flex.${name}:not(.flex-col)>*+*{margin-left:${size}}.flex.flex-col.${name}>*+*{margin-top:${size}}`
		)
		.join('');

	return transform({
		filename,
		code: Buffer.from(flat + (gaps && `@supports not (color:revert){${gaps}}`)),
		minify: true,
		targets: { chrome: MIN_CHROME << 16 }
	}).code;
}

export function convertCss(dir) {
	for (const name of readdirSync(dir).filter((f) => f.endsWith('.css'))) {
		const file = join(dir, name);
		writeFileSync(file, modernToOld(name, readFileSync(file)));
	}
}
