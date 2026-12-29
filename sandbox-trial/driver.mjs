// The checks, as the user Pi Roam runs as. Every one goes through pi-env in a real sandbox, as a session's tools do.
/* global console */
import { spawnSync } from "node:child_process";
import process from "node:process";
import { appendFileSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { Connection, RemoteExecutionEnv } from "@earendil-works/pi-env";
import { backendOf, THIS_HOST } from "./backend.ts";
import { DEFAULT_SETTINGS } from "./contract.ts";
import { findDaemon, stagedDaemon } from "./daemon.ts";
import { Sandboxes } from "./sandboxes.ts";

const base = process.env.BASE;
const say = (text) => {
	console.log(text);
	appendFileSync(join(base, "results"), `${text}\n`);
};
const check = (name, good, more = "") => say(`${good ? "ok  " : "FAIL"} ${name}${good ? "" : `: ${String(more).trim().slice(-500)}`}`);
const home = process.env.HOME;
const root = join(home, "sandboxes");
await mkdir(root, { recursive: true });

const sandboxes = new Sandboxes({
	root,
	backend: () => backendOf(THIS_HOST),
	daemonFolder: () => stagedDaemon(findDaemon({ pi: () => undefined, pluginFolder: process.cwd() }, "x64"), "guest-entry.mjs", join(home, "daemon")),
	onState: (id, state) => state.problem && console.log("state", id, JSON.stringify(state)),
	problemOf: (error) => ({ message: { namespace: "t", key: "e", params: [] }, details: String(error) }),
});
const spec = async () => ({
	settings: {
		...DEFAULT_SETTINGS,
		allowedHosts: ["registry.npmjs.org", "api.anthropic.com"],
		secrets: [{ name: "CLAUDE_CODE_OAUTH_TOKEN", hosts: ["api.anthropic.com"] }],
		memory: 1024,
		cpus: 2,
		idleMinutes: 0,
	},
	mounts: [
		{ host: join(base, "agent"), guest: "/home/sandbox/.local/bin", writable: false },
		{ host: join(base, "seed"), guest: "/seed", writable: false },
	],
	secrets: { CLAUDE_CODE_OAUTH_TOKEN: "made-up-login" },
	label: "trial",
});
function open(id) {
	const connection = new Connection({
		transport: (token, events, signal) => sandboxes.open(id, spec, token, events, signal),
		onLog: (text) => console.log(`[${id}]`, text.trim()),
	});
	const env = new RemoteExecutionEnv({ connection, id, cwd: "/home/sandbox" });
	const run = async (command, timeout = 120) => {
		let out = "";
		const result = await env.exec(command, { timeout, onOutput: (text) => (out += text) }, BACKGROUND_CONTEXT);
		return { out, code: result.ok ? result.value.exitCode : `error ${result.error.message}` };
	};
	return { connection, env, run };
}

if (process.argv[2] === "hold") {
	await open("hold").run("sleep 98765", 98765);
	process.exit(1);
}

try {
	let from = Date.now();
	const a = open("a");
	const info = await a.connection.info();
	say(`ok   a sandbox answers through pi-env ${info.version} after ${Date.now() - from} ms`);

	const walls = await a.run(`
closed() { if timeout 5 bash -c "exec 3<>/dev/tcp/$1/$2" 2>/dev/null; then echo "OPEN $1:$2"; fi; }
closed 1.1.1.1 443; closed 169.254.169.254 80; closed 127.0.0.1 22
for p in /home/roam /home/runner /root /var /etc/hidden /etc/shadow /run/user /run/docker.sock; do [ -e $p ] && [ "$p" != /var ] && echo "SEEN $p"; done
no() { c=$(curl -sS -m 15 --noproxy '' -o /dev/null -w '%{http_connect}' "$1" 2>/dev/null); [ "$c" = 403 ] || echo "PROXY $1 $c"; }
no https://example.com/; no https://github.com/; no https://127.0.0.1:22/; no https://100.100.100.100/; no https://10.0.0.1/
c=$(curl -sS -m 15 --noproxy '' -o /dev/null -w '%{http_code}' http://169.254.169.254/ 2>/dev/null); [ "$c" = 403 ] || echo "PROXY metadata $c"
c=$(curl -sS -m 20 -o /dev/null -w '%{http_code}' https://registry.npmjs.org/left-pad/latest); [ "$c" = 200 ] || echo "ALLOWED HOST $c"
case $CLAUDE_CODE_OAUTH_TOKEN in PI_BWRAP_SECRET_*) ;; *) echo "LOGIN is no placeholder" ;; esac
(: >/run/pi-bwrap/planted) 2>/dev/null && echo "WRITES /run/pi-bwrap"
(: >~/.local/bin/planted) 2>/dev/null && echo "WRITES the agent's folder"
(: >/usr/planted) 2>/dev/null && echo "WRITES /usr"
unshare -Ur true 2>/dev/null && echo "MAKES a namespace"
grep -q '^CapEff:[[:space:]]*0*$' /proc/self/status || echo "HAS capabilities"
grep -q '^NoNewPrivs:[[:space:]]*1' /proc/self/status || echo "CAN gain privileges"
echo done`);
	check("the walls hold (network, files, proxy, login, namespaces, capabilities)", walls.out.trim() === "done" && walls.code === 0, `${walls.code} ${walls.out}`);

	const b = open("b");
	await a.run("mkdir -p ~/x && echo mine > ~/x/a && (nohup sleep 300 >/dev/null 2>&1 &)");
	const other = await b.run("ls ~/x 2>/dev/null; ps ax -o args= | grep -c '[s]leep 300'");
	check("two at once don't see each other", other.out.trim() === "0", other.out);

	const uid = process.env.UID_ROAM;
	const slice = `/sys/fs/cgroup/user.slice/user-${uid}.slice/user@${uid}.service/app.slice`;
	const scopes = readdirSync(slice).filter((name) => name.endsWith(".scope"));
	const limits = scopes.map((name) => readFileSync(join(slice, name, "memory.max"), "utf8").trim());
	check(`each sandbox has its memory limit (${scopes.length} running)`, scopes.length === 2 && limits.every((limit) => limit === "1073741824"), JSON.stringify(limits));
	const peak = () => Math.max(...scopes.map((name) => Number(readFileSync(join(slice, name, "memory.peak"), "utf8")))) / 1e6;

	from = Date.now();
	const version = await a.run('env -i HOME="$HOME" PATH="$HOME/.local/bin:/usr/bin:/bin" TERM=dumb claude --version');
	check("claude starts with an empty environment, as Harnesses starts it", version.out.includes("2.1.358"), `${version.code} ${version.out}`);
	const turn = await a.run('env -i HOME="$HOME" PATH="$HOME/.local/bin:/usr/bin:/bin" TERM=dumb claude -p "say hi" --output-format json </dev/null', 150);
	check("claude reaches Anthropic, which refuses the made-up login", /401|authenticat|invalid.*(token|bearer)/i.test(turn.out), `${turn.code} ${turn.out}`);
	say(`     claude says: ${turn.out.trim().replace(/\s+/g, " ").slice(0, 260)}`);

	const flow = await a.run(
		`set -e
git config --global user.name agent; git config --global user.email agent@example.invalid
git clone -q /seed/app.bundle ~/app 2>/dev/null && cd ~/app && start=$(git rev-parse HEAD) && git checkout -q -b agent
npm ci --no-audit --no-fund >/tmp/npm.log 2>&1 || { tail -5 /tmp/npm.log; exit 1; }
printf 'import assert from "node:assert/strict";\\nimport test from "node:test";\\n\\ntest("two and two", () => assert.equal(2 + 2, 4));\\n' > test/from-sandbox.test.js
npm test 2>&1 | tail -9; npm run lint >/dev/null
git add -A; git commit -q -m "a test written in the sandbox"; git bundle create -q ~/out.bundle $start..agent; git status --short`,
		280,
	);
	check("this app: cloned from a bundle, installed, tested, linted, committed", flow.code === 0 && /pass \d+/.test(flow.out) && /fail 0/.test(flow.out), `${flow.code} ${flow.out}`);
	const bundle = await a.env.readBinaryFile("/home/sandbox/out.bundle", BACKGROUND_CONTEXT);
	if (bundle.ok) writeFileSync(join(home, "out.bundle"), bundle.value);
	check("the bundle comes back through pi-env", bundle.ok, bundle.ok ? "" : bundle.error.message);
	say(`     most memory in a sandbox so far: ${Math.round(peak())} MB`);

	from = Date.now();
	const big = readFileSync(join(base, "seed", "big"));
	const sent = await a.env.writeFile("/home/sandbox/big", big, BACKGROUND_CONTEXT);
	const sentAfter = Date.now() - from;
	const same = await a.run("cmp /seed/big ~/big && head -c 8000000 ~/big > ~/eight");
	const back = await a.env.readBinaryFile("/home/sandbox/eight", BACKGROUND_CONTEXT);
	check(`30 MB in (${sentAfter} ms) and 8 MB back (${Date.now() - from} ms in all), whole`, sent.ok && same.code === 0 && back.ok && big.subarray(0, 8000000).equals(back.value), `${sent.ok} ${same.code} ${same.out} ${back.ok ? back.value.length : back.error.message}`);

	const hog = await b.run(`node -e 'const a=[];for(;;)a.push(Buffer.alloc(5e7,1))'; echo "after $?"`, 60);
	check("a program over the limit is stopped, and Pi Roam stays", !hog.out.includes("after 0"), hog.out);
	const alive = await a.run("cat ~/x/a");
	check("the other sandbox is untouched by it", alive.out.trim() === "mine", alive.out);

	await sandboxes.reset("a");
	const fresh = await open("a").run("ls -A ~ | grep -v '^.local$'; cat ~/x/a 2>/dev/null; echo end");
	check("a reset leaves nothing behind", fresh.out.trim() === "end", fresh.out);
	await sandboxes.close();
	const left = spawnSync("pgrep", ["-u", uid, "-x", "bwrap"]).stdout.toString().trim();
	check("closing ends every sandbox", left === "", left);
} catch (error) {
	say(`FAIL ${error?.stack ?? error}`);
}
process.exit(0);
