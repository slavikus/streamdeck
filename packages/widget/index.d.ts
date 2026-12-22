/*!
 * @elgato/widget: types of the helper library Stream Deck ships for widget pages (streamdeck-widget.js).
 *
 * (c) 2026, Corsair Memory, Inc. All Rights Reserved.
 */

declare module "@elgato/widget" {
	export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
	export type JsonObject = { [key: string]: JsonValue };
	export type Resources = Record<string, string>;

	export type DialEdge = "top" | "right" | "bottom" | "left";

	/** one physical dial next to the widget area, as the user sees it */
	export interface Dial {
		/** index in the events: left to right, or top to bottom */
		index: number;
		/** the dial is also a button (dialDown / dialUp) */
		press: boolean;
		/** the side of the area the dial sits on */
		edge: DialEdge;
		/** 0–1 along that edge */
		offset: number;
	}

	/** the widget area and the input around it; widgets adapt to it */
	export interface Layout {
		target: string;
		model?: string;
		pointer: boolean;
		/** virtual grid only, in columns and rows */
		span?: [number, number];
		/** upright viewport in CSS pixels */
		size: { width: number; height: number };
		/** null when the area has no touch sensor; flicks stay page navigation and are never listed */
		touch: { gestures: ("tap" | "hold")[] } | null;
		/** [] when there are none */
		dials: Dial[];
	}

	export interface Info<Settings extends JsonObject = JsonObject> {
		application: JsonObject;
		plugin: { uuid: string; version: string };
		device: { id: string; type: number; name: string };
		action: string;
		context: string;
		widget: Layout;
		language: string;
		colors: { [key: string]: string };
		settings: Settings;
	}

	export interface AppearEvent<Settings extends JsonObject = JsonObject> {
		settings: Settings;
		layout: Layout;
	}

	export interface DialRotateEvent {
		dial: number;
		/** positive: clockwise */
		ticks: number;
		/** the dial is held down while it turns */
		pressed: boolean;
	}

	export interface DialDownEvent {
		dial: number;
	}

	export interface DialUpEvent {
		dial: number;
		/** ms since the dial's dialDown; the app synthesizes no long press */
		duration: number;
	}

	export interface TouchTapEvent {
		/** CSS pixels of the widget, upright */
		x: number;
		y: number;
		hold: boolean;
	}

	export interface MessageMeta {
		source: "plugin" | "propertyInspector";
	}

	export interface TriggerDescriptions {
		rotate?: string;
		push?: string;
		touch?: string;
		longTouch?: string;
	}

	/** a protocol message as the bridge delivers it */
	export interface RawMessage {
		event: string;
		action?: string;
		context?: string;
		device?: string;
		id?: string;
		source?: string;
		payload?: JsonValue;
	}

	/** removes the handler */
	export type Unsubscribe = () => void;

	export interface StreamDeckWidget<Settings extends JsonObject = JsonObject, GlobalSettings extends JsonObject = JsonObject> {
		readonly info: Info<Settings>;
		readonly layout: Layout;
		readonly settings: Settings;
		readonly globalSettings: GlobalSettings | undefined;
		readonly visible: boolean;
		readonly propertyInspectorVisible: boolean;

		/** also called on the next microtask if the view already appeared */
		onWillAppear(handler: (event: AppearEvent<Settings>) => void): Unsubscribe;
		onWillDisappear(handler: (event: AppearEvent<Settings>) => void): Unsubscribe;
		onLayoutChange(handler: (layout: Layout) => void): Unsubscribe;
		onDialRotate(handler: (event: DialRotateEvent) => void): Unsubscribe;
		onDialDown(handler: (event: DialDownEvent) => void): Unsubscribe;
		onDialUp(handler: (event: DialUpEvent) => void): Unsubscribe;
		onTouchTap(handler: (event: TouchTapEvent) => void): Unsubscribe;
		onDidReceiveSettings(handler: (settings: Settings) => void): Unsubscribe;
		onDidReceiveResources(handler: (resources: Resources) => void): Unsubscribe;
		onDidReceiveGlobalSettings(handler: (settings: GlobalSettings) => void): Unsubscribe;
		onMessage<Payload extends JsonValue = JsonValue>(handler: (payload: Payload, meta: MessageMeta) => void): Unsubscribe;
		onPropertyInspectorDidAppear(handler: () => void): Unsubscribe;
		onPropertyInspectorDidDisappear(handler: () => void): Unsubscribe;
		onSystemDidWakeUp(handler: () => void): Unsubscribe;
		on(event: string, handler: (message: RawMessage) => void): Unsubscribe;

		setSettings(settings: Settings): void;
		/** rejects after 5 s without an answer, for example while the view is hidden */
		getSettings(): Promise<Settings>;
		setResources(resources: Resources): void;
		getResources(): Promise<Resources>;
		setGlobalSettings(settings: GlobalSettings): void;
		getGlobalSettings(): Promise<GlobalSettings>;

		sendToPlugin(payload?: JsonValue): void;
		sendToPropertyInspector(payload?: JsonValue): void;

		showOk(): void;
		showAlert(): void;
		openUrl(url: string): void;
		log(message: string): void;

		/** no arguments: back to the manifest; a dial without descriptions: that dial shows none */
		setTriggerDescription(descriptions?: TriggerDescriptions | null, dial?: number): void;
	}

	export const version: string;
	export const streamDeck: StreamDeckWidget;
	export default streamDeck;
}
