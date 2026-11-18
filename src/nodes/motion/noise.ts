import type { TriggerEngine as T } from "trigger-engine/types";
import { MotionModifierNode } from "./base";

interface TInputs {
	strength: Point;
	scaledToObject: boolean;
	rotationStrength: number;
	frequency: number;
	duration: number;
	directionMin: number;
	directionMax: number;
	delay: number;
	fadeInDuration: number;
	fadeOutDuration: number;
}

class MotionNoiseNode extends MotionModifierNode<TInputs> {
	static override get type() {
		return "motion-noise";
	}

	static override get aliases(): string[] {
		return ["noise", "shake", "jitter", "tremble", "shudder"];
	}

	override get icon() {
		// Uses Font Awesome Pro unicode, top right corner.
		return { unicode: "\uF0E7" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			this.motionInput,
			{ key: "strength", type: "point", ...this.io("strength"), field: { x: 6, y: 6 } },
			{ key: "scaledToObject", type: "boolean", ...this.io("scaledToObject") },
			{ key: "rotationStrength", type: "number", ...this.io("rotationStrength"), field: { default: 0, min: 0 } },
			{ key: "frequency", type: "number", ...this.io("frequency"), field: { default: 30, min: 1 } },
			{ key: "duration", type: "number", ...this.io("duration"), field: { default: 1000, min: 1 } },
			{ key: "delay", type: "number", ...this.sharedIo("delay"), field: { default: 0, min: 0 } },
			{ key: "directionMin", type: "number", ...this.io("directionMin"), group: "direction", field: { default: 0, min: 0, max: 720 } },
			{ key: "directionMax", type: "number", ...this.io("directionMax"), group: "direction", field: { default: 360, min: 0, max: 720 } },
			{ key: "fadeInDuration", type: "number", ...this.sharedIo("fadeInDuration"), group: "fade", field: { default: 0, min: 0 } },
			{ key: "fadeOutDuration", type: "number", ...this.sharedIo("fadeOutDuration"), group: "fade", field: { default: 0, min: 0 } },
		];
	}

	protected override async apply(section: MotionSection): Promise<void> {
		const strength = await this.getInputValue("strength");
		section.noise({
			[await this.getInputValue("scaledToObject") ? "strengthScaledToObject" : "strength"]: { x: strength.x, y: strength.y },
			rotationStrength: await this.getInputValue("rotationStrength"),
			frequency: await this.getInputValue("frequency"),
			// See https://github.com/fantasycalendar/FoundryVTT-Sequencer/pull/485
			duration: await this.getInputValue("duration"),
			directionMin: await this.getInputValue("directionMin"),
			directionMax: await this.getInputValue("directionMax"),
			delay: await this.getInputValue("delay"),
			fadeInDuration: await this.getInputValue("fadeInDuration"),
			fadeOutDuration: await this.getInputValue("fadeOutDuration"),
		});
	}
}

export { MotionNoiseNode };
