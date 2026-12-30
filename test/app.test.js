import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createRequire } from "node:module";
import { createServer } from "../src/app.js";

const pkg = createRequire(import.meta.url)("../package.json");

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
	assert.equal(res.headers.get("content-type"), "application/json");
	assert.equal((await res.json()).status, "ok");
});

test("GET /health includes ok: true", async () => {
	const res = await fetch(`${base}/health`);
	assert.equal(res.status, 200);
	const { uptime, ...rest } = await res.json();
	assert.deepEqual(rest, { status: "ok", ok: true });
	assert.equal(typeof uptime, "number");
});

test("GET /health returns the uptime in whole seconds", async () => {
	const before = Math.floor(process.uptime());
	const res = await fetch(`${base}/health`);
	const after = process.uptime();
	assert.equal(res.status, 200);
	const { uptime } = await res.json();
	assert.equal(Number.isInteger(uptime), true);
	assert.ok(before <= uptime && uptime <= after);
});

test("GET /health tells caches not to store it", async () => {
	const res = await fetch(`${base}/health`);
	assert.equal(res.status, 200);
	assert.equal(res.headers.get("cache-control"), "no-store");
});

test("GET /ping returns pong", async () => {
	const res = await fetch(`${base}/ping`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { pong: true });
});

test("GET /ping responds with JSON content-type", async () => {
	const res = await fetch(`${base}/ping`);
	assert.equal(res.status, 200);
	assert.equal(res.headers.get("content-type"), "application/json");
});

test("GET /hello returns world", async () => {
	const res = await fetch(`${base}/hello`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { hello: "world" });
});

for (const [title, path, hello] of [
	["greets a person by name", "/hello?name=Ada", "Ada"],
	["ignores other parameters", "/hello?x=1", "world"],
	["greets the world for an empty name", "/hello?name=", "world"],
	["greets the world for a blank name", "/hello?name=%20", "world"],
	["greets a name of 100 characters", `/hello?name=${"a".repeat(100)}`, "a".repeat(100)],
	["counts the length after trimming", `/hello?name=%20${"a".repeat(100)}%20`, "a".repeat(100)],
	["decodes and trims the name", "/hello?name=%20Ada%20L%20", "Ada L"],
	["uses the first repeated name", "/hello?name=Ada&name=Bob", "Ada"],
	["greets broken encoding literally", "/hello?name=%ZZ", "%ZZ"],
]) {
	test(`GET /hello ${title}`, async () => {
		const res = await fetch(`${base}${path}`);
		assert.equal(res.status, 200);
		assert.deepEqual(await res.json(), { hello });
	});
}

test("GET /hello refuses a name of 101 characters", async () => {
	const res = await fetch(`${base}/hello?name=${"a".repeat(101)}`);
	assert.equal(res.status, 400);
	assert.deepEqual(await res.json(), { error: "name must be at most 100 characters" });
});

test("GET /helloworld with a name returns 404", async () => {
	const res = await fetch(`${base}/helloworld?name=Ada`);
	assert.equal(res.status, 404);
});

test("GET /version returns the version", async () => {
	const res = await fetch(`${base}/version`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { version: pkg.version });
});

test("GET /version tells caches they may keep it for an hour", async () => {
	const res = await fetch(`${base}/version`);
	assert.equal(res.status, 200);
	assert.equal(res.headers.get("cache-control"), "max-age=3600");
});

test("GET /time returns the current UTC time", async () => {
	const start = Date.now();
	const res = await fetch(`${base}/time`);
	const end = Date.now();
	assert.equal(res.status, 200);
	assert.match(res.headers.get("content-type"), /application\/json/);
	const body = await res.json();
	assert.deepEqual(Object.keys(body), ["time"]);
	assert.equal(new Date(body.time).toISOString(), body.time);
	const t = Date.parse(body.time);
	assert.ok(start <= t && t <= end);
});

