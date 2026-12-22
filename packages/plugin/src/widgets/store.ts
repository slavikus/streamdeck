import type { JsonObject } from "@elgato/utils";
import type { PluginEvent, WidgetMessage } from "@streamdeck/core";

import type { WidgetInstance } from "./widget.js";

/** Visible presentations, independent of which handlers have been registered. */
export const widgetStore = new Map<string, WidgetInstance<JsonObject>>();

/**
 * Select the widget channel before ordinary action dispatch. PI and resource messages
 * can omit the controller. A plugin's own message payload is never a routing hint.
 * @param message The incoming host message.
 * @returns Whether this message belongs to the widget channel.
 */
export function isWidgetMessage(message: PluginEvent | WidgetMessage): boolean {
	if (message.event === "switchToWidgetResult") {
		return false;
	}
	if (message.event === "willAppear" || message.event === "willDisappear") {
		return message.payload?.controller === "Widget";
	}
	return "context" in message && widgetStore.has(message.context);
}
