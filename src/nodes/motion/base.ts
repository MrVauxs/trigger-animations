import type { TriggerEngine as T } from "trigger-engine/types";
import { namedLocationRef } from "$lib/crosshairBuilder";
import { devGroup, moduleWarn } from "$lib/utils";
import { EASE_OPTIONS } from "../effect/constants";

const { TriggerNode } = globalThis.triggerEngine;

const ROOT = "trigger-animations.anim-trigger";

export const MOTION_COLOR = "#d6457a";

/** A problem with the node's own inputs, as opposed to one Sequencer reports (and notifies about) itself. */
export class MotionInputError extends Error {}

/**
 * A position input, in the forms the motion methods take. A `reference` is not a named location,
 * so Sequencer looks it up as a scene object's UUID or ID.
 */
export type MotionPosition
	= | { kind: "point"; point: Point }
		| { kind: "document"; document: object }
		| { kind: "reference"; name: string };

/**
 * Base class for all nodes that modify an existing MotionSection.
 */
abstract class MotionModifierNode<
	TInputs extends Record<string, any> = Record<string, any>,
	TState extends string = string,
> extends TriggerNode<
		"out",
	TInputs & { motion?: MotionSection },
	{ motion?: MotionSection },
	string,
	string,
	TState
	> {
	static override get category() {
		return "motion";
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

	/** Label + tooltip pair shared between nodes (ease, delay, ...). */
	static sharedIo(key: string) {
		return {
			label: `${ROOT}.io.${key}.title`,
			tooltip: `${ROOT}.io.${key}.tooltip`,
		};
	}

	/** The standard motion input every modifier node lists first. */
	static get motionInput(): T.InputEntrySchemaSource {
		return { key: "motion", type: "motion", ...this.sharedIo("motion") };
	}

	/** The motion section passed back out, mirroring {@link motionInput}. */
	static get motionOutput(): T.OutputEntrySchemaSource {
		return { key: "motion", type: "motion", ...this.sharedIo("motion") };
	}

	/** An easing select input. "linear" matches Sequencer's default, so the value is always safe to pass. */
	static easeInput(
		key: string,
		extra?: { group?: string; state?: string | string[] },
	): T.InputEntrySchemaSource {
		return {
			key,
			type: "text",
			...this.sharedIo("ease"),
			...extra,
			field: { type: "select", default: "linear", options: EASE_OPTIONS },
		};
	}

	override get headerColor() {
		return MOTION_COLOR;
	}

	/** The node's localized title, for messages. */
	get nodeName(): string {
		return game.i18n.localize((this.constructor as typeof MotionModifierNode).localize("title"));
	}

	static override get defineOutputs(): T.OutputEntrySchemaSource[] | null {
		return [this.motionOutput];
	}

	/** Resolves a position input, reading named locations set earlier in the trigger. */
	protected resolvePosition(loc: PositionSource | Point | undefined): MotionPosition | undefined {
		if (!loc)
			return undefined;
		if (!("kind" in loc))
			return { kind: "point", point: { x: loc.x, y: loc.y } };

		switch (loc.kind) {
			case "point":
				return { kind: "point", point: { x: loc.x, y: loc.y } };
			case "region":
				return loc.region ? { kind: "document", document: loc.region } : undefined;
			case "target": {
				const token = this.getTargetToken({ actor: loc.actor, token: loc.token });
				return token ? { kind: "document", document: token } : undefined;
			}
			case "name": {
				// Motions read positions while the trigger runs, so Sequencer's own named locations can't be used.
				const ref = namedLocationRef(this.getContext<Sequence>("sequence"), loc.name);
				if (ref?.x !== undefined && ref.y !== undefined)
					return { kind: "point", point: { x: ref.x, y: ref.y } };
				const document = ref?.uuid ? fromUuidSync(ref.uuid) : undefined;
				if (document instanceof foundry.abstract.Document)
					return { kind: "document", document };
				return { kind: "reference", name: loc.name };
			}
		}
	}

	protected abstract apply(section: MotionSection): Promise<void> | void;

	override async _execute(): Promise<boolean> {
		const g = devGroup(`[Execute] ${this.type}`);
		const motion = await this.getInputValue("motion");
		if (motion) {
			try {
				await this.apply(motion);
				g.log("applied", { motion });
			} catch (error) {
				// Sequencer validates every motion method and throws; it already notified about its own errors.
				if (error instanceof MotionInputError)
					ui.notifications.warn(`Trigger Animations | ${this.triggerName}: ${error.message}`);
				moduleWarn(`[${this.type}] skipped`, error);
			}
			this.setOutputValue("motion", motion);
		} else {
			g.log("no motion connected; skipping");
		}
		g.end();

		return this.executeNext("out");
	}
}

type TrackOptions = Record<string, any> & MotionSingleOptions;

/** The inputs shared by every node that adds a motion track, see {@link MotionTrackNode.trackInputs}. */
interface TrackInputs {
	waypoints: string;
	duration: number;
	ease: string;
	delay: number;
	return: boolean;
	returnDuration: number;
	easeOut: string;
	returnWaypoints: string;
}

/**
 * Base class for the nodes that add a track (moveTo, rotateBy, tintTo, ...).
 *
 * Each takes a single value or, through its Waypoints input, a JSON array of them.
 */
abstract class MotionTrackNode<
	TInputs extends TrackInputs = TrackInputs,
	TState extends string = string,
> extends MotionModifierNode<TInputs, TState> {
	/** Timing and return inputs, listed after the node's own value inputs. */
	static trackInputs(): T.InputEntrySchemaSource[] {
		return [
			{ key: "waypoints", type: "text", ...this.io("waypoints"), field: { type: "json", default: "[]" } },
			{
				key: "duration",
				type: "number",
				...this.sharedIo("motionDuration"),
				field: { default: 500, min: 0 },
			},
			this.easeInput("ease"),
			{
				key: "delay",
				type: "number",
				...this.sharedIo("delay"),
				field: { default: 0, min: 0 },
			},
			{
				key: "return",
				type: "boolean",
				...this.sharedIo("motionReturn"),
				group: "return",
				field: { default: true },
			},
			{
				key: "returnDuration",
				type: "number",
				...this.sharedIo("returnDuration"),
				group: "return",
				field: { default: 0, min: 0 },
			},
			{
				key: "easeOut",
				type: "text",
				...this.sharedIo("easeOut"),
				group: "return",
				field: {
					type: "select",
					default: "",
					options: [{ value: "", label: "Same as Ease" }, ...EASE_OPTIONS.map(value => ({ value }))],
				},
			},
			{
				key: "returnWaypoints",
				type: "text",
				...this.sharedIo("returnWaypoints"),
				group: "return",
				field: { type: "json", default: "" },
			},
		];
	}

	/** The Waypoints input as an array, or undefined when it is left empty. */
	protected async waypoints(): Promise<unknown[] | undefined> {
		return parseWaypoints(await this.getInputValue("waypoints"), `${this.nodeName} Waypoints`);
	}

	/**
	 * The options for this node's track. A waypoint path takes a slightly different set than a
	 * single value, and Sequencer rejects the ones that don't belong to the form it gets.
	 *
	 * Typed loosely: Sequencer checks them per form at runtime, and its typings can't take one
	 * options object for both forms.
	 */
	protected async trackOptions(section: MotionSection, waypoints?: unknown[]): Promise<TrackOptions> {
		const duration = await this.getInputValue("duration");
		const returnDuration = await this.getInputValue("returnDuration");
		const options: Record<string, any> = {
			ease: await this.getInputValue("ease"),
			delay: await this.getInputValue("delay"),
			// The document update is the return, and Sequencer refuses returning tracks with it.
			return: !persistsUntilUpdate(section) && await this.getInputValue("return"),
		};

		if (waypoints) {
			// Sequencer takes either a duration for the whole path or one per waypoint, never both.
			if (duration > 0 && !hasOwnDurations(waypoints))
				options.duration = duration;
			const returnValues = parseWaypoints(await this.getInputValue("returnWaypoints"), `${this.nodeName} Return Waypoints`);
			if (returnValues)
				options.returnValues = returnValues;
			if (returnDuration > 0 && !(returnValues && hasOwnDurations(returnValues)))
				options.returnDuration = returnDuration;
			return options as TrackOptions;
		}

		if (!(duration > 0))
			throw new MotionInputError(`${this.nodeName} needs a Duration above 0.`);
		options.duration = duration;
		if (returnDuration > 0)
			options.returnDuration = returnDuration;
		const easeOut = await this.getInputValue("easeOut");
		if (easeOut)
			options.easeOut = easeOut;
		return options as TrackOptions;
	}
}

function persistsUntilUpdate(section: MotionSection): boolean {
	return !!(section as unknown as { _persistUntilUpdate?: boolean })._persistUntilUpdate;
}

function parseWaypoints(json: string | undefined, input: string): unknown[] | undefined {
	if (!json?.trim())
		return undefined;
	let parsed: unknown;
	try {
		parsed = JSON.parse(json);
	} catch {
		throw new MotionInputError(`${input} is not valid JSON.`);
	}
	if (foundry.utils.isEmpty(parsed))
		return undefined;
	if (!Array.isArray(parsed))
		throw new MotionInputError(`${input} must be a JSON array.`);
	return parsed;
}

/** Whether the waypoints after the first carry their own `duration`, as `{ v, duration }` objects. */
function hasOwnDurations(waypoints: unknown[]): boolean {
	return waypoints.slice(1).some(waypoint =>
		typeof waypoint === "object" && waypoint !== null && "v" in waypoint && "duration" in waypoint,
	);
}

/** The placeable a motion animates, with its center and half size, when this client has it on the canvas. */
export function motionOrigin(section: MotionSection): { center?: Point; halfWidth: number; halfHeight: number } {
	const origin = (section as unknown as { _originObject?: unknown })._originObject;
	const placeable = (origin instanceof foundry.abstract.Document
		? (origin as { object?: unknown }).object
		: origin) as { center?: Point; bounds?: { width: number; height: number } } | undefined;
	const bounds = placeable?.bounds;
	return {
		center: placeable?.center ? { x: placeable.center.x, y: placeable.center.y } : undefined,
		halfWidth: (bounds?.width ?? 0) / 2,
		halfHeight: (bounds?.height ?? 0) / 2,
	};
}

export { MotionModifierNode, MotionTrackNode, type TrackInputs, type TrackOptions };
