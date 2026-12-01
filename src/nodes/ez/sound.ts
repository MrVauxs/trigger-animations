import type { TriggerEngine as T } from "trigger-engine/types";
import { requestNamedLocation } from "$lib/namedLocations";
import { createQueuedSequence } from "$lib/sequenceQueue";
import { devGroup } from "$lib/utils";

const { TriggerNode } = globalThis.triggerEngine;

const ROOT = "trigger-animations.anim-trigger";

interface TInputs {
	location?: PositionSource;
	moveTowards?: PositionSource;
	file: string;
	item?: Item;
	volume: number;
	radius: number;
	waitUntilFinished: boolean;
	waitDelay: number;
}

interface TOutputs {
	sound?: SoundSection;
}

/** Plays a sound at a location, or for everyone when no location is given. */
class EZSoundNode extends TriggerNode<"out", TInputs, TOutputs> {
	static override get type() {
		return "ez-sound";
	}

	static override get category() {
		return "ez";
	}

	static override get aliases(): string[] {
		return ["sound", "sfx", "audio"];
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

	override get headerColor() {
		return "#2e8b57";
	}

	override get icon() {
		// Uses Font Awesome Pro unicode (volume-high), top right corner.
		return { unicode: "\uF028" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			{ key: "location", type: "position", ...this.io("location") },
			{ key: "moveTowards", type: "position", ...this.io("moveTowards") },
			{ key: "file", type: "text", ...this.io("file"), field: { default: "" } },
			{ key: "item", type: "item", ...this.io("item") },
			// Sequencer's own default volume.
			{ key: "volume", type: "number", ...this.io("volume"), field: { default: 0.8, min: 0, step: 0.05 } },
			{ key: "radius", type: "number", ...this.io("radius"), field: { default: 30, min: 0 } },
			{ key: "waitUntilFinished", type: "boolean", ...this.io("waitUntilFinished") },
			{ key: "waitDelay", type: "number", ...this.io("waitDelay"), field: { default: 0 } },
		];
	}

	static override get defineOutputs(): T.OutputEntrySchemaSource[] | null {
		return [{ key: "sound", type: "sound", ...this.io("sound") }];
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
			g.log("EZ Sound Node", "no Sequence in context");
			g.end();
			return this.executeNext("out");
		}

		const file = await this.getInputValue("file");
		const sound = sequence.sound(file?.trim() || undefined);
		this.setOutputValue("sound", sound);

		const item = await this.getInputValue("item");
		if (item) {
			sound.name(item.name);
			// @ts-expect-error TODO: Fix Sequencer Types
			sound.origin(item.uuid);
		}

		const location = this.getLocation(await this.getInputValue("location"));
		if (location) {
			sound.atLocation(location);
			const radius = await this.getInputValue("radius");
			if (radius > 0)
				sound.radius(radius);

			const moveTowards = this.getLocation(await this.getInputValue("moveTowards"));
			if (moveTowards)
				sound.moveTowards(moveTowards);
		}

		sound.volume(await this.getInputValue("volume"));

		const waitDelay = await this.getInputValue("waitDelay");
		if (await this.getInputValue("waitUntilFinished"))
			sound.waitUntilFinished(waitDelay);
		else if (waitDelay > 0)
			sound.delay(waitDelay);

		g.log("EZ Sound Node", { sequence, sound, item, file, location });
		g.end();

		return this.executeNext("out");
	}
}

export { EZSoundNode };
