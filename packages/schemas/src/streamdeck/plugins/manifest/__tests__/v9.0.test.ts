import { validateStreamDeckPluginManifest } from "@tests";
import { describe, expect, test } from "vitest";

import type { WidgetManifest } from "../v9.0.js";

describe("SDK 4 widget manifest", () => {
	const validate = (patch: object): ReturnType<typeof validateStreamDeckPluginManifest> =>
		validateStreamDeckPluginManifest<WidgetManifest>("v9.0.json", (manifest) => Object.assign(manifest, patch));

	test("clock needs no Actions collection", () => {
		expect(validate({})).toHaveLength(0);
		expect(validate({ Software: { MinimumVersion: "10.0" } })).toHaveLength(0);
	});

	test.each([
		{ SDKVersion: 3 },
		{ Software: { MinimumVersion: "8.9" } },
		{ Widgets: [] },
		{ Nodejs: { Version: "999" } },
		{ CodePath: "index.html" },
	])("rejects invalid package %j", (patch) => {
		expect(validate(patch).length).toBeGreaterThan(0);
	});

	test.each([
		{ Controllers: ["Widget"] },
		{ Widget: {} },
		{ MaxFrameRate: 0.5 },
		{ Path: "../external.html" },
		{ Path: "pages/../../external.html" },
		{ Path: "https://example.com/view.html" },
		{ Icon: "" },
		{ Compatibility: [] },
		{ Compatibility: [{ Targets: ["a", "b"], Models: ["x"] }] },
		{ Compatibility: [{ Models: ["x"] }] },
		{ Compatibility: [{ Requires: { Gestures: ["swipe"] } }] },
		{ Compatibility: [{ Requires: { Dials: -1 } }] },
		{ Compatibility: [{ Requires: { Haptics: true } }] },
		{ Compatibility: [{ Spans: [[0, 1]] }] },
	])("rejects invalid widget %j", (patch) => {
		const errors = validateStreamDeckPluginManifest<WidgetManifest>("v9.0.json", (manifest) => {
			Object.assign(manifest.Widgets[0]!, patch);
		});
		expect(errors.length).toBeGreaterThan(0);
	});
});
