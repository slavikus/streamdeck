import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/streamdeck.mjs", import.meta.url));
const clock = JSON.parse(
	readFileSync(new URL("../../schemas/src/streamdeck/plugins/manifest/__tests__/files/v9.0.json", import.meta.url)),
);
const inventory = [
	"bin/plugin.js",
	"imgs/plugin.png",
	"imgs/clock.png",
	"imgs/preview.png",
	"widgets/clock/index.html",
];

/**
 * Run packaging against a temporary plugin with the supplied file inventory.
 * @param {{ manifest: object, files: string[], expect: string }} fixture SDK 4 package vector.
 * @returns {string} CLI diagnostics.
 */
function check(fixture) {
	const { manifest, files, expect } = fixture;
	const root = mkdtempSync(join(tmpdir(), "widget-package-"));
	try {
		assert.match(manifest.UUID, /^[a-z0-9.-]+$/);
		const path = join(root, manifest.UUID + ".sdPlugin");
		for (const file of files) {
			assert.ok(!file.split(/[\\/]/).includes(".."));
			mkdirSync(dirname(join(path, file)), { recursive: true });
			writeFileSync(join(path, file), "");
		}
		writeFileSync(join(path, "manifest.json"), JSON.stringify(manifest));

		const result = spawnSync(process.execPath, [cli, "pack", path, "--no-update-check", "--dry-run"], {
			cwd: root,
			env: { ...process.env, HOME: root, USERPROFILE: root },
			encoding: "utf8",
		});
		assert.equal(result.status, expect === "accept" ? 0 : 1, result.stdout + result.stderr);
		if (expect === "reject") {
			assert.match(result.stdout + result.stderr, /error/i);
			assert.doesNotMatch(result.stdout + result.stderr, /(?:Type|Reference|Syntax)Error:/);
		}
		return result.stdout + result.stderr;
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

test("package a widget without actions", () => check({ manifest: clock, files: inventory, expect: "accept" }));
test("reject a missing backend", () => check({ manifest: clock, files: inventory.slice(1), expect: "reject" }));
test("report malformed actions in mixed packages without crashing layout validation", () => {
	for (const Actions of [null, {}, [{ UUID: clock.UUID + ".show", Encoder: { layout: 32 } }]]) {
		const output = check({ manifest: { ...clock, Actions }, files: inventory, expect: "reject" });
		assert.match(output, /Actions|layout/);
	}
});
test("reject a widget UUID collision with an action", () => {
	const manifest = structuredClone(clock);
	manifest.Actions = [
		{ UUID: clock.Widgets[0].UUID, Name: "Show", Icon: "imgs/clock", States: [{ Image: "imgs/clock" }] },
	];
	check({ manifest, files: inventory, expect: "reject" });
});
test("reject contradictory size bounds", () => {
	const manifest = structuredClone(clock);
	manifest.Widgets[0].Compatibility[0].MaximumSize = [47, 48];
	check({ manifest, files: inventory, expect: "reject" });
});

test("warn about unfamiliar restrictions without rejecting future hardware", () => {
	const manifest = structuredClone(clock);
	manifest.Widgets[0].Compatibility = [
		{ Targets: ["example.future"] },
		{ Targets: ["streamdeck.plus"], Models: ["future"] },
	];
	const output = check({ manifest, files: inventory, expect: "accept" });
	assert.match(output, /unrecognized widget target/);
	assert.match(output, /unrecognized widget model/);
});

// Point this at the JSON export from SDK/Widgets/fixtures/sdk4/check.py --json
// to check the app's complete conformance vectors against the bundled CLI.
if (process.env.SDK4_WIDGET_FIXTURES) {
	const { packages } = JSON.parse(readFileSync(process.env.SDK4_WIDGET_FIXTURES));
	for (const [index, fixture] of packages.entries()) {
		test(`SDK 4 package ${index + 1} — ${fixture.reason ?? fixture.base}`, () => check(fixture));
	}
}
