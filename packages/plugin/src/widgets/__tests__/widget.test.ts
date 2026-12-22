import type { JsonObject } from "@elgato/utils";
import type { WidgetLayout, WidgetMessage } from "@streamdeck/core";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { WS } from "vitest-websocket-mock";

import { registrationInfo } from "../../__mocks__/registration.js";
import { Version } from "../../common/version.js";
import type { Widget, WidgetDialRotateEvent, WidgetWillAppearEvent } from "../../index.js";

vi.mock("../../logging/index.js");
vi.mock("../../manifest.js");

const uuid = "com.example.timer.countdown";
const action = "com.example.timer.show";
const music = "com.example.timer.music";
const device = "DEV1";
const layout: WidgetLayout = {
	target: "streamdeck.x",
	size: { width: 272, height: 272 },
	touch: { gestures: ["tap", "hold"] },
	pointer: false,
	dials: [{ index: 0, press: true, offset: 0.5, edge: "right" }],
};
const snapshot = { controller: "Widget", settings: { seconds: 5 }, resources: {} } as const;
const appearance = (context: string, id = uuid): Extract<WidgetMessage, { event: "willAppear" }> => ({
	event: "willAppear",
	action: id,
	device,
	context,
	payload: { ...snapshot, widget: layout },
});

describe("widget protocol", () => {
	let server: WS;
	let sdk: typeof import("../../index.js");
	const argv = process.argv;

	beforeEach(async () => {
		vi.resetModules();
		process.argv = [
			"-port",
			"12377",
			"-pluginUUID",
			"launch-17",
			"-registerEvent",
			"registerPlugin",
			"-info",
			JSON.stringify(registrationInfo),
		];
		server = new WS("ws://127.0.0.1:12377", { jsonProtocol: true });
		const { getManifest, getSDKVersion, getSoftwareMinimumVersion } = await import("../../manifest.js");
		vi.mocked(getSDKVersion).mockReturnValue(4);
		vi.mocked(getSoftwareMinimumVersion).mockReturnValue(new Version("9.0"));
		vi.mocked(getManifest).mockReturnValue({
			...getManifest()!,
			SDKVersion: 4,
			Software: { MinimumVersion: "9.0" },
			Nodejs: { Version: "24" },
			CodePath: "bin/plugin.js",
			Actions: [{ UUID: action, Name: "Show", Icon: "show", States: [{ Image: "show" }] }],
			Widgets: [uuid, music].map((UUID) => ({
				UUID,
				Name: "Timer",
				Icon: "icon",
				PreviewImage: "preview",
				Path: "index.html",
				Compatibility: [{}],
			})),
		});
		sdk = await import("../../index.js");
	});

	afterEach(() => {
		server.close();
		process.argv = argv;
	});

	/** Verify the sole plugin registration packet. */
	async function connect(): Promise<void> {
		await sdk.streamDeck.connect();
		await expect(server).toReceiveMessage({ event: "registerPlugin", uuid: "launch-17" });
	}

	it.each(["beforeConnect", "afterDiscovery", "afterHotPlug"])("registers locally %s", async (when) => {
		@sdk.widget({ UUID: uuid })
		class Countdown extends sdk.SingletonWidget {}
		const handler = new Countdown();
		if (when === "beforeConnect") {
			sdk.streamDeck.widgets.registerWidget(handler);
		}
		await connect();
		if (when === "afterHotPlug") {
			server.send({ event: "deviceDidConnect", device: "DEV2", deviceInfo: registrationInfo.devices[0] });
		}
		if (when !== "beforeConnect") {
			sdk.streamDeck.widgets.registerWidget(handler);
		}
		expect(() => sdk.streamDeck.widgets.registerWidget(handler)).toThrow(/already registered/);
		expect(() => sdk.streamDeck.widgets.registerWidget(new sdk.SingletonWidget())).toThrow(/undefined/);
		for (const UUID of [action, "com.example.timer.undeclared"]) {
			@sdk.widget({ UUID })
			class Undeclared extends sdk.SingletonWidget {}
			expect(() => sdk.streamDeck.widgets.registerWidget(new Undeclared())).toThrow(UUID);
		}
		expect(server.messages).toHaveLength(1);
	});

	it("switches on a hot-plugged device before the widget handler registers", async () => {
		process.argv[process.argv.length - 1] = JSON.stringify({ ...registrationInfo, devices: [] });
		await connect();
		const { streamDeck } = sdk;
		expect(streamDeck.devices.length).toBe(0);
		const deviceInfo = { name: "Hot-plugged X", type: sdk.DeviceType.StreamDeckX, size: { rows: 1, columns: 1 } };
		server.send({ event: "deviceDidConnect", device, deviceInfo });
		server.send({
			event: "willAppear",
			context: "source",
			device,
			action,
			payload: { ...snapshot, controller: "Keypad", coordinates: { column: 0, row: 0 }, isInMultiAction: false },
		});
		const source = streamDeck.actions.getActionById("source")!;
		const pending = source.switchToWidget(uuid);
		await expect(server).toReceiveMessage({
			event: "switchToWidget",
			id: expect.any(String),
			context: "source",
			payload: { uuid },
		});
		const { id } = server.messages.at(-1) as { id: string };
		server.send(appearance("a"));
		server.send({ event: "switchToWidgetResult", id, context: "source", payload: { status: "activated" } });
		await expect(pending).resolves.toEqual({ status: "activated" });

		@sdk.widget({ UUID: uuid })
		class Countdown extends sdk.SingletonWidget {
			public override onDialDown = vi.fn();
			public override onWillAppear = vi.fn();
		}
		const handler = new Countdown();
		streamDeck.widgets.registerWidget(handler);
		expect(Array.from(handler.widgets, (widget) => widget.device.id)).toEqual([device]);
		expect(handler.onWillAppear).not.toHaveBeenCalled();
		server.send({ event: "dialDown", action: uuid, context: "a", device, payload: { ...snapshot, dial: 0 } });
		expect(handler.onDialDown).toHaveBeenCalledOnce();
		expect(server.messages).toHaveLength(2); // registerPlugin and switchToWidget only
	});

	it("tracks visible instances before registration without replaying appearance or input", async () => {
		@sdk.widget({ UUID: uuid })
		class Countdown extends sdk.SingletonWidget {
			public override onDialDown = vi.fn();
			public override onDialRotate = vi.fn();
			public override onDialUp = vi.fn();
			public override onSendToPlugin = vi.fn();
			public override onWidgetLayoutDidChange = vi.fn();
			public override onWillAppear = vi.fn();
			public override onWillDisappear = vi.fn();
		}
		await connect();
		const { streamDeck } = sdk;
		const ordinary = vi.fn();
		streamDeck.actions.onWillAppear(ordinary);
		streamDeck.actions.onWillDisappear(ordinary);
		streamDeck.actions.onDialRotate(ordinary);
		const handler = new Countdown();
		const ids = (): string[] => Array.from(handler.widgets, (instance) => instance.id);
		server.send(appearance("a"));
		server.send(appearance("b"));
		server.send(appearance("c", music));
		const dial = { action: uuid, context: "a", device, payload: { ...snapshot, dial: 0 } };
		server.send({ ...dial, event: "dialDown" });
		streamDeck.widgets.registerWidget(handler);
		expect(ids()).toEqual(["a", "b"]);
		expect(handler.onWillAppear).not.toHaveBeenCalled();
		expect(handler.onDialDown).not.toHaveBeenCalled();
		server.send({ ...dial, event: "dialUp" });
		expect(handler.onDialUp).toHaveBeenCalledOnce();
		server.send({ ...dial, event: "dialRotate", payload: { ...dial.payload, ticks: -2, pressed: true } });
		expect(handler.onDialRotate).toHaveBeenCalledWith(
			expect.objectContaining({
				widget: streamDeck.widgets.getWidgetById("a"),
				payload: { ...dial.payload, ticks: -2, pressed: true },
			}),
		);
		const next = { ...layout, target: "future", dials: [] };
		server.send({ ...appearance("a"), event: "widgetLayoutDidChange", payload: { ...snapshot, widget: next } });
		expect(handler.onWidgetLayoutDidChange).toHaveBeenCalledOnce();
		expect(streamDeck.widgets.getWidgetById("a")?.layout).toEqual(next);
		expect(streamDeck.widgets.getWidgetById("b")?.layout).toEqual(layout);
		server.send({ event: "sendToPlugin", source: "widget", context: "a", payload: { ready: true } });
		expect(handler.onSendToPlugin).toHaveBeenCalledWith(
			expect.objectContaining({ source: "widget", payload: { ready: true } }),
		);
		const stale = streamDeck.widgets.getWidgetById("b")!;
		server.send({ ...appearance("b"), event: "willDisappear" });
		expect(ids()).toEqual(["a"]);
		expect(handler.onWillDisappear).toHaveBeenCalledOnce();
		server.send(appearance("b"));
		expect(ids()).toEqual(["a", "b"]);
		expect(handler.onWillAppear).toHaveBeenCalledOnce();
		await expect(stale.showOk()).rejects.toThrow(/no longer visible/);
		expect(ordinary).not.toHaveBeenCalled();
		expect(streamDeck.actions.length).toBe(0);
		expect(server.messages).toHaveLength(1);
		server.send({ event: "deviceDidDisconnect", device });
		expect(ids()).toEqual([]);
	});

	it("isolates correlated reads, changes, scoped commands and disconnects", async () => {
		@sdk.widget({ UUID: uuid })
		class Countdown extends sdk.SingletonWidget {
			public override onDidReceiveResources = vi.fn();
			public override onDidReceiveSettings = vi.fn();
		}
		const handler = new Countdown();
		sdk.streamDeck.widgets.registerWidget(handler);
		await connect();
		server.send(appearance("a"));
		server.send(appearance("b"));
		const a = sdk.streamDeck.widgets.getWidgetById("a")!;
		const b = sdk.streamDeck.widgets.getWidgetById("b")!;
		const first = a.getSettings();
		const second = a.getSettings();
		await expect(server).toReceiveMessage({ event: "getSettings", context: "a", id: expect.any(String) });
		await expect(server).toReceiveMessage({ event: "getSettings", context: "a", id: expect.any(String) });
		const [, requestA, requestB] = server.messages as [unknown, { id: string }, { id: string }];
		const reply = { event: "didReceiveSettings", context: "a", payload: { settings: { seconds: 10 } } };
		server.send({ ...reply, id: requestB.id, context: "b" });
		server.send({ ...reply, id: requestB.id, payload: { settings: { seconds: 20 } } });
		server.send({ ...reply, id: requestA.id });
		await expect(first).resolves.toEqual({ seconds: 10 });
		await expect(second).resolves.toEqual({ seconds: 20 });
		expect(handler.onDidReceiveSettings).not.toHaveBeenCalled();
		server.send(reply);
		expect(handler.onDidReceiveSettings).toHaveBeenCalledOnce();
		await b.setResources({ sound: "bell.wav" });
		await expect(server).toReceiveMessage({ event: "setResources", context: "b", payload: { sound: "bell.wav" } });
		const resources = b.getResources();
		await expect(server).toReceiveMessage({ event: "getResources", context: "b", id: expect.any(String) });
		const { id } = server.messages.at(-1) as { id: string };
		server.send({ event: "didReceiveResources", context: "b", id, payload: { resources: { sound: "bell.wav" } } });
		await expect(resources).resolves.toEqual({ sound: "bell.wav" });
		expect(handler.onDidReceiveResources).not.toHaveBeenCalled();
		const pending = a.getSettings();
		const rejected = expect(pending).rejects.toThrow(/no longer visible/);
		server.close();
		await rejected;
		expect(handler.widgets.length).toBe(0);
	});

	it.each(["Keypad", "Encoder"])("retains late registration behavior for %s", async (controller) => {
		@sdk.action({ UUID: action })
		class ShowTimer extends sdk.SingletonAction {
			public override onDialDown = vi.fn();
			public override onKeyDown = vi.fn();
			public override onWillAppear = vi.fn();
			public override onWillDisappear = vi.fn();
		}
		await connect();
		const item = {
			context: "source",
			device,
			action,
			payload: { controller, coordinates: { column: 0, row: 0 }, settings: {}, resources: {}, isInMultiAction: false },
		};
		const down = { ...item, event: controller === "Keypad" ? "keyDown" : "dialDown" };
		server.send({ ...item, event: "willAppear" });
		server.send(down);
		const handler = new ShowTimer();
		sdk.streamDeck.actions.registerAction(handler);
		expect(handler.actions.length).toBe(1);
		expect(handler.onWillAppear).not.toHaveBeenCalled();
		const callback = controller === "Keypad" ? handler.onKeyDown : handler.onDialDown;
		expect(callback).not.toHaveBeenCalled();
		server.send(down);
		expect(callback).toHaveBeenCalledOnce();
		server.send({ ...item, event: "willDisappear" });
		expect(handler.onWillDisappear).toHaveBeenCalledOnce();
		expect(handler.actions.length).toBe(0);
		expect(sdk.streamDeck.widgets.length).toBe(0);
		expect(server.messages).toHaveLength(1);
	});

	it("routes indexed trigger labels, view commands, PI messages and renderer lifecycle to one instance", async () => {
		@sdk.widget({ UUID: uuid })
		class Countdown extends sdk.SingletonWidget<{ seconds: number }> {
			public override onPropertyInspectorDidAppear = vi.fn();
			public override onSendToPlugin = vi.fn();
			public override onTouchTap = vi.fn();
			public override onWidgetDidLoad = vi.fn();
			public override onWidgetDidTerminate = vi.fn();
		}
		const handler = new Countdown();
		sdk.streamDeck.widgets.registerWidget(handler);
		await connect();
		server.send(appearance("a"));
		const widget = Array.from(handler.widgets)[0]!;
		expectTypeOf(widget.getSettings).returns.resolves.toEqualTypeOf<{ seconds: number }>();
		await widget.setSettings({ seconds: 60 });
		await widget.setTriggerDescription({ dial: 0, push: "Restart" });
		await widget.sendToWidget({ ready: true });
		await widget.sendToPropertyInspector({ playing: false });
		await widget.reloadWidget();
		await expect(server).toReceiveMessage({ event: "setSettings", context: "a", payload: { seconds: 60 } });
		await expect(server).toReceiveMessage({
			event: "setTriggerDescription",
			context: "a",
			payload: { dial: 0, push: "Restart" },
		});
		await expect(server).toReceiveMessage({ event: "sendToWidget", context: "a", payload: { ready: true } });
		await expect(server).toReceiveMessage({
			event: "sendToPropertyInspector",
			context: "a",
			payload: { playing: false },
		});
		await expect(server).toReceiveMessage({ event: "reloadWidget", context: "a" });
		server.send({ event: "propertyInspectorDidAppear", context: "a" });
		server.send({ event: "sendToPlugin", source: "propertyInspector", context: "a", payload: { playing: true } });
		server.send({ event: "widgetDidTerminate", context: "a", payload: { reason: "crash" } });
		server.send({ event: "widgetDidLoad", context: "a" });
		server.send({ event: "touchTap", context: "a", payload: { ...snapshot, hold: false, tapPos: [12, 24] } });
		expect(handler.onPropertyInspectorDidAppear).toHaveBeenCalledOnce();
		expect(handler.onSendToPlugin).toHaveBeenCalledWith(
			expect.objectContaining({ source: "propertyInspector", widget }),
		);
		expect(handler.onWidgetDidTerminate).toHaveBeenCalledWith(
			expect.objectContaining({ widget, payload: { reason: "crash" } }),
		);
		expect(handler.onWidgetDidLoad).toHaveBeenCalledOnce();
		expect(handler.onTouchTap).toHaveBeenCalledWith(
			expect.objectContaining({ widget, payload: { ...snapshot, hold: false, tapPos: [12, 24] } }),
		);
		expect(Array.from(handler.widgets)).toEqual([widget]);
	});

	it("keeps widget and ordinary action APIs separate", () => {
		expectTypeOf<WidgetDialRotateEvent>().toHaveProperty("widget").toEqualTypeOf<Widget>();
		expectTypeOf<WidgetWillAppearEvent<{ seconds: number }>["payload"]["settings"]>().toEqualTypeOf<{
			seconds: number;
		}>();
		expectTypeOf<WidgetDialRotateEvent["payload"]["controller"]>().toEqualTypeOf<"Widget">();
		expectTypeOf<Widget["getSettings"]>().returns.resolves.toEqualTypeOf<JsonObject>();
		const invalidCalls = (): void => {
			// @ts-expect-error A widget is not an action.
			sdk.streamDeck.actions.registerAction(new sdk.SingletonWidget());
			// @ts-expect-error An action is not a widget.
			sdk.streamDeck.widgets.registerWidget(new sdk.SingletonAction());
			// @ts-expect-error Widget views draw their own titles.
			sdk.streamDeck.widgets.getWidgetById("a")!.setTitle("test");
			// @ts-expect-error Widget views draw their own images.
			sdk.streamDeck.widgets.getWidgetById("a")!.setImage("test");
		};
		expectTypeOf(invalidCalls).toBeFunction();
	});
});
