import type { TriggerEngine as T } from "trigger-engine/types";
import type { TrackInputs } from "./base";
import { MotionTrackNode } from "./base";

interface TInputs extends TrackInputs {
	scale: Point;
}

type TState = "scaleTo" | "scaleBy";

class MotionScaleNode extends MotionTrackNode<TInputs, TState> {
	static override get type() {
		return "motion-scale";
	}

	static override get aliases(): string[] {
		return ["scaleTo", "scaleBy", "grow", "shrink", "squash", "stretch", "waypoints"];
	}

	override get title(): string | null {
		return `${this.localize("title")} (${this.state})`;
	}

	static override get states(): string[] | null {
		return ["scaleTo", "scaleBy"];
	}

	override get icon() {
		// Uses Font Awesome Pro unicode, top right corner.
		return { unicode: "\uF424" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			this.motionInput,
			{ key: "scale", type: "point", ...this.io("scale"), state: "scaleTo", field: { x: 1.5, y: 1.5, step: 0.01 } },
			{ key: "scale", type: "point", ...this.io("scaleBy"), state: "scaleBy", field: { x: 0.5, y: 0.5, step: 0.01 } },
			...this.trackInputs(),
		];
	}

	protected override async apply(section: MotionSection): Promise<void> {
		const waypoints = await this.waypoints() as Vector2[] | undefined;
		const options = await this.trackOptions(section, waypoints);
		// Sequencer tells a waypoint array from a single value itself.
		const value = waypoints ?? await this.getInputValue("scale");
		if (this.state === "scaleBy")
			section.scaleBy(value as Vector2, options);
		else section.scaleTo(value as Vector2, options);
	}
}

export { MotionScaleNode };
