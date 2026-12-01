import type { TriggerEngine as T } from "trigger-engine/types";
import { abortQueuedSection, createQueuedSequence } from "$lib/sequenceQueue";
import { devGroup, moduleWarn } from "$lib/utils";
import { MOTION_COLOR } from "./base";

const { TriggerNode } = globalThis.triggerEngine;

type Persist = "" | "persist" | "untilUpdate";

interface TInputs {
	target?: PositionSource;
	item?: Item;
	name?: string;
	persist: Persist;
	zIndex: number;
}
interface TOutputs {
	motion?: MotionSection;
}

class MotionNode extends TriggerNode<
	"out",
	TInputs,
	TOutputs
> {
	static override get type() {
		return "motion";
	}

	static override get category() {
		return "sequence";
	}

	static override get aliases(): string[] {
		return ["on", "name", "persist", "persistUntilUpdate", "zIndex", "shake", "float", "knockback"];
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
		return { unicode: "\uF72E" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			{ key: "target", type: "position", ...this.io("target") },
			{ key: "item", type: "item", ...this.io("item") },
			{ key: "name", type: "text", ...this.io("name") },
			{
				key: "persist",
				type: "text",
				...this.io("persist"),
				field: {
					type: "select",
					default: "",
					options: [
						{ value: "", label: "No" },
						{ value: "persist", label: "Until Ended" },
						{ value: "untilUpdate", label: "Until Moved" },
					],
				},
			},
			{ key: "zIndex", type: "number", ...this.io("zIndex"), field: { default: 0, step: 1 } },
		];
	}

	static override get defineOutputs(): T.OutputEntrySchemaSource[] | null {
		return [
			{ key: "motion", type: "motion", ...this.io("motion") },
		];
	}

	/** A token's document, or the UUID or ID of a token, tile or drawing for Sequencer to find. */
	getTarget(loc: PositionSource | undefined): TokenDocument | string | undefined {
		switch (loc?.kind) {
			case "target":
				return this.getTargetToken({ actor: loc.actor, token: loc.token });
			case "name":
				return loc.name;
		}
	}

	override async _execute(...args: any[]): Promise<boolean> {
		const g = devGroup(`[Execute] ${this.type}`);
		const sequence = createQueuedSequence(this);
		if (!sequence) {
			g.log("Motion Node", "no Sequence in context");
			g.end();
			return this.executeNext("out");
		}
		const motion = sequence.motion();
		this.setOutputValue("motion", motion);

		const targetInput = await this.getInputValue("target");
		const target = this.getTarget(targetInput);
		if (target)
			motion.on(target);
		// Sequencer keeps a reference it could not find as a string, then fails once the Sequence plays.
		if (!target || typeof (motion as unknown as { _originObject?: unknown })._originObject === "string") {
			moduleWarn(`[${this.type}] no token, tile or drawing to move; the motion will not play`, targetInput);
			abortQueuedSection(this, motion);
		}

		// Name wins over the Item, so it can still be set by hand.
		const item = await this.getInputValue("item");
		const name = (await this.getInputValue("name")) || item?.name;
		if (name)
			motion.name(name);
		if (item) {
			// @ts-expect-error TODO: Fix Sequencer Types
			motion.origin(item.uuid);
		}

		const persist = await this.getInputValue("persist");
		if (persist === "persist")
			motion.persist();
		else if (persist === "untilUpdate")
			motion.persistUntilUpdate();

		const zIndex = await this.getInputValue("zIndex");
		if (zIndex !== 0)
			motion.zIndex(zIndex);

		g.log("Motion Node", { sequence, target, motion });
		g.end();

		return this.executeNext("out");
	}
}

export { MotionNode };
