import type { JsonObject } from "@elgato/utils";
import type { EventIdentifier, WidgetMessage, WidgetPayloads } from "@streamdeck/core";

import type { Widget } from "./widget.js";

/** A typed callback for a single instance. Widget events expose ev.widget instead of ev.action. */
type WidgetEvent<K extends keyof WidgetPayloads, T extends JsonObject> = Omit<
	Extract<WidgetMessage<T>, EventIdentifier<K>>,
	"action" | "context" | "device" | "event" | "id"
> & {
	/** Name of the host event. */
	readonly type: K;
	/** The presentation that received the event. */
	readonly widget: Widget<T>;
};

/** Widget callback for `willAppear`. */
export type WidgetWillAppearEvent<T extends JsonObject = JsonObject> = WidgetEvent<"willAppear", T>;

/** Widget callback for `willDisappear`. */
export type WidgetWillDisappearEvent<T extends JsonObject = JsonObject> = WidgetEvent<"willDisappear", T>;

/** Widget callback for `widgetLayoutDidChange`. */
export type WidgetLayoutDidChangeEvent<T extends JsonObject = JsonObject> = WidgetEvent<"widgetLayoutDidChange", T>;

/** Widget callback for `dialDown`. */
export type WidgetDialDownEvent<T extends JsonObject = JsonObject> = WidgetEvent<"dialDown", T>;

/** Widget callback for `dialUp`. */
export type WidgetDialUpEvent<T extends JsonObject = JsonObject> = WidgetEvent<"dialUp", T>;

/** Widget callback for `dialRotate`. */
export type WidgetDialRotateEvent<T extends JsonObject = JsonObject> = WidgetEvent<"dialRotate", T>;

/** Widget callback for `touchTap`. */
export type WidgetTouchTapEvent<T extends JsonObject = JsonObject> = WidgetEvent<"touchTap", T>;

/** Widget callback for `keyDown`. */
export type WidgetKeyDownEvent<T extends JsonObject = JsonObject> = WidgetEvent<"keyDown", T>;

/** Widget callback for `keyUp`. */
export type WidgetKeyUpEvent<T extends JsonObject = JsonObject> = WidgetEvent<"keyUp", T>;

/** Widget callback for `didReceiveSettings`. */
export type WidgetDidReceiveSettingsEvent<T extends JsonObject = JsonObject> = WidgetEvent<"didReceiveSettings", T>;

/** Widget callback for `didReceiveResources`. */
export type WidgetDidReceiveResourcesEvent<T extends JsonObject = JsonObject> = WidgetEvent<"didReceiveResources", T>;

/** Widget callback for `propertyInspectorDidAppear`. */
export type WidgetPropertyInspectorDidAppearEvent<T extends JsonObject = JsonObject> = WidgetEvent<
	"propertyInspectorDidAppear",
	T
>;

/** Widget callback for `propertyInspectorDidDisappear`. */
export type WidgetPropertyInspectorDidDisappearEvent<T extends JsonObject = JsonObject> = WidgetEvent<
	"propertyInspectorDidDisappear",
	T
>;

/** Widget callback for `widgetDidLoad`. */
export type WidgetDidLoadEvent<T extends JsonObject = JsonObject> = WidgetEvent<"widgetDidLoad", T>;

/** Widget callback for `widgetDidTerminate`. */
export type WidgetDidTerminateEvent<T extends JsonObject = JsonObject> = WidgetEvent<"widgetDidTerminate", T>;

/** Widget callback for `sendToPlugin`. */
export type WidgetSendToPluginEvent<T extends JsonObject = JsonObject> = WidgetEvent<"sendToPlugin", T>;
