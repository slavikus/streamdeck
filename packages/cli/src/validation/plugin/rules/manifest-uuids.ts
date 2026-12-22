import { colorize } from "../../../common/stdout";
import { rule } from "../../rule";
import { type PluginContext } from "../plugin";

/**
 * Validates the unique identifiers within the manifest, ensuring the `UUID` matches the parent directory, and action and widget identifiers do not collide.
 */
export const manifestUuids = rule<PluginContext>(async function (plugin: PluginContext) {
	const { value: manifest } = plugin.manifest;

	// When the directory name is a valid identifier, check it matches the identifier in the manifest.
	if (plugin.hasValidId && manifest.UUID?.value !== undefined && plugin.id !== manifest.UUID.value) {
		this.addError(plugin.manifest.path, "must match parent directory name", {
			location: manifest.UUID.location,
			suggestion: `Expected: ${plugin.id}`,
		});
	}

	const uuids = new Set<string>();
	for (const collection of ["Actions", "Widgets"] as const) {
		const definitions = manifest[collection];
		if (!Array.isArray(definitions)) {
			continue;
		}

		for (const { UUID: uuid } of definitions) {
			if (typeof uuid?.value !== "string") {
				continue;
			}

			if (uuids.has(uuid.value)) {
				this.addError(plugin.manifest.path, "must be unique across actions and widgets", uuid);
			}
			uuids.add(uuid.value);

			if (plugin.hasValidId && !uuid.value.startsWith(`${plugin.id}.`)) {
				if (collection === "Widgets") {
					this.addError(plugin.manifest.path, `must be prefixed with ${colorize(plugin.id)}`, uuid);
				} else {
					this.addWarning(plugin.manifest.path, `should be prefixed with ${colorize(plugin.id)}`, uuid);
				}
			}
		}
	}
});
