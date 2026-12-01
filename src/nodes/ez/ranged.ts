import type { TriggerEngine as T } from "trigger-engine/types";
import { requestNamedLocation } from "$lib/namedLocations";
import { createQueuedSequence } from "$lib/sequenceQueue";
import { devGroup, isMissOutcome, moduleWarn } from "$lib/utils";

const { TriggerNode } = globalThis.triggerEngine;

const ROOT = "trigger-animations.anim-trigger";

// Labels are plain English: game.i18n.localize() passes unknown keys through untouched.
const OUTCOME_OPTIONS = [
	{ value: "", label: "None" },
	{ value: "criticalSuccess", label: "Critical Success" },
	{ value: "success", label: "Success" },
	{ value: "failure", label: "Failure" },
	{ value: "criticalFailure", label: "Critical Failure" },
];

interface TInputs {
	source?: PositionSource;
	target?: PositionSource;
	file: string;
	item?: Item;
	attachTo: boolean;
	outcome: string;
	impactFile: string;
	impactScale: number;
	impactDelay: number;
	returnFile: string;
	waitUntilFinished: boolean;
	waitDelay: number;
}

interface TOutputs {
	effect?: EffectSection;
	impact?: EffectSection;
	return?: EffectSection;
}

class EZRangedNode extends TriggerNode<
	"out",
	TInputs,
	TOutputs
> {
	static override get type() {
		return "ez-ranged";
	}

	static override get category() {
		return "ez";
	}

	static override get aliases(): string[] {
		return ["attack", "projectile", "shoot"];
	}

	static localize(str: string) {
		return `${ROOT}.node.${this.category}.${this.type}.${str}`;
	}

	/** Label + tooltip pair for one of this node's own io entries. */
	static io(key: string) {
		return {
			label: this.localize(`io.${key}.title`),
			tooltip: this.localize(`io.${key}.tooltip`),
		};
	}

	static sharedIo(key: string) {
		return {
			label: `${ROOT}.io.${key}.title`,
			tooltip: `${ROOT}.io.${key}.tooltip`,
		};
	}

	override get headerColor() {
		return "#009690";
	}

	override get icon() {
		// Uses Font Awesome Pro unicode, top right corner.
		return { unicode: "\uF6B9" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			{ key: "source", type: "position", ...this.io("source") },
			{ key: "target", type: "position", ...this.io("target") },
			{ key: "file", type: "text", ...this.io("file"), field: { default: "" } },
			{ key: "item", type: "item", ...this.io("item") },
			{ key: "attachTo", type: "boolean", ...this.sharedIo("attachTo") },
			{
				key: "outcome",
				type: "text",
				...this.io("outcome"),
				field: { type: "select", default: "", options: OUTCOME_OPTIONS },
			},
			{ key: "impactFile", type: "text", ...this.io("impactFile"), group: "impact", field: { default: "" } },
			{ key: "impactScale", type: "number", ...this.io("impactScale"), group: "impact", field: { default: 1, min: 0 } },
			{ key: "impactDelay", type: "number", ...this.io("impactDelay"), group: "impact", field: { default: 0 } },
			{ key: "returnFile", type: "text", ...this.io("returnFile"), group: "return", field: { default: "" } },
			{ key: "waitUntilFinished", type: "boolean", ...this.io("waitUntilFinished") },
			{ key: "waitDelay", type: "number", ...this.io("waitDelay"), field: { default: 0 } },
		];
	}

	static override get defineOutputs(): T.OutputEntrySchemaSource[] | null {
		return [
			{ key: "effect", type: "effect", ...this.sharedIo("effect") },
			{ key: "impact", type: "effect", ...this.io("impact") },
			{ key: "return", type: "effect", ...this.io("return") },
		];
	}

	getLocation(loc: PositionSource | Point | undefined): TokenDocument | Point | RegionDocument | string | undefined {
		if (!loc)
			return loc;
		if (!("kind" in loc))
			return { x: loc.x, y: loc.y };

		switch (loc?.kind) {
			case "point":
				return { x: loc.x, y: loc.y };
			case "region":
				return loc.region;
			case "target":
				return this.getTargetToken({ actor: loc.actor, token: loc.token });
			case "name":
				requestNamedLocation(this, loc.name);
				return loc.name;
		}
	}

	override async _execute(): Promise<boolean> {
		const g = devGroup(`[Execute] ${this.type}`);
		const sequence = createQueuedSequence(this);
		if (!sequence) {
			g.log("EZ Ranged Node", "no Sequence in context");
			g.end();
			return this.executeNext("out");
		}

		const item = await this.getInputValue("item");
		const file = await this.getInputValue("file");
		const source = this.getLocation(await this.getInputValue("source"));
		const target = this.getLocation(await this.getInputValue("target"));

		const effect = sequence.effect();
		this.setOutputValue("effect", effect);

		if (item) {
			effect.name(item.name);
			effect.origin(item.uuid);
		}

		if (file?.trim())
			effect.file(file);

		if (source) {
			if (await this.getInputValue("attachTo")) {
				effect.attachTo(source);
			} else {
				effect.atLocation(source);
			}
		} else {
			moduleWarn(`[${this.type}] no source; effect has no starting location`);
		}

		if (target) {
			if (isMissOutcome(await this.getInputValue("outcome")))
				effect.missed(true);

			effect.stretchTo(target);
		} else {
			moduleWarn(`[${this.type}] no target; skipping stretchTo`);
		}

		// The section the rest of the Sequence waits on: the last one this node adds.
		let last = effect;
		const impactFile = (await this.getInputValue("impactFile"))?.trim();
		const returnFile = (await this.getInputValue("returnFile"))?.trim();
		if (target && (impactFile || returnFile)) {
			// The impact and return find where the projectile landed by its name, which covers a miss too.
			// Sequencer keeps the first effect registered under a name, so every projectile gets its own.
			const landing = `ez-ranged-${foundry.utils.randomID()}`;
			effect.name(landing);
			effect.waitUntilFinished(await this.getInputValue("impactDelay"));

			// Both play once the projectile lands, so a return does not wait for the impact to end.
			if (impactFile) {
				const impact = sequence.effect().file(impactFile).atLocation(landing);
				if (item)
					impact.origin(item.uuid);
				const impactScale = await this.getInputValue("impactScale");
				if (impactScale > 0)
					impact.scaleToObject(impactScale);
				this.setOutputValue("impact", impact);
				last = impact;
			}

			if (returnFile && source) {
				const back = sequence.effect().file(returnFile).atLocation(landing).stretchTo(source);
				if (item)
					back.origin(item.uuid);
				this.setOutputValue("return", back);
				last = back;
			} else if (returnFile) {
				moduleWarn(`[${this.type}] no source to return to; skipping the return`);
			}
		}

		const waitDelay = await this.getInputValue("waitDelay");
		if (await this.getInputValue("waitUntilFinished"))
			last.waitUntilFinished(waitDelay);
		else if (waitDelay > 0)
			effect.delay(waitDelay);

		g.log("EZ Ranged Node", {
			sequence,
			effect,
			item,
			file,
		});
		g.end();

		return this.executeNext("out");
	}
}

export { EZRangedNode };
