import type { TriggerEngine as T } from "trigger-engine/types";
import { createQueuedSequence } from "$lib/sequenceQueue";
import { devGroup } from "$lib/utils";

const { TriggerNode } = globalThis.triggerEngine;

interface TInputs {
	file?: string;
	item?: Item;
	name?: string;
}
interface TOutputs {
	sound?: SoundSection;
}

class SoundNode extends TriggerNode<
	"out",
	TInputs,
	TOutputs
> {
	static override get type() {
		return "sound";
	}

	static override get category() {
		return "sequence";
	}

	static localize(str: string) {
		return `trigger-animations.anim-trigger.node.${this.category}.${this.type}.${str}`;
	}

	override get headerColor() {
		return this.isEvent ? "#C40000" : "#2e8b57";
	}

	override get icon() {
		// Uses Font Awesome Pro unicode, top right corner.
		return { unicode: "\uF001" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			{
				key: "file",
				type: "text",
				label: this.localize("io.file.title"),
				tooltip: this.localize("io.file.tooltip"),
			},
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
		];
	}

	static override get defineOutputs(): T.OutputEntrySchemaSource[] | null {
		return [
			{
				key: "sound",
				type: "sound",
				label: this.localize("io.sound.title"),
				tooltip: this.localize("io.sound.tooltip"),
			},
		];
	}

	override async _execute(...args: any[]): Promise<boolean> {
		const g = devGroup(`[Execute] ${this.type}`);
		const sequence = createQueuedSequence(this);
		if (!sequence) {
			g.log("Sound Node", "no Sequence in context");
			g.end();
			return this.executeNext("out");
		}

		const file = await this.getInputValue("file");
		const sound = sequence.sound(file || undefined);
		this.setOutputValue("sound", sound);

		// Name wins over the Item, so it can still be set by hand.
		const item = await this.getInputValue("item");
		const name = (await this.getInputValue("name")) || item?.name;
		if (name)
			sound.name(name);
		if (item) {
			// @ts-expect-error TODO: Fix Sequencer Types
			sound.origin(item.uuid);
		}

		g.log("Sound Node", { sequence, file, name, sound });
		g.end();

		return this.executeNext("out");
	}
}

export { SoundNode };
