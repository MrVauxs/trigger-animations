import type { TriggerEngine as T } from "trigger-engine/types";
import { createQueuedSequence } from "$lib/sequenceQueue";
import { devGroup } from "$lib/utils";

const { TriggerNode } = globalThis.triggerEngine;

interface TInputs {
	item?: Item;
	name?: string;
	// TODO: Create Item+Actor+Token UUID entry and converter from Item and Target to UUID entry
	origin?: string;
}
interface TOutputs {
	effect?: EffectSection;
}

class EffectNode extends TriggerNode<
	"out",
	TInputs,
	TOutputs
> {
	static override get type() {
		return "effect";
	}

	static override get category() {
		return "sequence";
	}

	static localize(str: string) {
		return `trigger-animations.anim-trigger.node.${this.category}.${this.type}.${str}`;
	}

	override get headerColor() {
		return this.isEvent ? "#C40000" : "#009690";
	}

	override get icon() {
		// Uses Font Awesome Pro unicode, top right corner.
		return { unicode: "\uE5D6" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			{
				key: "item",
				type: "item",
				label: this.localize("io.item.title"),
				tooltip: this.localize("io.item.tooltip"),
			},
			{
				key: "name",
				type: "text",
				label: this.localize("io.name.title"),
				tooltip: this.localize("io.name.tooltip"),
			},
			{
				key: "origin",
				type: "text",
				label: this.localize("io.origin.title"),
				tooltip: this.localize("io.origin.tooltip"),
			},
		];
	}

	static override get defineOutputs(): T.OutputEntrySchemaSource[] | null {
		return [
			{
				key: "effect",
				type: "effect",
				label: this.localize("io.effect.title"),
				tooltip: this.localize("io.effect.tooltip"),
			},
		];
	}

	override async _execute(...args: any[]): Promise<boolean> {
		const g = devGroup(`[Execute] ${this.type}`);
		const sequence = createQueuedSequence(this);
		if (!sequence) {
			g.log("Effect Node", "no Sequence in context");
			g.end();
			return this.executeNext("out");
		}
		const effect = sequence.effect();
		this.setOutputValue("effect", effect);

		// Name and Origin win over the Item, so either can still be set by hand.
		const item = await this.getInputValue("item");
		const name = (await this.getInputValue("name")) || item?.name;
		if (name)
			effect.name(name);

		const origin = (await this.getInputValue("origin")) || item?.uuid;
		if (origin)
			effect.origin(origin);

		g.log("Effect Node", { sequence, name, effect });
		g.end();

		return this.executeNext("out");
	}
}

export { EffectNode };
