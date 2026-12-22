import { randomUUID } from "node:crypto";

import { withResolvers } from "@elgato/utils";
import type { SwitchToWidgetErrorCode, SwitchToWidgetResult } from "@streamdeck/core";

import { connection } from "../connection.js";
import { requiresSDKVersion, requiresVersion } from "../validation.js";

export type { SwitchToWidgetErrorCode, SwitchToWidgetResult };

const messages: Record<SwitchToWidgetErrorCode, string> = {
	invalidSource: "The action is no longer active on this page.",
	pageChanged: "The displayed page changed before the switch completed.",
	unknownWidget: "The plugin does not declare this widget.",
	unavailable: "The widget is unavailable.",
	noRegion: "No eligible widget region exists on this page.",
	ambiguousRegion: "More than one region fits. Link the action to a region in the editor.",
	incompatible: "The selected surface does not support this widget.",
	busy: "Another switch is in progress in this region.",
};

/** A host rejection. Transport failures are reported separately as ordinary errors. */
export class SwitchToWidgetError extends Error {
	/**
	 * Initializes the error with the rejection code returned by Stream Deck.
	 * @param code Host rejection code.
	 */
	constructor(public readonly code: SwitchToWidgetErrorCode) {
		super(messages[code]);
		this.name = "SwitchToWidgetError";
	}
}

/**
 * Sends a single request. A dial may disappear before the host replies, so listen on the connection.
 * @param context Live action context.
 * @param uuid Widget definition UUID.
 * @returns The committed result.
 */
export async function switchToWidget(context: string, uuid: string): Promise<SwitchToWidgetResult> {
	requiresSDKVersion(4, "switchToWidget");
	requiresVersion(9, connection.version, "switchToWidget");

	const id = randomUUID();
	const { promise, resolve, reject } = withResolvers<SwitchToWidgetResult>();
	const response = connection.disposableOn("switchToWidgetResult", (ev) => {
		if (ev.id !== id) {
			return;
		}

		const payload = ev.payload;
		if (payload?.status === "activated" || payload?.status === "unchanged") {
			resolve({ status: payload.status });
		} else if (payload?.status === "error" && Object.hasOwn(messages, payload.code)) {
			reject(new SwitchToWidgetError(payload.code));
		} else {
			reject(new Error("Invalid switchToWidgetResult received from Stream Deck."));
		}
	});
	const timer = setTimeout(() => reject(new Error("The switchToWidget request timed out.")), 15000);
	const disconnected = connection.disposableOn("disconnected", () => {
		reject(new Error("Stream Deck disconnected before replying to switchToWidget."));
	});

	try {
		void connection.send({ event: "switchToWidget", context, id, payload: { uuid } }).catch(reject);
		return await promise;
	} finally {
		clearTimeout(timer);
		response.dispose();
		disconnected.dispose();
	}
}
