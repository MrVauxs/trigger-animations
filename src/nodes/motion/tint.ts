import type { TriggerEngine as T } from "trigger-engine/types";
import type { TrackInputs } from "./base";
import { MotionInputError, MotionTrackNode } from "./base";

interface TInputs extends TrackInputs {
	color: string;
}

class MotionTintNode extends MotionTrackNode<TInputs> {
	static override get type() {
		return "motion-tint";
	}

	static override get aliases(): string[] {
		return ["tintTo", "color", "flash", "waypoints"];
	}

	override get icon() {
		// Uses Font Awesome Pro unicode, top right corner.
		return { unicode: "\uF53F" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			this.motionInput,
			{ key: "color", type: "text", ...this.io("color"), field: { default: "#ff0000" } },
			...this.trackInputs(),
		];
	}

	protected override async apply(section: MotionSection): Promise<void> {
		const waypoints = await this.waypoints() as HEX[] | undefined;
		const options = await this.trackOptions(section, waypoints);
		if (waypoints) {
			section.tintTo(waypoints, options);
			return;
		}
		const color = (await this.getInputValue("color"))?.trim();
		if (!color)
			throw new MotionInputError(`${this.nodeName} has no Color.`);
		section.tintTo(color as HEX, options);
	}
}

export { MotionTintNode };
