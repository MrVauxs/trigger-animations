import type { TriggerEngine as T } from "trigger-engine/types";
import type { TrackInputs } from "./base";
import { MotionTrackNode } from "./base";

interface TInputs extends TrackInputs {
	alpha: number;
}

type TState = "fadeTo" | "fadeBy";

class MotionFadeNode extends MotionTrackNode<TInputs, TState> {
	static override get type() {
		return "motion-fade";
	}

	static override get aliases(): string[] {
		return ["fadeTo", "fadeBy", "opacity", "alpha", "waypoints"];
	}

	override get title(): string | null {
		return `${this.localize("title")} (${this.state})`;
	}

	static override get states(): string[] | null {
		return ["fadeTo", "fadeBy"];
	}

	override get icon() {
		// Uses Font Awesome Pro unicode, top right corner.
		return { unicode: "\uF042" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			this.motionInput,
			{ key: "alpha", type: "number", ...this.io("alpha"), state: "fadeTo", field: { default: 0.5, min: 0, max: 1, step: 0.01 } },
			{ key: "alpha", type: "number", ...this.io("alphaBy"), state: "fadeBy", field: { default: -0.5, min: -1, max: 1, step: 0.01 } },
			...this.trackInputs(),
		];
	}

	protected override async apply(section: MotionSection): Promise<void> {
		const waypoints = await this.waypoints() as number[] | undefined;
		const options = await this.trackOptions(section, waypoints);
		// Sequencer tells a waypoint array from a single value itself.
		const value = waypoints ?? await this.getInputValue("alpha");
		if (this.state === "fadeBy")
			section.fadeBy(value as number, options);
		else section.fadeTo(value as number, options);
	}
}

export { MotionFadeNode };
