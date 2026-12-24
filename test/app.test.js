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

test("GET /hello?name=Ada greets Ada", async () => {
	const res = await fetch(`${base}/hello?name=Ada`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { hello: "Ada" });
});

test("GET /hello with an empty or blank name returns world", async () => {
	for (const suffix of ["?name=", "?name=%20"]) {
		const res = await fetch(`${base}/hello${suffix}`);
		assert.equal(res.status, 200);
		assert.deepEqual(await res.json(), { hello: "world" });
	}
});

test("GET /hello?name= decodes percent-encoding", async () => {
	const res = await fetch(`${base}/hello?name=Ada%20Lovelace`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { hello: "Ada Lovelace" });
});

test("a query string on other routes still returns 404", async () => {
	const res = await fetch(`${base}/ping?name=Ada`);
	assert.equal(res.status, 404);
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
