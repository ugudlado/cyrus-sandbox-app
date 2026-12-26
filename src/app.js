import http from "node:http";
import { DateTime, IANAZone } from "luxon";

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
	if (req.method === "GET" && req.url === "/hello") {
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ hello: "world" }));
		return;
	}
	if (req.method === "GET" && req.url === "/version") {
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ version: "0.1.2" }));
		return;
	}
	// Parse only after this guard: a target starting with "/" cannot make new URL throw.
	if (req.method === "GET" && (req.url === "/time" || req.url.startsWith("/time?"))) {
		const zone = new URL(req.url, "http://localhost").searchParams.get("zone") ?? "UTC";
		// isValidZone is stricter than setZone ("local", "system"), but Node's Intl accepts
		// offsets like "+02:00" (also with U+2212 minus) too, so reject a leading sign explicitly.
		const dt = IANAZone.isValidZone(zone) && !/^[+\-\u2212]/.test(zone) ? DateTime.now().setZone(zone) : null;
		if (!dt?.isValid) {
			res.writeHead(400, { "content-type": "application/json" });
			res.end(JSON.stringify({ error: "unknown zone" }));
			return;
		}
		res.writeHead(200, { "content-type": "application/json" });
		res.end(JSON.stringify({ zone, time: dt.toISO() }));
		return;
	}
	res.writeHead(404, { "content-type": "application/json" });
	res.end(JSON.stringify({ error: "not found" }));
}

export function createServer() {
	return http.createServer(handle);
}
