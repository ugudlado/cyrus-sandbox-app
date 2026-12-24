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

test("GET /echo returns the msg query parameter", async () => {
	const res = await fetch(`${base}/echo?msg=hi`);
	assert.equal(res.status, 200);
	assert.equal(res.headers.get("content-type"), "application/json");
	assert.deepEqual(await res.json(), { msg: "hi" });
});

test("GET /echo decodes the msg value", async () => {
	const res = await fetch(`${base}/echo?msg=hello%20world`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { msg: "hello world" });
});

test("GET /echo without msg returns 400", async () => {
	const res = await fetch(`${base}/echo`);
	assert.equal(res.status, 400);
	assert.equal(res.headers.get("content-type"), "application/json");
	assert.deepEqual(await res.json(), { error: "msg is required" });
});

test("GET /echo with other params but no msg returns 400", async () => {
	const res = await fetch(`${base}/echo?other=1`);
	assert.equal(res.status, 400);
	assert.deepEqual(await res.json(), { error: "msg is required" });
});

test("GET /echo with repeated msg returns the first", async () => {
	const res = await fetch(`${base}/echo?msg=a&msg=b`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { msg: "a" });
});

test("GET /echo with a bad percent sequence does not crash", async () => {
	const res = await fetch(`${base}/echo?msg=%E0%A4%A`);
	assert.equal(res.status, 200);
});

test("query string does not change matching of existing routes", async () => {
	const res = await fetch(`${base}/health?x=1`);
	assert.equal(res.status, 404);
});
