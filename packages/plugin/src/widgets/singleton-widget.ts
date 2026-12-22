import { Enumerable, type JsonObject } from "@elgato/utils";

import type { Constructor } from "../common/utils.js";
import type * as events from "./events.js";
import { widgetStore } from "./store.js";
import type { Widget } from "./widget.js";

/** Widget identity as declared in the manifest. */
type WidgetDefinition = Pick<NonNullable<import("@streamdeck/core").Manifest["Widgets"]>[number], "UUID">;

/**
 * Binds a handler class to one entry in the manifest's Widgets collection.
 * @param definition The definition to register.
 * @returns The widget class decorator.
 */
export function widget(definition: WidgetDefinition) {
	const { UUID } = definition;
	// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
	return function <T extends Constructor<SingletonWidget>>(target: T) {
		return class extends target {
			/** The decorated widget UUID. */
			public override readonly manifestId: string | undefined = UUID;
		};
	};
}

/** One handler for every visible instance of a widget definition. */
export class SingletonWidget<T extends JsonObject = JsonObject> {
	/** Widget UUID declared in the manifest. */
	public readonly manifestId: string | undefined;

	/** All currently visible instances, including those shown before registration. */
	public get widgets(): Enumerable<Widget<T>> {
		return new Enumerable<Widget>(widgetStore).filter((item) => item.manifestId === this.manifestId) as Enumerable<
			Widget<T>
		>;
	}

	/** Called when the host sends `willAppear` for this definition. */
	public onWillAppear?(ev: events.WidgetWillAppearEvent<T>): Promise<void> | void;

	/** Called when the host sends `willDisappear` for this definition. */
	public onWillDisappear?(ev: events.WidgetWillDisappearEvent<T>): Promise<void> | void;

	/** Called when the host sends `widgetLayoutDidChange` for this definition. */
	public onWidgetLayoutDidChange?(ev: events.WidgetLayoutDidChangeEvent<T>): Promise<void> | void;

	/** Called when the host sends `dialDown` for this definition. */
	public onDialDown?(ev: events.WidgetDialDownEvent<T>): Promise<void> | void;

	/** Called when the host sends `dialUp` for this definition. */
	public onDialUp?(ev: events.WidgetDialUpEvent<T>): Promise<void> | void;

	/** Called when the host sends `dialRotate` for this definition. */
	public onDialRotate?(ev: events.WidgetDialRotateEvent<T>): Promise<void> | void;

	/** Called when the host sends `touchTap` for this definition. */
	public onTouchTap?(ev: events.WidgetTouchTapEvent<T>): Promise<void> | void;

	/** Called when the host sends `keyDown` for this definition. */
	public onKeyDown?(ev: events.WidgetKeyDownEvent<T>): Promise<void> | void;

	/** Called when the host sends `keyUp` for this definition. */
	public onKeyUp?(ev: events.WidgetKeyUpEvent<T>): Promise<void> | void;

	/** Called when the host sends `didReceiveSettings` for this definition. */
	public onDidReceiveSettings?(ev: events.WidgetDidReceiveSettingsEvent<T>): Promise<void> | void;

	/** Called when the host sends `didReceiveResources` for this definition. */
	public onDidReceiveResources?(ev: events.WidgetDidReceiveResourcesEvent<T>): Promise<void> | void;

	/** Called when the host sends `propertyInspectorDidAppear` for this definition. */
	public onPropertyInspectorDidAppear?(ev: events.WidgetPropertyInspectorDidAppearEvent<T>): Promise<void> | void;

	/** Called when the host sends `propertyInspectorDidDisappear` for this definition. */
	public onPropertyInspectorDidDisappear?(ev: events.WidgetPropertyInspectorDidDisappearEvent<T>): Promise<void> | void;

	/** Called when the host sends `widgetDidLoad` for this definition. */
	public onWidgetDidLoad?(ev: events.WidgetDidLoadEvent<T>): Promise<void> | void;

	/** Called when the host sends `widgetDidTerminate` for this definition. */
	public onWidgetDidTerminate?(ev: events.WidgetDidTerminateEvent<T>): Promise<void> | void;

	/** Called when the host sends `sendToPlugin` for this definition. */
	public onSendToPlugin?(ev: events.WidgetSendToPluginEvent<T>): Promise<void> | void;
}
