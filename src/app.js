import http from "node:http";

const MAX_NAME_LENGTH = 100;
const MAX_TEXT_LENGTH = 1000;

export function handle(req, res) {
	if (req.method === "GET" && req.url === "/") {
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ name: "cyrus-sandbox-app" }));
		return;
	}
	if (req.method === "GET" && req.url === "/health") {
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ status: "ok", ok: true }));
		return;
	}
	if (req.method === "GET" && req.url === "/ping") {
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ pong: true }));
		return;
	}
	if (req.method === "GET" && (req.url === "/hello" || req.url.startsWith("/hello?"))) {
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
	if (req.method === "GET" && req.url === "/version") {
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ version: "0.1.2" }));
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
	res.writeHead(404, { "content-type": "application/json" });
	res.end(JSON.stringify({ error: "not found" }));
}

export function createServer() {
	return http.createServer(handle);
}
