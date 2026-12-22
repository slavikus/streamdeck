/** The host has committed the selection or the widget was already active. */
export type SwitchToWidgetResult = {
	/** Whether the host changed the presentation. */
	status: "activated" | "unchanged";
};

/** Reasons the host can reject a switch without disturbing the current presentation. */
export type SwitchToWidgetErrorCode =
	| "ambiguousRegion"
	| "busy"
	| "incompatible"
	| "invalidSource"
	| "noRegion"
	| "pageChanged"
	| "unavailable"
	| "unknownWidget";

/** The request ID remains valid even when the source action yields its controls. */
export type SwitchToWidgetResponse = {
	/** Host response to switchToWidget. */
	readonly event: "switchToWidgetResult";
	/** Correlation ID supplied by the backend. */
	readonly id: string;
	/** Original source action context. */
	readonly context: string;
	/** Selection result or rejection reason. */
	readonly payload:
		| SwitchToWidgetResult
		| {
				/** The current presentation was left intact. */
				status: "error";
				/** Machine-readable host rejection. */
				code: SwitchToWidgetErrorCode;
		  };
};
