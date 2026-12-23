// The app build lowers syntax, not built-in functions. This is the only one its code uses
// that the oldest supported engine lacks (added in Chrome 85).
if (!String.prototype.replaceAll) {
	String.prototype.replaceAll = function (find, to) {
		if (find instanceof RegExp) return this.replace(find, to);
		const literal = String(find).replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
		return this.replace(new RegExp(literal, 'g'), to);
	};
}