test("GET /time tells caches not to store it", async () => {
	const res = await fetch(`${base}/time`);
	assert.equal(res.status, 200);
	assert.equal(res.headers.get("cache-control"), "no-store");
});

const random = (query) => fetch(`${base}/random${query}`);

test("GET /random returns a whole number in range, ends included", async () => {
	const res = await random("?min=1&max=6");
	assert.equal(res.status, 200);
	assert.equal(res.headers.get("content-type"), "application/json");
	for (let i = 0; i < 200; i++) {
		const { random: n } = await (await random("?min=1&max=6")).json();
		assert.ok(Number.isInteger(n) && n >= 1 && n <= 6, String(n));
	}
});

test("GET /random sees both ends of the range", async () => {
	const seen = new Set();
	for (let i = 0; i < 200; i++) {
		seen.add((await (await random("?min=1&max=2")).json()).random);
	}
	assert.deepEqual([...seen].sort(), [1, 2]);
});

test("GET /random handles min equal to max and negative ranges", async () => {
	assert.deepEqual(await (await random("?min=3&max=3")).json(), { random: 3 });
	for (let i = 0; i < 50; i++) {
		const { random: n } = await (await random("?min=-5&max=-1")).json();
		assert.ok(Number.isInteger(n) && n >= -5 && n <= -1, String(n));
	}
});

test("GET /random tells caches not to store it", async () => {
	const res = await random("?min=1&max=6");
	assert.equal(res.headers.get("cache-control"), "no-store");
});

test("GET /random answers 400 when min or max is missing", async () => {
	for (const query of ["", "?min=1", "?max=6", "?min=abc"]) {
		const res = await random(query);
		assert.equal(res.status, 400, query);
		assert.equal(res.headers.get("content-type"), "application/json");
		assert.deepEqual(await res.json(), { error: "min and max are required" }, query);
	}
});

test("GET /random answers 400 for values that are not whole numbers", async () => {
	for (const value of ["abc", "1.5", "1e3", "0x10", "", "%201", "+4", "1%20"]) {
		for (const query of [`?min=${value}&max=6`, `?min=1&max=${value}`]) {
			const res = await random(query);
			assert.equal(res.status, 400, query);
			assert.deepEqual(await res.json(), { error: "min and max must be whole numbers" }, query);
		}
	}
});

test("GET /random answers 400 when min is greater than max", async () => {
	const res = await random("?min=6&max=1");
	assert.equal(res.status, 400);
	assert.deepEqual(await res.json(), { error: "min must not be greater than max" });
});

test("GET /random answers 400 beyond 1000000000 and accepts the limits", async () => {
	const error = { error: "min and max must be between -1000000000 and 1000000000" };
	for (const query of [
		"?min=1&max=1000000001",
		"?min=-1000000001&max=1",
		"?min=5000000000&max=1",
		"?min=1&max=99999999999999999999",
	]) {
		const res = await random(query);
		assert.equal(res.status, 400, query);
		assert.deepEqual(await res.json(), error, query);
	}
	for (const query of ["?min=-1000000000&max=-1000000000", "?min=1000000000&max=1000000000", "?min=-1000000000&max=1000000000"]) {
		const res = await random(query);
		assert.equal(res.status, 200, query);
		const { random: n } = await res.json();
		assert.ok(Number.isInteger(n) && Math.abs(n) <= 1000000000, query);
	}
});

test("GET /random only answers GET on exactly /random", async () => {
	const post = await fetch(`${base}/random?min=1&max=6`, { method: "POST" });
	assert.equal(post.status, 404);
	const sub = await random("/x?min=1&max=6");
	assert.equal(sub.status, 404);
	assert.deepEqual(await sub.json(), { error: "not found" });
});

test("unknown path returns 404 with a JSON error", async () => {
	const res = await fetch(`${base}/nope`);
	assert.equal(res.status, 404);
	assert.equal(res.headers.get("content-type"), "application/json");
	assert.deepEqual(await res.json(), { error: "not found" });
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
