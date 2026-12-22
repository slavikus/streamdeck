import { Enumerable } from "@elgato/utils";
import type { WidgetMessage } from "@streamdeck/core";

import { connection } from "../connection.js";
import { deviceStore } from "../devices/store.js";
import { logger } from "../logging/index.js";
import { getManifest } from "../manifest.js";
import type { SingletonWidget } from "./singleton-widget.js";
import { widgetStore } from "./store.js";
import { type Widget, WidgetInstance } from "./widget.js";

/** Local widget registry. Registration never changes the plugin handshake or replays events. */
class WidgetService extends Enumerable<Widget> {
	/** One subscription per definition, independent of visibility. */
	readonly #handlers = new Map<string, SingletonWidget>();

	/** Observe all presentations, including those without registered handlers. */
	constructor() {
		super(widgetStore);
		connection.on("widget", (ev) => {
			this.#dispatch(ev).catch((error) => logger.error("Widget event failed", error));
		});
		connection.on("deviceDidDisconnect", ({ device }) => {
			for (const item of widgetStore.values()) {
				if (item.device.id === device) {
					item.dismiss();
				}
			}
		});
		connection.on("disconnected", () => {
			for (const item of widgetStore.values()) {
				item.dismiss();
			}
		});
	}

	/**
	 * Get the visible widget addressed by a host context.
	 * @param id Widget context.
	 * @returns The visible instance, if present.
	 */
	public getWidgetById(id: string): Widget | undefined {
		return widgetStore.get(id);
	}

	/**
	 * Subscribe a handler to future events for its manifest UUID.
	 * @param handler The singleton for this definition.
	 */
	public registerWidget(handler: SingletonWidget): void {
		const id = handler.manifestId;
		if (!id) {
			throw new Error("The widget's manifestId cannot be undefined.");
		}

		const manifest = getManifest();
		if (manifest !== null && !manifest.Widgets?.some((entry) => entry.UUID === id)) {
			throw new Error(`The widget's manifestId was not found within the manifest: ${id}`);
		}
		if (this.#handlers.has(id)) {
			throw new Error(`Widget already registered: ${id}`);
		}
		this.#handlers.set(id, handler);
	}

	/**
	 * Update visibility before notifying the subscribed handler.
	 * @param ev The original host message.
	 * @returns A promise that settles with the handler callback.
	 */
	async #dispatch(ev: WidgetMessage): Promise<void> {
		if (ev.event === "willAppear") {
			const device = deviceStore.getDeviceById(ev.device);
			if (!device) {
				throw new Error(`Failed to initialize widget; device ${ev.device} not found`);
			}
			widgetStore.get(ev.context)?.dismiss();
			widgetStore.set(ev.context, new WidgetInstance(ev.context, ev.action, device, ev.payload.widget));
		}

		const widget = widgetStore.get(ev.context);
		if (!widget || (ev.action && ev.action !== widget.manifestId) || (ev.device && ev.device !== widget.device.id)) {
			return;
		}
		if (ev.event === "willDisappear") {
			widget.dismiss();
		} else if (ev.event === "widgetLayoutDidChange") {
			widget.updateLayout(ev.payload.widget);
		}

		const handler = this.#handlers.get(widget.manifestId);
		if (!handler || ("id" in ev && ev.id !== undefined)) {
			return;
		}

		switch (ev.event) {
			case "willAppear":
				return handler.onWillAppear?.({ widget, type: ev.event, payload: ev.payload });
			case "willDisappear":
				return handler.onWillDisappear?.({ widget, type: ev.event, payload: ev.payload });
			case "widgetLayoutDidChange":
				return handler.onWidgetLayoutDidChange?.({ widget, type: ev.event, payload: ev.payload });
			case "dialDown":
				return handler.onDialDown?.({ widget, type: ev.event, payload: ev.payload });
			case "dialUp":
				return handler.onDialUp?.({ widget, type: ev.event, payload: ev.payload });
			case "dialRotate":
				return handler.onDialRotate?.({ widget, type: ev.event, payload: ev.payload });
			case "touchTap":
				return handler.onTouchTap?.({ widget, type: ev.event, payload: ev.payload });
			case "keyDown":
				return handler.onKeyDown?.({ widget, type: ev.event, payload: ev.payload });
			case "keyUp":
				return handler.onKeyUp?.({ widget, type: ev.event, payload: ev.payload });
			case "didReceiveSettings":
				return handler.onDidReceiveSettings?.({ widget, type: ev.event, payload: ev.payload });
			case "didReceiveResources":
				return handler.onDidReceiveResources?.({ widget, type: ev.event, payload: ev.payload });
			case "propertyInspectorDidAppear":
				return handler.onPropertyInspectorDidAppear?.({ widget, type: ev.event });
			case "propertyInspectorDidDisappear":
				return handler.onPropertyInspectorDidDisappear?.({ widget, type: ev.event });
			case "widgetDidLoad":
				return handler.onWidgetDidLoad?.({ widget, type: ev.event });
			case "widgetDidTerminate":
				return handler.onWidgetDidTerminate?.({ widget, type: ev.event, payload: ev.payload });
			case "sendToPlugin":
				return handler.onSendToPlugin?.({ widget, type: ev.event, payload: ev.payload, source: ev.source });
		}
	}
}

export const widgetService = new WidgetService();
export type { WidgetService };
