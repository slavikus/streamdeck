import type { Action, ActionManifest, Nodejs, TriggerDescriptions } from "./latest.js";

/** SDK 4 widget packages use one Node.js backend for the entire plugin. */
export type WidgetManifest = Omit<
	ActionManifest,
	"Actions" | "CodePath" | "CodePathMac" | "CodePathWin" | "Nodejs" | "SDKVersion" | "Software"
> & {
	/** Ordinary keys and dials supplied by the same backend. */
	Actions?: Action[];
	/**
	 * Packaged Node.js entry point.
	 * @filePath
	 * { extensions: [".js", ".cjs", ".mjs"], includeExtension: true }
	 */
	CodePath: string;
	/**
	 * Optional macOS entry point.
	 * @filePath
	 * { extensions: [".js", ".cjs", ".mjs"], includeExtension: true }
	 */
	CodePathMac?: string;
	/**
	 * Optional Windows entry point.
	 * @filePath
	 * { extensions: [".js", ".cjs", ".mjs"], includeExtension: true }
	 */
	CodePathWin?: string;
	/** Node.js runtime shared by the package. */
	Nodejs: Nodejs;
	/** Contract used by all definitions in this package. */
	SDKVersion: 4;
	/** The app must support SDK 4. */
	Software: {
		/** @pattern ^(?:9|[1-9][0-9]+)\.[0-9]+(?:\.[0-9]+){0,2}$ */
		MinimumVersion: string;
	};
	/** @minItems 1 */
	Widgets: Widget[];
};

/** A view presented on a supported physical screen or desktop grid region. */
export type Widget = {
	/** @pattern ^([a-z0-9-]+)(\.[a-z0-9-]+)+$ */
	UUID: string;
	/** @minLength 1 */
	Name: string;
	/**
	 * Extensionless icon path in the actions list.
	 * @filePath
	 * { extensions: [".svg", ".png"], includeExtension: false }
	 */
	Icon: string;
	/**
	 * Local HTML entry point for the widget view.
	 * @filePath
	 * { extensions: [".htm", ".html"], includeExtension: true }
	 */
	Path: string;
	/**
	 * Extensionless placement and loading image.
	 * @filePath
	 * { extensions: [".svg", ".png"], includeExtension: false }
	 */
	PreviewImage: string;
	/**
	 * Optional HTML settings page.
	 * @filePath
	 * { extensions: [".htm", ".html"], includeExtension: true }
	 */
	PropertyInspectorPath?: string;
	/** @minItems 1 */
	Compatibility: WidgetCompatibility[];
	/** Help text for the actions list. */
	Tooltip?: string;
	/** Maximum requested frames per second. Defaults to 30. */
	MaxFrameRate?: PositiveInteger;
	/** Allow alpha in the rendered background. */
	Transparent?: boolean;
	/** Synthesize DOM pointer and mouse events on a tap. */
	PointerEvents?: boolean;
	/** Shared input labels or one object per dial. */
	TriggerDescription?: TriggerDescriptions | TriggerDescriptions[];
};

/**
 * Match every constraint in one alternative. An omitted family or model is unrestricted.
 */
export type WidgetCompatibility = {
	/** Inclusive minimum width and height in upright CSS pixels. */
	MinimumSize?: [PositiveInteger, PositiveInteger];
	/** Inclusive maximum width and height in upright CSS pixels. */
	MaximumSize?: [PositiveInteger, PositiveInteger];
	/** Inclusive bounds on width divided by height. */
	AspectRatio?: [PositiveNumber, PositiveNumber];
	/** Minimum capabilities for this alternative. */
	Requires?: {
		/** Minimum number of rotary inputs. */
		Dials?: NonnegativeInteger;
		/** Minimum number of pressable rotary inputs. */
		PushDials?: NonnegativeInteger;
		/** Require a physical touch sensor. */
		Touch?: boolean;
		/** Require a pointing device. */
		Pointer?: boolean;
		/**
		 * @minItems 1
		 * @uniqueItems
		 */
		Gestures?: ("hold" | "tap")[];
	};
	/**
	 * @minItems 1
	 * @uniqueItems
	 */
	Spans?: [PositiveInteger, PositiveInteger][];
	/**
	 * @minItems 1
	 * @uniqueItems
	 */
	Targets?: Identifier[];
	/**
	 * @minItems 1
	 * @uniqueItems
	 */
	Models?: Identifier[];
};

/** @minLength 1 */
type Identifier = string;

/**
 * @asType integer
 * @minimum 1
 */
type PositiveInteger = number;

/**
 * @asType integer
 * @minimum 0
 */
type NonnegativeInteger = number;

/** @exclusiveMinimum 0 */
type PositiveNumber = number;
