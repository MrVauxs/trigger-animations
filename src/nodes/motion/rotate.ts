import type { TriggerEngine as T } from "trigger-engine/types";
import type { TrackInputs } from "./base";
import { MotionTrackNode } from "./base";

interface TInputs extends TrackInputs {
	degrees: number;
}

type TState = "rotateTo" | "rotateBy";

class MotionRotateNode extends MotionTrackNode<TInputs, TState> {
	static override get type() {
		return "motion-rotate";
	}

	static override get aliases(): string[] {
		return ["rotateTo", "rotateBy", "spin", "somersault", "waypoints"];
	}

	override get title(): string | null {
		return `${this.localize("title")} (${this.state})`;
	}

	static override get states(): string[] | null {
		return ["rotateTo", "rotateBy"];
	}

	override get icon() {
		// Uses Font Awesome Pro unicode, top right corner.
		return { unicode: "\uF2F1" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			this.motionInput,
			{ key: "degrees", type: "number", ...this.io("degrees"), state: "rotateTo", field: { default: 90 } },
			{ key: "degrees", type: "number", ...this.io("degreesBy"), state: "rotateBy", field: { default: 360 } },
			...this.trackInputs(),
		];
	}

	protected override async apply(section: MotionSection): Promise<void> {
		const waypoints = await this.waypoints() as number[] | undefined;
		const options = await this.trackOptions(section, waypoints);
		// Sequencer tells a waypoint array from a single value itself.
		const value = waypoints ?? await this.getInputValue("degrees");
		if (this.state === "rotateBy")
			section.rotateBy(value as number, options);
		else section.rotateTo(value as number, options);
	}
}

export { MotionRotateNode };
