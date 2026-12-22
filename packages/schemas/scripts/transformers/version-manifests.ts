import { type JSONSchema7 } from "json-schema";

/**
 * Versions the manifest JSON schema.
 * @param schema Schema source.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function versionManifests(schema: any): void {
	const { ActionManifest: manifest, Manifest, WidgetCompatibility } = schema.definitions;

	// Select the package format first. Widget packages have an open-ended app
	// minimum, while the action schemas describe specific historical releases.
	const widget = Manifest.anyOf.find((entry: JSONSchema7) => entry.properties?.Widgets);
	if (!widget) {
		throw new TypeError("Widget manifest definition not found");
	}

	schema.definitions.Manifest = {
		type: "object",
		if: { required: ["Widgets"] },
		then: widget,
		else: { $ref: "#/definitions/ActionManifest" },
	};

	// Widget assets and entry points must stay inside the package. Reject
	// remote URLs, drive letters and nested parent segments before packing.
	for (const definition of [widget, schema.definitions.Widget]) {
		for (const property of Object.values<JSONSchema7>(definition.properties)) {
			if ("filePath" in property && property.pattern) {
				property.pattern = "^(?!.*:)(?!.*[\\\\/]\\.\\.(?:[\\\\/]|$))(?=.)" + property.pattern.slice(1);
			}
		}
	}

	// Model keys are meaningful only within one family.
	WidgetCompatibility.dependencies = {
		Models: { required: ["Targets"], properties: { Targets: { maxItems: 1 } } },
	};

	// When there is only a single structure, our job here is done.
	if (manifest.anyOf === undefined) {
		return;
	}

	// Verify there are no properties already defined on the main definition.
	if (manifest.properties) {
		throw new TypeError("Cannot version Manifest, the root definition contains properties");
	}

	// Keep track of the supported versions, and set the `allOf` value to default.
	const versions = new Set<string>();
	manifest.allOf = [];

	// Iterate over the manifest version references.
	for (const manifestVersionDefinition of manifest.anyOf) {
		// Get the minimum versions the manifest version supports.
		const {
			properties: {
				Software: {
					properties: { MinimumVersion },
				},
			},
		} = manifestVersionDefinition;

		// Add each of the conditional statements for the versions.
		for (const version of MinimumVersion.enum || [MinimumVersion.const]) {
			if (versions.has(version)) {
				throw new Error(`Duplicate version found: ${version}`);
			}

			versions.add(version);
			manifest.allOf.push({
				if: getMinimumVersionSchema(version),
				then: manifestVersionDefinition,
			});
		}
	}

	// The version conditions replace the original union.
	delete manifest.anyOf;
	schema.definitions.ActionManifest = {
		...manifest,
		...getMinimumVersionSchema(versions),
	};
}

/**
 * Gets a JSON schema that represents an object of structure `Software.MinimumVersion`.
 * @param version Version, or versions, that the `Software.MinimumVersion` can be.
 * @returns The JSON schema.
 */
function getMinimumVersionSchema(version: Set<string> | string): JSONSchema7 {
	return {
		type: "object",
		properties: {
			Software: {
				type: "object",
				description: "Determines the Stream Deck software requirements for this plugin.",
				properties: {
					MinimumVersion: {
						type: "string",
						description: "Minimum version of the Stream Deck application required for this plugin to run.",
						const: version instanceof Set ? undefined : version,
						enum: version instanceof Set ? Array.from(version) : undefined,
					},
				},
				required: ["MinimumVersion"],
			},
		},
		required: ["Software"],
	};
}
