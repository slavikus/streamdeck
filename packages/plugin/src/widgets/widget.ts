import { randomUUID } from "node:crypto";

import type { JsonObject, JsonValue } from "@elgato/utils";
import type { PluginCommand, Resources, SetTriggerDescription, WidgetLayout, WidgetMessage } from "@streamdeck/core";

import { connection } from "../connection.js";
import type { Device } from "../devices/device.js";
import { widgetStore } from "./store.js";

/** A single visible presentation of a widget definition. */
export type Widget<T extends JsonObject = JsonObject> = Omit<WidgetInstance<T>, "dismiss" | "updateLayout">;

/** Instance implementation used by the widget service. */
export class WidgetInstance<T extends JsonObject> {
	/** Current layout snapshot. */
	#layout: WidgetLayout;
	/** Outstanding reads to cancel when the presentation ends. */
	readonly #pending = new Set<() => void>();

	/**
	 * Construct the presentation identified by a willAppear event.
	 * @param id Opaque presentation context.
	 * @param manifestId UUID of the widget definition.
	 * @param device Device hosting the presentation.
	 * @param layout Initial layout.
	 */
	constructor(
		public readonly id: string,
		public readonly manifestId: string,
		public readonly device: Device,
		layout: WidgetLayout,
	) {
		this.#layout = layout;
	}

	/** Current viewport and inputs, updated before layout callbacks. */
	public get layout(): WidgetLayout {
		return this.#layout;
	}

	/**
	 * End the presentation and cancel outstanding reads.
	 */
	public dismiss(): void {
		widgetStore.delete(this.id);
		for (const cancel of this.#pending) {
			cancel();
		}
	}

	/**
	 * Read this presentation's embedded resource map.
	 * @returns The current resource map.
	 */
	public getResources(): Promise<Resources> {
		return this.#read("getResources") as Promise<Resources>;
	}

	/**
	 * Read this presentation's settings from the host.
	 * @returns Settings corresponding to this request.
	 */
	public getSettings(): Promise<T> {
		return this.#read("getSettings") as Promise<T>;
	}

	/**
	 * Recreate the HTML view while preserving instance state.
	 * @returns A promise that resolves once the command is sent.
	 */
	public reloadWidget(): Promise<void> {
		return this.#send({ event: "reloadWidget", context: this.id });
	}

	/**
	 * Send a message to this presentation's open property inspector.
	 * @param payload Message for the inspector.
	 * @returns A promise that resolves once the command is sent.
	 */
	public sendToPropertyInspector(payload: JsonValue): Promise<void> {
		return this.#send({ event: "sendToPropertyInspector", context: this.id, payload });
	}

	/**
	 * Send a message to this presentation's HTML view.
	 * @param payload Message for the view.
	 * @returns A promise that resolves once the command is sent.
	 */
	public sendToWidget(payload: JsonValue): Promise<void> {
		return this.#send({ event: "sendToWidget", context: this.id, payload });
	}

	/**
	 * Replace this presentation's embedded resource map.
	 * @param payload Resource names and file paths.
	 * @returns A promise that resolves once the command is sent.
	 */
	public setResources(payload: Resources): Promise<void> {
		return this.#send({ event: "setResources", context: this.id, payload });
	}

	/**
	 * Replace this presentation's settings.
	 * @param payload Replacement settings.
	 * @returns A promise that resolves once the command is sent.
	 */
	public setSettings(payload: T): Promise<void> {
		return this.#send({ event: "setSettings", context: this.id, payload });
	}

	/**
	 * Set labels for all dials or one indexed dial. Omit the argument to restore the manifest.
	 * @param payload Labels and optional dial index.
	 * @returns A promise that resolves once the command is sent.
	 */
	public setTriggerDescription(payload: SetTriggerDescription["payload"] = {}): Promise<void> {
		return this.#send({ event: "setTriggerDescription", context: this.id, payload });
	}

	/**
	 * Display a temporary warning overlay.
	 * @returns A promise that resolves once the command is sent.
	 */
	public showAlert(): Promise<void> {
		return this.#send({ event: "showAlert", context: this.id });
	}

	/**
	 * Display a temporary success overlay.
	 * @returns A promise that resolves once the command is sent.
	 */
	public showOk(): Promise<void> {
		return this.#send({ event: "showOk", context: this.id });
	}

	/**
	 * Apply a new layout before dispatch.
	 * @param layout Updated layout snapshot.
	 */
	public updateLayout(layout: WidgetLayout): void {
		this.#layout = layout;
	}

	/**
	 * Guard against a stale reference after the same context is shown again.
	 * @param command Command addressed to this presentation.
	 */
	async #send(command: PluginCommand): Promise<void> {
		if (widgetStore.get(this.id) !== this) {
			throw new Error("The widget is no longer visible.");
		}
		await connection.send(command);
	}

	/**
	 * Match a host response by command, context and request ID.
	 * @param event Read command.
	 * @returns The requested settings or resources.
	 */
	#read(event: "getResources" | "getSettings"): Promise<JsonObject | Resources> {
		const id = randomUUID();
		return new Promise((resolve, reject) => {
			const finish = (): void => {
				listener.dispose();
				clearTimeout(timer);
				this.#pending.delete(cancel);
			};
			const cancel = (): void => {
				finish();
				reject(new Error("The widget is no longer visible."));
			};
			const timer = setTimeout(() => {
				finish();
				reject(new Error(`The ${event} request timed out.`));
			}, 15000);
			const listener = connection.disposableOn("widget", (ev: WidgetMessage) => {
				if (ev.context !== this.id || !("id" in ev) || ev.id !== id) {
					return;
				}

				if (event === "getSettings" && ev.event === "didReceiveSettings") {
					finish();
					resolve(ev.payload.settings);
				} else if (event === "getResources" && ev.event === "didReceiveResources") {
					finish();
					resolve(ev.payload.resources);
				}
			});
			this.#pending.add(cancel);
			this.#send({ event, context: this.id, id }).catch((error) => {
				finish();
				reject(error);
			});
		});
	}
}
