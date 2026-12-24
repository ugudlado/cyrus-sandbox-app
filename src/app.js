import http from "node:http";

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
	// Only /hello accepts a query string; other routes match the raw URL.
	const q = req.url.indexOf("?");
	const path = q === -1 ? req.url : req.url.slice(0, q);
	if (req.method === "GET" && path === "/hello") {
		const query = q === -1 ? "" : req.url.slice(q + 1);
		const name = (new URLSearchParams(query).get("name") ?? "").trim() || "world";
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ hello: name }));
		return;
	}
	if (req.method === "GET" && req.url === "/version") {
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ version: "0.1.2" }));
		return;
	}
	res.writeHead(404, { "content-type": "application/json" });
	res.end(JSON.stringify({ error: "not found" }));
}

export function createServer() {
	return http.createServer(handle);
}
