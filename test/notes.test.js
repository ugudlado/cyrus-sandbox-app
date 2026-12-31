import assert from "node:assert/strict";
import net from "node:net";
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

const send = (method, path, body) =>
	fetch(`${base}${path}`, {
		method,
		headers: { "content-type": "application/json" },
		body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
	});

const create = async (body) => (await send("POST", "/notes", body)).json();

test("GET /notes is empty with defaults", async () => {
	const res = await send("GET", "/notes");
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { items: [], page: 1, limit: 20, total: 0 });
});

test("POST /notes creates a note", async () => {
	const res = await send("POST", "/notes", { title: "a", content: "b", id: "x" });
	assert.equal(res.status, 201);
	const note = await res.json();
	assert.equal(note.title, "a");
	assert.equal(note.content, "b");
	assert.notEqual(note.id, "x");
	assert.ok(note.createdAt && note.updatedAt);
	assert.equal((await create({ title: "t" })).content, "");
});

test("POST /notes rejects invalid input", async () => {
	const bad = [
		{},
		{ title: "" },
		{ title: "   " },
		{ title: 5 },
		{ title: "ok", content: 5 },
		{ title: "x".repeat(201) },
		{ title: "ok", content: "x".repeat(10001) },
		[],
		null,
		"not json",
	];
	for (const body of bad) {
		const res = await send("POST", "/notes", typeof body === "string" ? body : JSON.stringify(body));
		assert.equal(res.status, 400, JSON.stringify(body));
		assert.equal(typeof (await res.json()).error, "string");
	}
});

test("POST /notes rejects body over 64 KB with 413", async () => {
	const res = await send("POST", "/notes", JSON.stringify({ title: "t", content: "x".repeat(70000) }));
	assert.equal(res.status, 413);
});

test("GET /notes/:id returns the note or 404", async () => {
	const note = await create({ title: "get" });
	const res = await send("GET", `/notes/${note.id}`);
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), note);
	const missing = await send("GET", "/notes/nope");
	assert.equal(missing.status, 404);
	assert.deepEqual(await missing.json(), { error: "not found" });
});

test("GET /notes paginates", async () => {
	for (let i = 0; i < 5; i++) await create({ title: `p${i}` });
	const all = await (await send("GET", "/notes?limit=100")).json();
	const total = all.total;
	assert.ok(total >= 5);
	const p2 = await (await send("GET", "/notes?page=2&limit=2")).json();
	assert.equal(p2.page, 2);
	assert.equal(p2.limit, 2);
	assert.equal(p2.total, total);
	assert.deepEqual(p2.items, all.items.slice(2, 4));
	const past = await (await send("GET", "/notes?page=9999")).json();
	assert.deepEqual(past.items, []);
});

test("GET /notes rejects bad pagination", async () => {
	for (const q of ["page=0", "page=1.5", "page=abc", "limit=0", "limit=101", "limit=abc", "limit=-1"]) {
		const res = await send("GET", `/notes?${q}`);
		assert.equal(res.status, 400, q);
	}
});

test("PUT /notes/:id replaces the note", async () => {
	const note = await create({ title: "old", content: "old" });
	const res = await send("PUT", `/notes/${note.id}`, { title: "new" });
	assert.equal(res.status, 200);
	const updated = await res.json();
	assert.equal(updated.id, note.id);
	assert.equal(updated.title, "new");
	assert.equal(updated.content, "");
	assert.equal(updated.createdAt, note.createdAt);
	assert.deepEqual(await (await send("GET", `/notes/${note.id}`)).json(), updated);
});

test("PUT /notes/:id errors", async () => {
	const note = await create({ title: "x" });
	assert.equal((await send("PUT", "/notes/nope", { title: "y" })).status, 404);
	assert.equal((await send("PUT", `/notes/${note.id}`, { title: "" })).status, 400);
	assert.equal((await send("PUT", `/notes/${note.id}`, "{bad")).status, 400);
});

test("DELETE /notes/:id removes the note", async () => {
	const note = await create({ title: "del" });
	const res = await send("DELETE", `/notes/${note.id}`);
	assert.equal(res.status, 204);
	assert.equal(await res.text(), "");
	assert.equal((await send("GET", `/notes/${note.id}`)).status, 404);
	assert.equal((await send("DELETE", `/notes/${note.id}`)).status, 404);
});

test("other methods give 405; other paths stay 404", async () => {
	assert.equal((await send("PATCH", "/notes")).status, 405);
	assert.equal((await send("DELETE", "/notes")).status, 405);
	assert.equal((await send("POST", "/notes/abc", { title: "t" })).status, 405);
	assert.equal((await send("GET", "/notes/a/b")).status, 404);
	assert.equal((await send("GET", "/notesx")).status, 404);
});

test("malformed request targets get 404 and the server stays up", async () => {
	for (const target of ["http://[", "http://[::1", "//"]) {
		const raw = await new Promise((resolve, reject) => {
			const sock = net.connect(server.address().port, "127.0.0.1", () =>
				sock.write(`GET ${target} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`),
			);
			let data = "";
			sock.on("data", (d) => (data += d));
			sock.on("end", () => resolve(data));
			sock.on("error", reject);
		});
		assert.match(raw, /^HTTP\/1\.1 404/);
	}
	assert.equal((await send("GET", "/health")).status, 200);
});
