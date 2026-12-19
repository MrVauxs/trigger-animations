import type { TriggerEngine as T } from "trigger-engine/types";
import { getNamedLocations, unresolvedNamedLocations } from "$lib/namedLocations";
import { flushSequenceQueue } from "$lib/sequenceQueue";
import { devLog, log, moduleError } from "$lib/utils";

const { TriggerNode } = globalThis.triggerEngine;

interface TInputs {
	remote: boolean;
	preload: boolean;
	local: boolean;
}
interface TOutputs {}

class PlayNode extends TriggerNode<
	"out",
	TInputs,
	TOutputs
> {
	static override get type() {
		return "play";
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
		return { unicode: "\uF04B" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			{
				key: "remote",
				type: "boolean",
				label: this.localize("io.remote.title"),
				tooltip: this.localize("io.remote.tooltip"),
			},
			{
				key: "preload",
				type: "boolean",
				field: { default: false },
				label: this.localize("io.preload.title"),
				tooltip: this.localize("io.preload.tooltip"),
			},
			{
				key: "local",
				type: "boolean",
				label: this.localize("io.local.title"),
				tooltip: this.localize("io.local.tooltip"),
			},
		];
	}

	override async _execute(...args: any[]): Promise<boolean> {
		const sequence = this.getContext<Sequence>("sequence");
		if (!sequence) {
			moduleError(`[${this.type}] no Sequence in context`);
			return Promise.resolve(false);
		}

		flushSequenceQueue(this, sequence);

		// If this trigger is a child of another, add its Sequence to the parent and not use its own play()
		if (this.getContext<boolean>("sharedSequence")) {
			devLog(`[${this.type}] added to the parent trigger's Sequence`);
			return this.executeNext("out");
		}

		// Sequencer silently no-ops if named location is invalid. So we warn here.
		const unresolved = unresolvedNamedLocations(this);
		if (unresolved.length) {
			const list = unresolved.join(", ");
			log(`[${this.type}] named location(s) never defined; effects using them will not play: ${list}`);
			ui.notifications.warn(`Trigger Animations: named location(s) not found: ${list}`);
		} else {
			devLog(`[${this.type}] Named Locations`, getNamedLocations(this));
		}

		const options = {
			remote: await this.getInputValue("remote"),
			preload: await this.getInputValue("preload"),
			local: await this.getInputValue("local"),
		};
		if (game.user.isGM) {
			const playLocalStates = this.getContext<Map<string, boolean>>("playLocalStates")
				?? this.setContext("playLocalStates", new Map<string, boolean>());
			playLocalStates.set(this.id, options.local);
			if (!this.getContext<boolean>("mixedLocalWarning") && new Set(playLocalStates.values()).size > 1) {
				this.setContext("mixedLocalWarning", true);
				ui.notifications.warn(`Trigger Animations | ${this.triggerName} has Play nodes with different Local states. Set their Local inputs to the same value.`);
			}
		}
		devLog(`[${this.type}] applied`, options);

		await sequence.play(options);
		devLog("Playing Sequence", sequence);

		return this.executeNext("out");
	}
}

export { PlayNode };
