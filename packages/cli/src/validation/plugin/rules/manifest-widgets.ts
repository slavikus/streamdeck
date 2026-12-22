import { rule } from "../../rule";
import type { PluginContext } from "../plugin";

// Hints for authors only. New host surfaces can match without an SDK update.
const knownTargets = new Map<string, string[]>([
	["streamdeck.x", ["x"]],
	["streamdeck.plus", ["original", "mk2"]],
	["streamdeck.plus-xl", ["original", "rev2"]],
	["streamdeck.galleon-100-sd", ["1g", "2g"]],
	["streamdeck.virtual-grid", []],
	["icue.keyboard-lcd", ["vanguard-96", "vanguard-pro-96"]],
	["icue.xeneon-edge", ["xeneon-edge"]],
]);

/** Check relationships between values that JSON Schema draft 7 cannot compare. */
export const widgetCompatibility = rule<PluginContext>(function ({ manifest }) {
	const widgets = manifest.value.Widgets;
	if (!Array.isArray(widgets)) {
		return;
	}

	for (const widget of widgets) {
		if (!Array.isArray(widget.Compatibility)) {
			continue;
		}

		for (const { MinimumSize: min, MaximumSize: max, AspectRatio: ratio, Targets, Models } of widget.Compatibility) {
			if (Array.isArray(Targets)) {
				for (const target of Targets) {
					if (target.value && !knownTargets.has(target.value)) {
						this.addWarning(manifest.path, "unrecognized widget target, check its spelling", target);
					}
				}

				const known = Targets[0]?.value && knownTargets.get(Targets[0].value);
				if (known && Array.isArray(Models)) {
					for (const model of Models) {
						if (model.value && !known.includes(model.value)) {
							this.addWarning(manifest.path, "unrecognized widget model for this target", model);
						}
					}
				}
			}

			for (const index of [0, 1]) {
				const lower = min?.[index];
				const upper = max?.[index];
				if (lower && upper && lower.value > upper.value) {
					this.addError(manifest.path, "must be at least the corresponding minimum size", upper);
				}
			}

			if (ratio?.[0] && ratio[1] && ratio[0].value > ratio[1].value) {
				this.addError(manifest.path, "must be at least the minimum aspect ratio", ratio[1]);
			}
		}
	}
});
