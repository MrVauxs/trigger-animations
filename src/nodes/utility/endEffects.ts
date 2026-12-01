import type { TriggerEngine as T } from "trigger-engine/types";
import { createQueuedSequence } from "$lib/sequenceQueue";
import { devGroup, moduleError, moduleWarn } from "$lib/utils";

const { TriggerNode } = globalThis.triggerEngine;

interface TInputs {
	target?: PositionSource;
	item?: Item;
	origin: string;
	name: string;
}
interface TOutputs {}

interface EndEffectsFilter {
	object?: TokenDocument | RegionDocument;
	origin?: string;
	name?: string;
}

/**
 * Ends playing Sequencer effects when the Sequence reaches this point, so an effect placed after it
 * can replace the old one.
 */
class EndEffectsNode extends TriggerNode<
	"out",
	TInputs,
	TOutputs
> {
	static override get type() {
		return "end-effects";
	}

	static override get category() {
		return "sequence";
	}

	static override get aliases(): string[] {
		return ["endEffects", "stop", "remove", "replace"];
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
		return this.isEvent ? "#C40000" : "#009690";
	}

	override get icon() {
		// Uses Font Awesome Pro unicode, top right corner.
		return { unicode: "\uF28D" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			{ key: "target", type: "position", ...this.io("target") },
			{ key: "item", type: "item", ...this.io("item") },
			{ key: "origin", type: "text", ...this.io("origin") },
			{ key: "name", type: "text", ...this.io("name") },
		];
	}

	override async _execute(...args: any[]): Promise<boolean> {
		const g = devGroup(`[Execute] ${this.type}`);
		const parent = this.getContext<Sequence>("sequence");
		const sequence = createQueuedSequence(this);
		if (!sequence) {
			g.log("End Effects Node", "no Sequence in context");
			g.end();
			return this.executeNext("out");
		}

		const targetInput = await this.getInputValue("target");
		const object = targetInput?.kind === "target"
			? this.getTargetToken({ actor: targetInput.actor, token: targetInput.token })
			: targetInput?.kind === "region" ? targetInput.region : undefined;
		const origin = (await this.getInputValue("origin"))?.trim() || (await this.getInputValue("item"))?.uuid;
		const name = (await this.getInputValue("name"))?.trim();

		const filter: EndEffectsFilter = {
			...(object ? { object } : {}),
			...(origin ? { origin } : {}),
			...(name ? { name } : {}),
		};

		// An empty filter ends every effect on the scene, and a target that did not resolve would widen it the same way.
		if (targetInput && !object) {
			moduleWarn(`[${this.type}] the target is not a token or region; skipping`, targetInput);
		} else if (!Object.keys(filter).length) {
			moduleWarn(`[${this.type}] nothing to match effects by; connect a Target, Item, Origin or Name`);
		} else {
			sequence.thenDo(() => {
				// A local run plays on every client, so each one ends its own copy of the effects.
				const push = !(parent as { local?: boolean } | undefined)?.local;
				const endEffects = Sequencer.EffectManager.endEffects as (filter: EndEffectsFilter, push: boolean) => Promise<void>;
				// Not awaited, so a replacement placed after this node fades in while the old effect fades out.
				endEffects.call(Sequencer.EffectManager, filter, push).catch(e => moduleError(`[${this.type}] could not end effects`, e));
			});
		}

		g.log("End Effects Node", { filter });
		g.end();

		return this.executeNext("out");
	}
}

export { EndEffectsNode };
