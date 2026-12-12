import type { TriggerEngine as T } from "trigger-engine/types";
import { nestedCrosshairRun } from "$lib/crosshairRelay";
import { createQueuedSequence } from "$lib/sequenceQueue";
import { devGroup, triggerIdOf } from "$lib/utils";

const { TriggerNode } = globalThis.triggerEngine;

interface TInputs {
	sequence?: Sequence | Section<unknown>;
	name: string;
	skipSelf: boolean;
	ignore: string;
	actor?: TargetDocuments;
	sources: any[];
	targets: any[];
	item?: Item;
	options: string[];
	await: boolean;
	user: User;
}

interface TOutputs {
	sequence?: Sequence | Section<unknown>;
}

class ExecuteAnimationNode extends TriggerNode<"out", TInputs, TOutputs, "input"> {
	static override get type() {
		// Not "execute-animation" because of Trigger Engine cache
		return "execute-animation-ta" as const;
	}

	static override get category() {
		return "action";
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
		// Matches the built-in action nodes' blue header.
		return "#2162bd";
	}

	override get icon() {
		// Font Awesome Pro unicode (film), top right corner.
		return { unicode: "\uF03D" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			// TODO: Make Sequence entry have a BooleanField so it uses this.getContext
			{ key: "sequence", type: "sequence", ...this.io("sequence") },
			{ key: "name", type: "text", ...this.io("name") },
			{ key: "skipSelf", type: "boolean", ...this.io("skipSelf") },
			{ key: "ignore", type: "text", ...this.io("ignore") },
			{ key: "actor", type: "target", ...this.io("actor") },
			{ key: "sources", type: "target", isArray: true, ...this.io("sources") },
			{ key: "targets", type: "target", isArray: true, ...this.io("targets") },
			{ key: "item", type: "item", ...this.io("item") },
			{ key: "options", type: "text", isArray: true, ...this.io("options") },
			{ key: "await", type: "boolean", ...this.io("await") },
			{ key: "user", type: "user" },
		];
	}

	static override get defineOutputs(): T.OutputEntrySchemaSource[] | null {
		return [
			{ key: "sequence", type: "sequence", ...this.io("sequence") },
		];
	}

	static override get defineCustomInputs(): T.BuiltinsCustomEntry[] {
		return [{ slug: "input", array: true, ...this.io("input") }];
	}

	override async _execute(): Promise<boolean> {
		const g = devGroup(`[Execute] ${this.type}`);
		const sequenceInput = await this.getInputValue("sequence");
		if (sequenceInput) {
			this.setOutputValue("sequence", sequenceInput);
		}
		const sequence = sequenceInput ? createQueuedSequence(this) : undefined;

		const api = globalThis.triggerAnimations.api;
		const stopRecursionFor = this.getContext<string[]>("stopRecursionFor") ?? [];

		// Whatever this animation skipped stays skipped for the animations it starts.
		const skipTriggers = new Set(this.getContext<string[]>("skipTriggers"));
		if (await this.getInputValue("skipSelf"))
			skipTriggers.add(triggerIdOf(this));
		const ignored = (await this.getInputValue("ignore") ?? "").split(",").map(x => x.trim()).filter(Boolean);
		for (const trigger of api.triggerCache) {
			if (ignored.includes(trigger.name))
				skipTriggers.add(trigger.id);
		}

		const run = api.runFromTrigger;
		const payload = {
			name: await this.getInputValue("name") || this.getContext<string>("animationName") || "",
			actor: await this.getInputValue("actor"),
			item: await this.getInputValue("item"),
			options: await this.getInputValue("options"),
			sources: await this.getInputValue("sources"),
			targets: await this.getInputValue("targets"),
			userInputs: await this.getCustomInputs("input"),
			user: await this.getInputValue("user") ?? this.userContext,
			// addons
			sequence,
			stopRecursionFor,
			skipTriggers: [...skipTriggers],
			// Every client gets here during a local run; this keeps the nested animation part of it.
			crosshairRun: nestedCrosshairRun(this),
		};

		const animationCall = run(payload);
		if (await this.getInputValue("await") || sequence) {
			await animationCall;
		}

		g.log("Execute Animation Node", { hasSequence: !!sequence });
		g.end();

		return this.executeNext("out");
	}
}

export { ExecuteAnimationNode };
