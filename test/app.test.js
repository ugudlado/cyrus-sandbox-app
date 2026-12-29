import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "../src/app.js";

let server;
let base;

before(async () => {
	server = createServer();
	await new Promise((resolve) => server.listen(0, resolve));
	base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
	server.closeAllConnections();
	server.close();
});

test("GET / returns the app name", async () => {
	const res = await fetch(`${base}/`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { name: "cyrus-sandbox-app" });
});

test("GET /health returns ok", async () => {
	const res = await fetch(`${base}/health`);
	assert.equal(res.status, 200);
	assert.equal((await res.json()).status, "ok");
});

test("GET /health includes ok: true", async () => {
	const res = await fetch(`${base}/health`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { status: "ok", ok: true });
});

test("GET /ping returns pong", async () => {
	const res = await fetch(`${base}/ping`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { pong: true });
});

test("GET /hello returns world", async () => {
	const res = await fetch(`${base}/hello`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { hello: "world" });
});

test("GET /version returns the version", async () => {
	const res = await fetch(`${base}/version`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { version: "0.1.2" });
});

test("unknown path returns 404", async () => {
	const res = await fetch(`${base}/nope`);
	assert.equal(res.status, 404);
});

test("a query string does not change which route answers", async () => {
	for (const path of ["/", "/health", "/ping", "/hello", "/version"]) {
		const res = await fetch(`${base}${path}?x=1`);
		assert.equal(res.status, 200, path);
	}
	const res = await fetch(`${base}/nope?x=/health`);
	assert.equal(res.status, 404);
});

test("GET /echo sends back the text", async () => {
	const res = await fetch(`${base}/echo?text=hi`);
	assert.equal(res.status, 200);
	assert.equal(res.headers.get("content-type"), "application/json");
	assert.deepEqual(await res.json(), { echo: "hi" });
});

test("GET /echo with a missing text returns 400", async () => {
	for (const path of ["/echo", "/echo?other=1"]) {
		const res = await fetch(`${base}${path}`);
		assert.equal(res.status, 400);
		assert.equal(res.headers.get("content-type"), "application/json");
		assert.deepEqual(await res.json(), { error: "text is required" });
	}
});

test("GET /echo with an empty text echoes it", async () => {
	const res = await fetch(`${base}/echo?text=`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { echo: "" });
});

test("GET /echo with the longest allowed text echoes all of it", async () => {
	const text = "a".repeat(1000);
	const res = await fetch(`${base}/echo?text=${text}`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { echo: text });
});

test("GET /echo with a too long text returns 400", async () => {
	const res = await fetch(`${base}/echo?text=${"a".repeat(1001)}`);
	assert.equal(res.status, 400);
	assert.deepEqual(await res.json(), {
		error: "text must be at most 1000 characters",
	});
});

test("GET /echo decodes the text", async () => {
	const res = await fetch(`${base}/echo?text=a+b%26c%20%C3%A9`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { echo: "a b&c é" });
});

test("GET /echo keeps a broken encoding as it is", async () => {
	const res = await fetch(`${base}/echo?text=%`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { echo: "%" });
});

test("GET /echoes is not the echo route", async () => {
	const res = await fetch(`${base}/echoes?text=hi`);
	assert.equal(res.status, 404);
	assert.deepEqual(await res.json(), { error: "not found" });
});
