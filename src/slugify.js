/**
 * Convert a title to a URL-friendly slug.
 * @param {string} title
 * @returns {string}
 */
export function slugify(title) {
	return String(title)
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
}
