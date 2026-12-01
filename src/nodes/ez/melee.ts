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
	outcome: string;
	scale: number;
	anchor: Point;
	randomMirror: boolean;
	waitUntilFinished: boolean;
	waitDelay: number;
}

interface TOutputs {
	effect?: EffectSection;
}

/** Builds a melee swing on the attacker, turned towards the target. */
class EZMeleeNode extends TriggerNode<"out", TInputs, TOutputs> {
	static override get type() {
		return "ez-melee";
	}

	static override get category() {
		return "ez";
	}

	static override get aliases(): string[] {
		return ["attack", "swing", "strike", "slash"];
	}

	static localize(str: string) {
		return `${ROOT}.node.${this.category}.${this.type}.${str}`;
	}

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
		// Uses Font Awesome Pro unicode (sword), top right corner.
		return { unicode: "\uF71C" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			{ key: "source", type: "position", ...this.io("source") },
			{ key: "target", type: "position", ...this.io("target") },
			{ key: "file", type: "text", ...this.io("file"), field: { default: "" } },
			{ key: "item", type: "item", ...this.io("item") },
			{
				key: "outcome",
				type: "text",
				...this.io("outcome"),
				field: { type: "select", default: "", options: OUTCOME_OPTIONS },
			},
			{ key: "scale", type: "number", ...this.io("scale"), field: { default: 4, min: 0 } },
			// Most melee art puts the attacker a little left of center, so the swing reaches past them.
			{ key: "anchor", type: "point", ...this.io("anchor"), field: { x: 0.4, y: 0.5 } },
			{ key: "randomMirror", type: "boolean", ...this.io("randomMirror"), field: { default: true } },
			{ key: "waitUntilFinished", type: "boolean", ...this.io("waitUntilFinished") },
			{ key: "waitDelay", type: "number", ...this.io("waitDelay"), field: { default: 0 } },
		];
	}

	static override get defineOutputs(): T.OutputEntrySchemaSource[] | null {
		return [{ key: "effect", type: "effect", ...this.sharedIo("effect") }];
	}

	getLocation(location: PositionSource | undefined): TokenDocument | Point | RegionDocument | string | undefined {
		switch (location?.kind) {
			case "point":
				return { x: location.x, y: location.y };
			case "region":
				return location.region;
			case "target":
				return this.getTargetToken({ actor: location.actor, token: location.token });
			case "name":
				requestNamedLocation(this, location.name);
				return location.name;
		}
	}

	override async _execute(): Promise<boolean> {
		const g = devGroup(`[Execute] ${this.type}`);
		const sequence = createQueuedSequence(this);
		if (!sequence) {
			g.log("EZ Melee Node", "no Sequence in context");
			g.end();
			return this.executeNext("out");
		}

		const effect = sequence.effect();
		this.setOutputValue("effect", effect);

		const item = await this.getInputValue("item");
		if (item) {
			effect.name(item.name);
			effect.origin(item.uuid);
		}

		const file = await this.getInputValue("file");
		if (file?.trim())
			effect.file(file);

		// Attached to a token or region, the swing follows the attacker; points and named locations cannot be followed.
		const source = this.getLocation(await this.getInputValue("source"));
		if (source instanceof foundry.abstract.Document)
			effect.attachTo(source);
		else if (source)
			effect.atLocation(source);
		else moduleWarn(`[${this.type}] no source; effect has no location`);

		const target = this.getLocation(await this.getInputValue("target"));
		if (target) {
			if (isMissOutcome(await this.getInputValue("outcome")))
				effect.missed(true);
			effect.rotateTowards(target, { attachTo: true });
		} else {
			moduleWarn(`[${this.type}] no target; skipping rotateTowards`);
		}

		effect.anchor(await this.getInputValue("anchor"));

		const scale = await this.getInputValue("scale");
		if (scale > 0)
			effect.scaleToObject(scale);

		if (await this.getInputValue("randomMirror"))
			effect.randomizeMirrorY();

		const waitDelay = await this.getInputValue("waitDelay");
		if (await this.getInputValue("waitUntilFinished"))
			effect.waitUntilFinished(waitDelay);
		else if (waitDelay > 0)
			effect.delay(waitDelay);

		g.log("EZ Melee Node", { sequence, effect, item, file, source, target });
		g.end();

		return this.executeNext("out");
	}
}

export { EZMeleeNode };
