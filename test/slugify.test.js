import assert from "node:assert/strict";
import { test } from "node:test";
import { slugify } from "../src/slugify.js";

test("lowercases and hyphenates punctuation", () => {
	assert.equal(slugify("Hello, World!"), "hello-world");
});

test("trims and collapses whitespace", () => {
	assert.equal(slugify("  A  B  "), "a-b");
});

test("collapses repeated hyphens", () => {
	assert.equal(slugify("a---b"), "a-b");
});

test("returns empty string when nothing remains", () => {
	assert.equal(slugify("!!!"), "");
	assert.equal(slugify(""), "");
});

test("keeps digits", () => {
	assert.equal(slugify("Top 10 Tips"), "top-10-tips");
});
