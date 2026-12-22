import type { JsonObject, JsonValue } from "@elgato/utils";

import type { Resources } from "../resources.js";
import type { ActionEventMessage } from "./action.js";

/** Geometry and inputs of one widget surface in upright CSS pixels. */
export type WidgetLayout = {
	/** Open-ended surface family, for example "streamdeck.x". */
	readonly target: string;
	/** Revision or variant within that family, when known. */
	readonly model?: string;
	/** Allocated viewport after applying orientation and span. */
	readonly size: {
		/** Width in CSS pixels. */
		readonly width: number;
		/** Height in CSS pixels. */
		readonly height: number;
	};
	/** Physical touch input, or null on non-touch surfaces. */
	readonly touch: {
		/** Gestures exposed to the widget. */
		readonly gestures: readonly ("hold" | "tap")[];
	} | null;
	/** Whether the surface supports a pointing device. */
	readonly pointer: boolean;
	/** Rectangle occupied on a virtual grid. */
	readonly span?: readonly [columns: number, rows: number];
	/** Dials owned by this presentation. */
	readonly dials: readonly {
		/** Zero-based index used in dial events. */
		readonly index: number;
		/** Edge relative to the viewer. */
		readonly edge: "bottom" | "left" | "right" | "top";
		/** Fraction along the edge, measured from the left or top. */
		readonly offset: number;
		/** Whether this dial can also be pressed. */
		readonly press: boolean;
	}[];
};

/** Instance snapshot included with input and presentation events. */
export type WidgetPayload<T extends JsonObject = JsonObject> = {
	/** Internal routing discriminator. */
	readonly controller: "Widget";
	/** Current settings for this context. */
	readonly settings: T;
	/** Embedded files belonging to this context. */
	readonly resources: Resources;
};

/** Complete presentation snapshot. */
type Presentation<T extends JsonObject> = WidgetPayload<T> & {
	/** Current geometry and input capabilities. */
	readonly widget: WidgetLayout;
};

/** Indexed dial interaction. */
type Dial<T extends JsonObject> = WidgetPayload<T> & {
	/** Index into the widget's current dial list. */
	readonly dial: number;
};

/** Raw widget event payloads, kept separate from ordinary action controller types. */
export type WidgetPayloads<T extends JsonObject = JsonObject> = {
	/** The presentation became visible. */
	willAppear: Presentation<T>;
	/** The presentation ended. */
	willDisappear: Presentation<T>;
	/** Viewport or controls changed in place. */
	widgetLayoutDidChange: Presentation<T>;
	/** A dial was pressed. */
	dialDown: Dial<T>;
	/** A dial was released. */
	dialUp: Dial<T>;
	/** A dial was rotated. */
	dialRotate: Dial<T> & {
		/** Signed number of detents. */
		readonly ticks: number;
		/** Whether the user rotated while holding the dial. */
		readonly pressed: boolean;
	};
	/** Physical touch or virtual pointer activation. */
	touchTap: WidgetPayload<T> & {
		/** Coordinates relative to the widget viewport. */
		readonly tapPos: [x: number, y: number];
		/** Whether this was a long touch. */
		readonly hold: boolean;
	};
	/** A directly assigned key was pressed. */
	keyDown: WidgetPayload<T>;
	/** A directly assigned key was released. */
	keyUp: WidgetPayload<T>;
	/** Settings changed or were requested. */
	didReceiveSettings: Pick<WidgetPayload<T>, "settings">;
	/** Resources changed or were requested. */
	didReceiveResources: Pick<WidgetPayload<T>, "resources">;
	/** The renderer is ready for a fresh snapshot. */
	widgetDidLoad: undefined;
	/** The renderer stopped. */
	widgetDidTerminate: {
		/** Host-reported termination reason. */
		readonly reason: string;
	};
	/** The inspector opened for this presentation. */
	propertyInspectorDidAppear: undefined;
	/** The inspector closed for this presentation. */
	propertyInspectorDidDisappear: undefined;
	/** Direct message from the view or inspector. */
	sendToPlugin: JsonValue;
};

/** Host-assigned message origin. */
type WidgetMessageOrigin = {
	/** Sender that initiated the direct message. */
	readonly source: "propertyInspector" | "widget";
};

/** Correlation metadata for a settings or resources read. */
type WidgetReply = {
	/** Omitted on unsolicited changes. */
	readonly id?: string;
};

/** Wire messages delivered to the plugin for one widget context. */
export type WidgetMessage<T extends JsonObject = JsonObject> = {
	[K in keyof WidgetPayloads]: (K extends "didReceiveResources" | "didReceiveSettings" ? WidgetReply : unknown) &
		(K extends "sendToPlugin" ? WidgetMessageOrigin : unknown) &
		(WidgetPayloads<T>[K] extends undefined
			? Omit<ActionEventMessage<K, undefined>, "payload">
			: ActionEventMessage<K, WidgetPayloads<T>[K]>);
}[keyof WidgetPayloads];
