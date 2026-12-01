import type { TriggerEngine as T } from "trigger-engine/types";
import { isMissOutcome } from "$lib/utils";

const { TriggerNode } = globalThis.triggerEngine;

interface TInputs {
	outcome: string;
}

interface TOutputs {
	missed: boolean;
}

/** Turns an attack's degree of success into the boolean Aim's Missed input takes. */
class IsMissNode extends TriggerNode<never, TInputs, TOutputs> {
	static override get type() {
		return "is-miss" as const;
	}

	static override get category() {
		return "value";
	}

	static override get aliases(): string[] {
		return ["missed", "outcome", "failure", "hit"];
	}

	// Query nodes have no incoming bridge nor outgoing bridges.
	static override get hasIn(): boolean {
		return false;
	}

	static override get defineOuts(): T.BridgeSchemaInput[] | null {
		return null;
	}

	override get headerColor() {
		return "#6b5646";
	}

	override get icon() {
		// Font Awesome Pro unicode (bullseye-arrow), top right corner.
		return { unicode: "\uF648" };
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

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [{ key: "outcome", type: "text", ...this.io("outcome") }];
	}

	static override get defineOutputs(): T.OutputEntrySchemaSource[] | null {
		return [{ key: "missed", type: "boolean", ...this.io("missed") }];
	}

	override async _query(): Promise<boolean> {
		return isMissOutcome(await this.getInputValue("outcome"));
	}
}

export { IsMissNode };
