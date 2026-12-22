import { type SwitchToWidget, type SwitchToWidgetResponse } from "@streamdeck/core";
import { beforeAll, describe, expect, expectTypeOf, it, vi } from "vitest";

import { deviceDidConnect, dialDown, willAppear, willDisappear } from "../../__mocks__/events.js";
import { Version } from "../../common/version.js";
import { connection } from "../../connection.js";
import { Device } from "../../devices/device.js";
import { deviceStore } from "../../devices/store.js";
import { getSDKVersion, getSoftwareMinimumVersion } from "../../manifest.js";
import { DialAction } from "../dial.js";
import { KeyAction } from "../key.js";
import { SwitchToWidgetError, type SwitchToWidgetErrorCode, type SwitchToWidgetResult } from "../switch-to-widget.js";

vi.mock("../../connection.js");
vi.mock("../../logging/index.js");
vi.mock("../../manifest.js");

const uuid = "com.example.timer.countdown";

/**
 * Retrieve a switch command sent by the mocked connection.
 * @param index Send order.
 * @returns The recorded command.
 */
function request(index = 0): SwitchToWidget {
	const command = vi.mocked(connection.send).mock.calls[index]?.[0];
	if (command?.event !== "switchToWidget") {
		throw new Error("Missing switch request");
	}

	return command;
}

/**
 * Reply using the original correlation fields.
 * @param command Recorded request.
 * @param payload Simulated host response.
 */
function reply(command: SwitchToWidget, payload: SwitchToWidgetResponse["payload"]): void {
	const { id, context } = command;
	connection.emit("switchToWidgetResult", { event: "switchToWidgetResult", context, id, payload });
}

describe("switchToWidget", () => {
	beforeAll(() => {
		deviceStore.set(new Device(deviceDidConnect.device, deviceDidConnect.deviceInfo, true));
		vi.mocked(getSDKVersion).mockReturnValue(4);
		vi.mocked(getSoftwareMinimumVersion).mockReturnValue(new Version("9.0"));
	});

	it("correlates reversed replies after the initiating dial disappears", async () => {
		const payload = { ...dialDown.payload, isInMultiAction: false } as const;
		const dial = new DialAction({ ...dialDown, event: "willAppear", context: "dial", payload });
		const first = dial.switchToWidget(uuid);
		const second = new KeyAction(willAppear).switchToWidget(uuid);
		expectTypeOf(first).toEqualTypeOf<Promise<SwitchToWidgetResult>>();
		expect(request()).toEqual({ event: "switchToWidget", context: dial.id, id: expect.any(String), payload: { uuid } });
		expect(request(1).id).not.toBe(request().id);

		reply(request(1), { status: "error", code: "ambiguousRegion" });
		connection.emit("willDisappear", { ...willDisappear, context: dial.id, payload });
		reply(request(), { status: "activated" });
		await expect(second).rejects.toMatchObject({ code: "ambiguousRegion" });
		await expect(first).resolves.toEqual({ status: "activated" });
		expect(connection.listenerCount("switchToWidgetResult")).toBe(0);
	});

	it("preserves unchanged and ignores replies for other requests", async () => {
		const pending = new KeyAction(willAppear).switchToWidget(uuid);
		reply({ ...request(), id: "another" }, { status: "activated" });
		reply(request(), { status: "unchanged" });
		await expect(pending).resolves.toEqual({ status: "unchanged" });
	});

	const codes = [
		"invalidSource",
		"pageChanged",
		"unknownWidget",
		"unavailable",
		"noRegion",
		"ambiguousRegion",
		"incompatible",
		"busy",
	] as const satisfies readonly SwitchToWidgetErrorCode[];
	expectTypeOf<(typeof codes)[number]>().toEqualTypeOf<SwitchToWidgetErrorCode>();

	it.each(codes)("exposes the typed host rejection %s", async (code) => {
		const pending = new KeyAction(willAppear).switchToWidget(uuid);
		reply(request(), { status: "error", code });
		const error: unknown = await pending.catch((reason: unknown) => reason);
		expect(error).toBeInstanceOf(SwitchToWidgetError);
		if (error instanceof SwitchToWidgetError) {
			expectTypeOf(error.code).toEqualTypeOf<SwitchToWidgetErrorCode>();
			expect(error.code).toBe(code);
			expect(error.message.length).toBeGreaterThan(0);
		}
	});

	it("rejects all outstanding switches on disconnect without a host code or retry", async () => {
		const action = new KeyAction(willAppear);
		const pending = [action.switchToWidget(uuid), action.switchToWidget(uuid)];
		connection.emit("disconnected");
		for (const result of await Promise.allSettled(pending)) {
			expect(result.status).toBe("rejected");
			if (result.status === "rejected") {
				expect(result.reason).toBeInstanceOf(Error);
				expect(result.reason).not.toBeInstanceOf(SwitchToWidgetError);
				expect(result.reason).not.toHaveProperty("code");
			}
		}
		expect(connection.send).toHaveBeenCalledTimes(2);
		expect(connection.listenerCount("switchToWidgetResult")).toBe(0);
		expect(connection.listenerCount("disconnected")).toBe(0);
	});

	it("releases unanswered requests without retrying", async () => {
		vi.useFakeTimers();
		try {
			const pending = new KeyAction(willAppear).switchToWidget(uuid);
			const rejection = expect(pending).rejects.toThrow("timed out");
			await vi.advanceTimersByTimeAsync(15000);
			await rejection;
			expect(connection.send).toHaveBeenCalledTimes(1);
			expect(connection.listenerCount("switchToWidgetResult")).toBe(0);
			expect(connection.listenerCount("disconnected")).toBe(0);
		} finally {
			vi.useRealTimers();
		}
	});

	it("removes its listeners if the send fails", async () => {
		vi.mocked(connection.send).mockRejectedValueOnce(new Error("Send failed"));
		await expect(new KeyAction(willAppear).switchToWidget(uuid)).rejects.toThrow("Send failed");
		expect(connection.listenerCount("switchToWidgetResult")).toBe(0);
		expect(connection.listenerCount("disconnected")).toBe(0);
	});
});
