import type { TriggerEngine as T } from "trigger-engine/types";
import { MotionInputError, MotionModifierNode } from "./base";

type Axis = "x" | "y" | "rotation" | "scale" | "alpha";

interface TInputs {
	period: number;
	waveform: "sine" | "triangle" | "square";
	duration: number;
	delay: number;
	fadeInDuration: number;
	fadeOutDuration: number;
	xAmplitude: number;
	xScaled: boolean;
	xPhase: number;
	yAmplitude: number;
	yScaled: boolean;
	yPhase: number;
	rotationAmplitude: number;
	rotationPhase: number;
	scaleAmplitude: number;
	scaleBaseline: number;
	scalePhase: number;
	alphaAmplitude: number;
	alphaBaseline: number;
	alphaPhase: number;
}

const AXES = ["x", "y", "rotation", "scale", "alpha"] as const satisfies Axis[];

class MotionOscillateNode extends MotionModifierNode<TInputs> {
	static override get type() {
		return "motion-oscillate";
	}

	static override get aliases(): string[] {
		return ["oscillate", "bob", "sway", "float", "hover", "pulse", "heartbeat", "blink"];
	}

	override get icon() {
		// Uses Font Awesome Pro unicode, top right corner.
		return { unicode: "\uF899" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			this.motionInput,
			{ key: "period", type: "number", ...this.io("period"), field: { default: 1000, min: 1 } },
			{
				key: "waveform",
				type: "text",
				...this.io("waveform"),
				field: {
					type: "select",
					default: "sine",
					options: [
						{ value: "sine", label: "Sine" },
						{ value: "triangle", label: "Triangle" },
						{ value: "square", label: "Square" },
					],
				},
			},
			{ key: "duration", type: "number", ...this.io("duration"), field: { default: 1000, min: 0 } },
			{ key: "delay", type: "number", ...this.sharedIo("delay"), field: { default: 0, min: 0 } },
			{ key: "fadeInDuration", type: "number", ...this.sharedIo("fadeInDuration"), group: "fade", field: { default: 0, min: 0 } },
			{ key: "fadeOutDuration", type: "number", ...this.sharedIo("fadeOutDuration"), group: "fade", field: { default: 0, min: 0 } },
			...this.axisInputs("x", { scaled: true }),
			...this.axisInputs("y", { scaled: true }),
			...this.axisInputs("rotation"),
			...this.axisInputs("scale", { baseline: true }),
			...this.axisInputs("alpha", { baseline: true }),
		];
	}

	static axisInputs(axis: Axis, { scaled = false, baseline = false } = {}): T.InputEntrySchemaSource[] {
		return [
			{
				key: `${axis}Amplitude`,
				type: "number",
				...this.io(`${axis}Amplitude`),
				group: axis,
				field: { default: 0, step: 0.01 },
			},
			...(scaled ? [{ key: `${axis}Scaled`, type: "boolean", ...this.io("scaled"), group: axis }] : []),
			...(baseline
				? [{ key: `${axis}Baseline`, type: "number", ...this.io("baseline"), group: axis, field: { default: 1, min: 0.01, step: 0.01 } }]
				: []),
			{ key: `${axis}Phase`, type: "number", ...this.io("phase"), group: axis, field: { default: 0 } },
		];
	}

	protected override async apply(section: MotionSection): Promise<void> {
		const axes: Partial<Record<Axis, Record<string, number>>> = {};
		for (const axis of AXES) {
			const amplitude = await this.getInputValue(`${axis}Amplitude` as const);
			if (!amplitude)
				continue;
			// Wrapped into [0, 360] because Sequencer's triangle and square waveforms misread negative phases.
			const phase = ((await this.getInputValue(`${axis}Phase` as const)) % 360 + 360) % 360;
			// Sequencer takes the phase in radians.
			const config: Record<string, number> = { phase: phase * Math.PI / 180 };
			if ((axis === "x" || axis === "y") && await this.getInputValue(`${axis}Scaled` as const))
				config.strengthScaledToObject = amplitude;
			else config.amplitude = amplitude;
			if (axis === "scale" || axis === "alpha")
				config.baseline = await this.getInputValue(`${axis}Baseline` as const);
			axes[axis] = config;
		}
		if (!Object.keys(axes).length)
			throw new MotionInputError(`${this.nodeName} needs an Amplitude on at least one axis.`);

		const duration = await this.getInputValue("duration");
		section.oscillate({
			period: await this.getInputValue("period"),
			waveform: await this.getInputValue("waveform"),
			...axes,
			// Left out at 0, so Sequencer uses its own default.
			...(duration > 0 ? { duration } : {}),
			delay: await this.getInputValue("delay"),
			fadeInDuration: await this.getInputValue("fadeInDuration"),
			fadeOutDuration: await this.getInputValue("fadeOutDuration"),
		});
	}
}

export { MotionOscillateNode };
