import type { TriggerEngine as T } from "trigger-engine/types";
import type { MotionPosition, TrackInputs, TrackOptions } from "./base";
import { toLocationRef } from "$lib/crosshairBuilder";
import { devLog } from "$lib/utils";
import { MotionInputError, motionOrigin, MotionTrackNode } from "./base";

interface TInputs extends TrackInputs {
	destination: PositionSource;
	offset: Point;
	distance: number;
	direction: PositionSource;
	awayFrom: boolean;
	attachTo: boolean;
	ignoreMotion: boolean;
	gridUnits: boolean;
}

type TState = "moveTo" | "moveBy";

class MotionMoveNode extends MotionTrackNode<TInputs, TState> {
	static override get type() {
		return "motion-move";
	}

	static override get aliases(): string[] {
		return ["moveTo", "moveBy", "knockback", "towards", "awayFrom", "waypoints", "path"];
	}

	override get title(): string | null {
		return `${this.localize("title")} (${this.state})`;
	}

	static override get states(): string[] | null {
		return ["moveTo", "moveBy"];
	}

	override get icon() {
		// Uses Font Awesome Pro unicode, top right corner.
		return { unicode: "\uF047" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			this.motionInput,
			{ key: "destination", type: "position", ...this.io("destination"), state: "moveTo" },
			{ key: "offset", type: "point", ...this.io("offset"), state: "moveBy", field: { x: 0, y: 0 } },
			{ key: "distance", type: "number", ...this.io("distance"), state: "moveBy", field: { default: 0, min: 0 } },
			{ key: "direction", type: "position", ...this.io("direction"), state: "moveBy" },
			{ key: "awayFrom", type: "boolean", ...this.io("awayFrom"), state: "moveBy" },
			{ key: "attachTo", type: "boolean", ...this.io("attachTo") },
			{ key: "ignoreMotion", type: "boolean", ...this.io("ignoreMotion") },
			{ key: "gridUnits", type: "boolean", ...this.sharedIo("gridUnits") },
			...this.trackInputs(),
		];
	}

	protected override async apply(section: MotionSection): Promise<void> {
		const gridUnits = await this.getInputValue("gridUnits");
		const waypoints = await this.waypoints();
		if (waypoints) {
			const options = { ...await this.trackOptions(section, waypoints), gridUnits };
			if (this.state === "moveBy")
				section.moveBy(waypoints as Vector2[], options);
			else section.moveTo(waypoints as Vector2[], options);
			return;
		}

		const options = await this.trackOptions(section);
		const follow = {
			attachTo: await this.getInputValue("attachTo"),
			ignoreMotion: await this.getInputValue("ignoreMotion"),
		};

		if (this.state === "moveBy") {
			await this.moveBy(section, options, follow, gridUnits);
			return;
		}

		const destination = asPoint(this.resolvePosition(await this.getInputValue("destination")));
		if (!destination)
			throw new MotionInputError(`${this.nodeName} has no Destination.`);
		if (destination.kind === "point") {
			// Sequencer moves the sprite's top-left corner there; land it centered, as it does for a crosshair.
			const { halfWidth, halfHeight } = gridUnits ? { halfWidth: 0, halfHeight: 0 } : motionOrigin(section);
			const { x, y } = destination.point;
			section.moveTo({ x: x - halfWidth, y: y - halfHeight }, { ...options, gridUnits });
		} else {
			section.moveTo(target(destination), { ...options, ...follow });
		}
	}

	private async moveBy(
		section: MotionSection,
		options: TrackOptions,
		follow: { attachTo: boolean; ignoreMotion: boolean },
		gridUnits: boolean,
	): Promise<void> {
		const distance = await this.getInputValue("distance");
		const direction = this.resolvePosition(await this.getInputValue("direction"));
		const awayFrom = await this.getInputValue("awayFrom");

		if (direction && distance > 0) {
			if (direction.kind !== "point") {
				section.moveBy(distance, { ...options, ...follow, gridUnits, [awayFrom ? "awayFrom" : "towards"]: target(direction) });
				return;
			}

			// Sequencer only takes a direction from a placeable, so a point's is worked out here.
			const center = motionOrigin(section).center;
			if (!center) {
				devLog(`[${this.type}] the motion's token is not on this canvas; skipping`);
				return;
			}
			const dx = direction.point.x - center.x;
			const dy = direction.point.y - center.y;
			const length = Math.hypot(dx, dy);
			const sign = awayFrom ? -1 : 1;
			// Sequencer points the offset to the right when the target is on the mover.
			const offset = length
				? { x: (sign * dx * distance) / length, y: (sign * dy * distance) / length }
				: { x: distance, y: 0 };
			section.moveBy(offset, { ...options, gridUnits });
			return;
		}

		const offset = await this.getInputValue("offset");
		if (!offset || (offset.x === 0 && offset.y === 0))
			throw new MotionInputError(`${this.nodeName} needs an Offset, or a Distance and Direction.`);
		section.moveBy(offset, { ...options, gridUnits });
	}
}

/** A region as its center point, since Sequencer would put the sprite's top-left corner on its center. */
function asPoint(position: MotionPosition | undefined): MotionPosition | undefined {
	if (position?.kind !== "document" || !(position.document instanceof foundry.documents.RegionDocument))
		return position;
	const ref = toLocationRef(position.document);
	return ref?.x !== undefined && ref.y !== undefined ? { kind: "point", point: { x: ref.x, y: ref.y } } : position;
}

function target(position: Exclude<MotionPosition, { kind: "point" }>): VisibleFoundryTypes | string {
	return position.kind === "document" ? position.document as VisibleFoundryTypes : position.name;
}

export { MotionMoveNode };
