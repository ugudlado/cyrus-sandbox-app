import assert from "node:assert/strict";
import net from "node:net";
import { after, before, test } from "node:test";
import { DateTime } from "luxon";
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

test("GET /time defaults to UTC", async () => {
	const res = await fetch(`${base}/time`);
	assert.equal(res.status, 200);
	const body = await res.json();
	assert.equal(body.zone, "UTC");
	assert.match(body.time, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}(Z|[+-]\d{2}:\d{2})$/);
	assert.ok(body.time.endsWith("Z"));
});

test("GET /time?zone=Europe/Paris answers in that zone", async () => {
	const res = await fetch(`${base}/time?zone=Europe/Paris`);
	assert.equal(res.status, 200);
	const body = await res.json();
	assert.equal(body.zone, "Europe/Paris");
	assert.match(body.time, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{2}:\d{2}$/);
	assert.ok([60, 120].includes(DateTime.fromISO(body.time, { setZone: true }).offset));
});

test("GET /time with an unknown zone returns 400", async () => {
	for (const zone of ["Nope/Zone", "", "local", "%2B02:00", "-05:30", "%E2%88%9202:00", "%E2%88%920200"]) {
		const res = await fetch(`${base}/time?zone=${zone}`);
		assert.equal(res.status, 400, zone);
		assert.deepEqual(await res.json(), { error: "unknown zone" });
	}
});

test("a malformed request target does not stop the server", async () => {
	const port = server.address().port;
	await new Promise((resolve) => {
		const socket = net.connect(port, "127.0.0.1", () => {
			socket.write("GET http://[/ HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n");
		});
		socket.on("data", () => {});
		socket.on("close", resolve);
		socket.on("error", resolve);
	});
	const res = await fetch(`${base}/health`);
	assert.equal(res.status, 200);
});

test("unknown path returns 404", async () => {
	const res = await fetch(`${base}/nope`);
	assert.equal(res.status, 404);
});
