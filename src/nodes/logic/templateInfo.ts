import type { TriggerEngine as T } from "trigger-engine/types";

const { TriggerNode } = globalThis.triggerEngine;

interface TInputs {
	template?: RegionDocument;
}

interface TOutputs {
	center?: Point;
	origin?: Point;
	end?: Point;
	direction?: number;
	distance?: number;
	shape?: string;
}

/** The v14 region shape fields */
interface ShapeLike {
	type: string;
	hole?: boolean;
	x?: number;
	y?: number;
	radius?: number;
	length?: number;
	rotation?: number;
	origin?: Point;
	center?: Point;
}

/** Shapes that point somewhere. */
const DIRECTED_SHAPES = new Set(["cone", "line"]);

/** Reads where a measured-template region sits and how it is aimed. */
class TemplateInfoNode extends TriggerNode<never, TInputs, TOutputs> {
	static override get type() {
		return "template-info" as const;
	}

	static override get category() {
		return "extractor";
	}

	static override get aliases(): string[] {
		return ["template", "region", "center", "origin", "direction", "radius", "length", "extract-template"];
	}

	// Query nodes have no incoming bridge nor outgoing bridges.
	static override get hasIn(): boolean {
		return false;
	}

	static override get defineOuts(): T.BridgeSchemaInput[] | null {
		return null;
	}

	override get headerColor() {
		return "#86910d";
	}

	override get icon() {
		// Font Awesome Pro unicode (ruler-combined), top right corner.
		return { unicode: "\uF546" };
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
		return [{ key: "template", type: "region", ...this.io("template") }];
	}

	static override get defineOutputs(): T.OutputEntrySchemaSource[] | null {
		return [
			{ key: "center", type: "point", ...this.io("center") },
			{ key: "origin", type: "point", ...this.io("origin") },
			{ key: "end", type: "point", ...this.io("end") },
			{ key: "direction", type: "number", ...this.io("direction") },
			{ key: "distance", type: "number", ...this.io("distance") },
			{ key: "shape", type: "text", ...this.io("shape") },
		];
	}

	override async _query(key: string): Promise<TOutputs[keyof TOutputs]> {
		const region = await this.getInputValue("template");
		const shape = region?.shapes.find(s => !s.hole) as unknown as ShapeLike | undefined;
		if (!region || !shape)
			return undefined;

		const origin = shape.origin ?? { x: shape.x ?? 0, y: shape.y ?? 0 };
		const reach = shape.length ?? shape.radius ?? 0;
		const direction = shape.rotation ?? 0;

		switch (key) {
			case "center": {
				const center = shape.center ?? region.object?.center;
				return center ? { x: center.x, y: center.y } : undefined;
			}
			case "origin":
				return { x: origin.x, y: origin.y };
			case "end": {
				if (!DIRECTED_SHAPES.has(shape.type))
					return undefined;
				const radians = Math.toRadians(direction);
				return { x: origin.x + Math.cos(radians) * reach, y: origin.y + Math.sin(radians) * reach };
			}
			case "direction":
				return direction;
			case "distance":
				return reach / (region.parent?.grid?.size ?? canvas.grid.size);
			case "shape":
				// pf2e records the area type (burst, cone, emanation, line) apart from the core shape.
				return (region as unknown as { areaShape?: string }).areaShape ?? shape.type;
		}
		return undefined;
	}
}

export { TemplateInfoNode };
