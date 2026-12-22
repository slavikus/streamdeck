import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { TextWriter, Uint8ArrayReader, ZipReader } from "@zip.js/zip.js";
import { build } from "rolldown";

const cli = fileURLToPath(new URL("../bin/streamdeck.mjs", import.meta.url));
const sdk = fileURLToPath(new URL("../../plugin", import.meta.url));
const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");

test("compile and pack the widget wizard output with the workspace SDK", async (t) => {
	const root = mkdtempSync(join(tmpdir(), "widget-scaffold-"));
	t.after(() => rmSync(root, { recursive: true, force: true }));

	// Call the wizard's actual renderer without enabling developer mode, installing or linking a plugin.
	const renderer = join(root, "bin", "create.mjs");
	symlinkSync(fileURLToPath(new URL("../template", import.meta.url)), join(root, "template"), "junction");
	await build({
		input: fileURLToPath(new URL("../src/commands/create.ts", import.meta.url)),
		platform: "node",
		output: { file: renderer },
	});
	const { renderTemplate } = await import(pathToFileURL(renderer).href);
	const uuid = "com.example.clock";
	const project = join(root, "clock");
	const plugin = join(project, uuid + ".sdPlugin");
	const widgetSdk = "file:" + sdk;
	await renderTemplate(project, { author: "Example", name: "Clock", description: "Local time", uuid, widgetSdk });
	const pkg = JSON.parse(readFileSync(join(project, "package.json"), "utf8"));
	assert.equal(pkg.dependencies["@elgato/streamdeck"], widgetSdk);

	// Use the checked-out SDK and the CLI's compiler and bundler. No npm registry or running app is needed.
	const scope = join(project, "node_modules", "@elgato");
	mkdirSync(scope, { recursive: true });
	symlinkSync(sdk, join(scope, "streamdeck"), "junction");
	const backend = join(project, "src", "plugin.ts");
	execFileSync(process.execPath, [
		tsc,
		"--module",
		"ES2022",
		"--moduleResolution",
		"Bundler",
		"--target",
		"ES2022",
		"--strict",
		"--skipLibCheck",
		"--noEmit",
		backend,
	]);
	await build({
		input: backend,
		tsconfig: false,
		platform: "node",
		output: { file: join(plugin, "bin", "plugin.js") },
	});
	execFileSync(process.execPath, [cli, "pack", plugin, "--no-update-check"], {
		cwd: root,
		env: { ...process.env, HOME: root, USERPROFILE: root },
	});

	const archive = new ZipReader(new Uint8ArrayReader(readFileSync(join(root, uuid + ".streamDeckPlugin"))));
	try {
		const files = new Map((await archive.getEntries()).map((entry) => [entry.filename, entry]));
		const read = (file) => files.get(uuid + ".sdPlugin/" + file).getData(new TextWriter());
		const manifest = JSON.parse(await read("manifest.json"));
		assert.equal(manifest.SDKVersion, 4);
		assert.equal(manifest.Software.MinimumVersion, "9.0");
		assert.equal(manifest.Nodejs.Debug, undefined);
		assert.equal(manifest.Actions, undefined);
		assert.equal(manifest.Widgets.length, 1);
		const [widget] = manifest.Widgets;
		assert.equal(widget.UUID, uuid + ".clock");
		assert.ok((await read(manifest.CodePath)).includes(widget.UUID));
		assert.match(await read(widget.Path), /from "@elgato\/widget"/);
	} finally {
		await archive.close();
	}
});
