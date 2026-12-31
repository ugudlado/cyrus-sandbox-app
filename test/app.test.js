import assert from "node:assert/strict";
import http from "node:http";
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

test("GET /health?probe=1 returns the health body", async () => {
	const res = await fetch(`${base}/health?probe=1`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { status: "ok", ok: true });
});

test("other routes ignore a query string", async () => {
	const expected = {
		"/": { name: "cyrus-sandbox-app" },
		"/ping": { pong: true },
		"/hello": { hello: "world" },
		"/version": { version: "0.1.2" },
	};
	for (const [path, body] of Object.entries(expected)) {
		const res = await fetch(`${base}${path}?x=1`);
		assert.equal(res.status, 200, path);
		assert.deepEqual(await res.json(), body, path);
	}
});

test("unknown path with a query returns 404", async () => {
	const res = await fetch(`${base}/nope?x=1`);
	assert.equal(res.status, 404);
	assert.deepEqual(await res.json(), { error: "not found" });
});

test("paths starting with // stay 404", async () => {
	const port = server.address().port;
	for (const path of ["//health", "//x/health"]) {
		const status = await new Promise((resolve, reject) => {
			http
				.request({ host: "127.0.0.1", port, path }, (res) => {
					res.resume();
					resolve(res.statusCode);
				})
				.on("error", reject)
				.end();
		});
		assert.equal(status, 404, path);
	}
});
