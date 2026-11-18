import type { TriggerEngine as T } from "trigger-engine/types";
import { createQueuedSequence } from "$lib/sequenceQueue";
import { devGroup, moduleWarn } from "$lib/utils";
import { MOTION_COLOR } from "./base";

const { TriggerNode } = globalThis.triggerEngine;

interface TInputs {
	target?: PositionSource;
	name: string;
	settle: number;
}
interface TOutputs {}

class EndMotionsNode extends TriggerNode<
	"out",
	TInputs,
	TOutputs
> {
	static override get type() {
		return "end-motions";
	}

	static override get category() {
		return "motion";
	}

	static override get aliases(): string[] {
		return ["endMotions", "endAllMotions", "stop", "land"];
	}

	static localize(str: string) {
		return `trigger-animations.anim-trigger.node.${this.category}.${this.type}.${str}`;
	}

	static io(key: string) {
		return {
			label: this.localize(`io.${key}.title`),
			tooltip: this.localize(`io.${key}.tooltip`),
		};
	}

	override get headerColor() {
		return this.isEvent ? "#C40000" : MOTION_COLOR;
	}

	override get icon() {
		// Uses Font Awesome Pro unicode, top right corner.
		return { unicode: "\uF28D" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			{ key: "target", type: "position", ...this.io("target") },
			{ key: "name", type: "text", ...this.io("name") },
			{ key: "settle", type: "number", ...this.io("settle"), field: { default: 500, min: 0 } },
		];
	}

	override async _execute(...args: any[]): Promise<boolean> {
		const g = devGroup(`[Execute] ${this.type}`);
		const parent = this.getContext<Sequence>("sequence");
		const sequence = createQueuedSequence(this);
		if (!sequence) {
			g.log("End Motions Node", "no Sequence in context");
			g.end();
			return this.executeNext("out");
		}

		const targetInput = await this.getInputValue("target");
		const target = targetInput?.kind === "target"
			? this.getTargetToken({ actor: targetInput.actor, token: targetInput.token })
			: targetInput?.kind === "name" ? targetInput.name : undefined;
		const name = (await this.getInputValue("name"))?.trim();
		const settle = await this.getInputValue("settle");

		// Ending every motion on the scene because a target did not resolve would be a nasty surprise.
		if (targetInput && !target) {
			moduleWarn(`[${this.type}] no token or UUID to end motions on; skipping`, targetInput);
		} else {
			sequence.thenDo(() => {
				// A local run plays on every client, so each one ends its own copy of the motion.
				const push = !(parent as { local?: boolean } | undefined)?.local;
				Sequencer.MotionManager.endMotions(target ?? null, { name: name || undefined, settle }, push);
			});
		}

		g.log("End Motions Node", { target, name, settle });
		g.end();

		return this.executeNext("out");
	}
}

export { EndMotionsNode };
