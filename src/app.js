import http from "node:http";
import { createRequire } from "node:module";

// Read the version from package.json once at load, so /version can't drift from the package.
const { version } = createRequire(import.meta.url)("../package.json");

const MAX_NAME_LENGTH = 100;
const MAX_TEXT_LENGTH = 1000;
const MAX_RANDOM_VALUE = 1_000_000_000;
const WHOLE_NUMBER = /^-?\d+$/;

export function handle(req, res) {
	const [path] = req.url.split("?");
	if (req.method === "GET" && path === "/") {
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ name: "cyrus-sandbox-app" }));
		return;
	}
	if (req.method === "GET" && path === "/health") {
		res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
		res.end(JSON.stringify({ status: "ok", ok: true, uptime: Math.floor(process.uptime()) }));
		return;
	}
	if (req.method === "GET" && path === "/ping") {
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ pong: true }));
		return;
	}
	if (req.method === "GET" && path === "/hello") {
		const name = new URLSearchParams(req.url.slice("/hello".length)).get("name")?.trim();
		if (name && name.length > MAX_NAME_LENGTH) {
			res.writeHead(400, { "content-type": "application/json" });
			res.end(JSON.stringify({ error: `name must be at most ${MAX_NAME_LENGTH} characters` }));
			return;
		}
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ hello: name || "world" }));
		return;
	}
	if (req.method === "GET" && path === "/version") {
		res.writeHead(200, { "content-type": "application/json", "cache-control": "max-age=3600" });
		res.end(JSON.stringify({ version }));
		return;
	}
	if (
		req.method === "GET" &&
		(req.url === "/echo" || req.url.startsWith("/echo?"))
	) {
		const text = new URLSearchParams(req.url.slice("/echo".length)).get("text");
		let status = 200;
		let body = { echo: text };
		if (text === null) {
			status = 400;
			body = { error: "text is required" };
		} else if (text.length > MAX_TEXT_LENGTH) {
			status = 400;
			body = { error: `text must be at most ${MAX_TEXT_LENGTH} characters` };
		}
		res.writeHead(status, { "content-type": "application/json" });
		res.end(JSON.stringify(body));
		return;
	}
	if (req.method === "GET" && path === "/time") {
		res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
		res.end(JSON.stringify({ time: new Date().toISOString() }));
		return;
	}
	if (req.method === "GET" && path === "/random") {
		const params = new URLSearchParams(req.url.slice("/random".length));
		const rawMin = params.get("min");
		const rawMax = params.get("max");
		let status = 400;
		let body;
		let headers = { "content-type": "application/json" };
		if (rawMin === null || rawMax === null) {
			body = { error: "min and max are required" };
		} else if (!WHOLE_NUMBER.test(rawMin) || !WHOLE_NUMBER.test(rawMax)) {
			body = { error: "min and max must be whole numbers" };
		} else {
			const min = Number(rawMin);
			const max = Number(rawMax);
			if (Math.abs(min) > MAX_RANDOM_VALUE || Math.abs(max) > MAX_RANDOM_VALUE) {
				body = { error: `min and max must be between -${MAX_RANDOM_VALUE} and ${MAX_RANDOM_VALUE}` };
			} else if (min > max) {
				body = { error: "min must not be greater than max" };
			} else {
				status = 200;
				headers = { ...headers, "cache-control": "no-store" };
				body = { random: Math.floor(Math.random() * (max - min + 1)) + min };
			}
		}
		res.writeHead(status, headers);
		res.end(JSON.stringify(body));
		return;
	}
	res.writeHead(404, { "content-type": "application/json" });
	res.end(JSON.stringify({ error: "not found" }));
}

export function createServer() {
	return http.createServer(handle);
}
