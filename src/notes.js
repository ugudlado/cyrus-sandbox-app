import { randomUUID } from "node:crypto";

const MAX_BODY = 64 * 1024;
const MAX_TITLE = 200;
const MAX_CONTENT = 10000;
const MAX_LIMIT = 100;

function sendJson(res, status, body) {
	res.writeHead(status, { "content-type": "application/json" });
	res.end(JSON.stringify(body));
}

function sendError(res, status, message) {
	sendJson(res, status, { error: message });
}

class HttpError extends Error {
	constructor(status, message) {
		super(message);
		this.status = status;
	}
}

async function readJson(req) {
	const chunks = [];
	let size = 0;
	for await (const chunk of req) {
		size += chunk.length;
		// Stop collecting; the remaining body is discarded by the caller closing the response.
		if (size > MAX_BODY) throw new HttpError(413, "body too large");
		chunks.push(chunk);
	}
	let data;
	try {
		data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
	} catch {
		throw new HttpError(400, "invalid JSON");
	}
	if (data === null || typeof data !== "object" || Array.isArray(data)) {
		throw new HttpError(400, "body must be a JSON object");
	}
	return data;
}

function validate(data) {
	const { title, content = "" } = data;
	if (typeof title !== "string" || title.trim() === "") {
		throw new HttpError(400, "title is required and must be a non-empty string");
	}
	if (title.length > MAX_TITLE) {
		throw new HttpError(400, `title must be at most ${MAX_TITLE} characters`);
	}
	if (typeof content !== "string") {
		throw new HttpError(400, "content must be a string");
	}
	if (content.length > MAX_CONTENT) {
		throw new HttpError(400, `content must be at most ${MAX_CONTENT} characters`);
	}
	return { title, content };
}

function intParam(params, name, fallback, min, max) {
	const raw = params.get(name);
	if (raw === null) return fallback;
	const n = Number(raw);
	if (!/^\d+$/.test(raw) || n < min || n > max) {
		throw new HttpError(400, `${name} must be an integer from ${min} to ${max}`);
	}
	return n;
}

/**
 * Creates an in-memory notes handler. The returned function decides
 * synchronously from the path whether the request is a notes route; it returns
 * false if not, otherwise true, and answers the request asynchronously.
 */
export function createNotesHandler() {
	const store = new Map();

	function list(url, res) {
		const page = intParam(url.searchParams, "page", 1, 1, Number.MAX_SAFE_INTEGER);
		const limit = intParam(url.searchParams, "limit", 20, 1, MAX_LIMIT);
		const all = [...store.values()];
		const items = all.slice((page - 1) * limit, page * limit);
		sendJson(res, 200, { items, page, limit, total: all.length });
	}

	async function create(req, res) {
		const note = validate(await readJson(req));
		const now = new Date().toISOString();
		const created = { id: randomUUID(), ...note, createdAt: now, updatedAt: now };
		store.set(created.id, created);
		sendJson(res, 201, created);
	}

	async function update(req, res, id) {
		const existing = store.get(id);
		if (!existing) throw new HttpError(404, "not found");
		const note = validate(await readJson(req));
		const updated = { ...existing, ...note, updatedAt: new Date().toISOString() };
		store.set(id, updated);
		sendJson(res, 200, updated);
	}

	async function route(req, res, url, id) {
		const method = req.method;
		if (id === undefined) {
			if (method === "GET") return list(url, res);
			if (method === "POST") return create(req, res);
		} else {
			if (method === "GET") {
				const note = store.get(id);
				if (!note) throw new HttpError(404, "not found");
				return sendJson(res, 200, note);
			}
			if (method === "PUT") return update(req, res, id);
			if (method === "DELETE") {
				if (!store.delete(id)) throw new HttpError(404, "not found");
				res.writeHead(204);
				return res.end();
			}
		}
		throw new HttpError(405, "method not allowed");
	}

	return function handleNotes(req, res) {
		let url;
		try {
			url = new URL(req.url, "http://localhost");
		} catch {
			return false; // unparseable target: let the app's 404 answer it
		}
		const match = /^\/notes(?:\/([^/]+))?$/.exec(url.pathname);
		if (!match) return false;
		route(req, res, url, match[1]).catch((err) => {
			if (res.headersSent) return res.destroy();
			if (err instanceof HttpError) {
				if (err.status === 413) res.setHeader("connection", "close");
				return sendError(res, err.status, err.message);
			}
			sendError(res, 500, "internal error");
		});
		return true;
	};
}
