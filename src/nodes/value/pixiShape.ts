import type { TriggerEngine as T } from "trigger-engine/types";
import { devGroup, log } from "$lib/utils";

const { TriggerNode } = globalThis.triggerEngine;

type TState = "circle" | "rectangle" | "polygon" | "walls";
type WallType = "sight" | "sound" | "move" | "light";

interface TInputs {
	location?: PositionSource;
	offset: Point;
	gridUnits: boolean;
	radius: number;
	width: number;
	height: number;
	points: string;
	wallType: WallType;
}

interface TOutputs {
	shape?: MaskShape;
}

interface Origin {
	x: number;
	y: number;
	elevation?: number;
	/** Defaults to the token's scene Level. */
	level?: unknown;
}

const STATES = ["circle", "rectangle", "polygon", "walls"] as const satisfies TState[];

/**
 * Reads "x,y x,y ..." pairs. Commas, semicolons, whitespace and brackets all separate numbers,
 * so a JSON array of pairs works too.
 */
function parsePoints(raw: string | undefined): number[] | undefined {
	const numbers = (raw ?? "").split(/[\s,;[\]()]+/).filter(Boolean).map(Number);
	if (numbers.length < 6 || numbers.length % 2 || numbers.some(n => !Number.isFinite(n)))
		return undefined;
	return numbers;
}

/**
 * Builds a raw PIXI shape in scene coordinates for the Visibility node's Masks.
 *
 * The shape is made when the node is queried, which for the Visibility node is while the trigger runs,
 * so it stays where its Location was at that moment.
 */
class PixiShapeNode extends TriggerNode<never, TInputs, TOutputs, never, never, TState> {
	static override get type() {
		return "pixi-shape" as const;
	}

	static override get category() {
		return "value";
	}

	static override get aliases(): string[] {
		return ["pixiShape", "mask", "shape", "circle", "rectangle", "polygon", "walls", "lineOfSight", "computeWallPolygon"];
	}

	static override get states(): string[] | null {
		return [...STATES];
	}

	override get title(): string | null {
		return `${this.localize("title")} (${this.state})`;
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
		// Font Awesome Pro unicode (shapes), top right corner.
		return { unicode: "\uF61F" };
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
		const placement = (state: TState): T.InputEntrySchemaSource[] => [
			{ key: "location", type: "position", ...this.io("location"), state },
			{ key: "offset", type: "point", ...this.io("offset"), state },
			{ key: "gridUnits", type: "boolean", ...this.io("gridUnits"), state, field: { default: true } },
		];
		return [
			...placement("circle"),
			{ key: "radius", type: "number", ...this.io("radius"), state: "circle", field: { default: 1, min: 0, step: 0.1 } },
			...placement("rectangle"),
			{ key: "width", type: "number", ...this.io("width"), state: "rectangle", field: { default: 1, min: 0, step: 0.1 } },
			{ key: "height", type: "number", ...this.io("height"), state: "rectangle", field: { default: 1, min: 0, step: 0.1 } },
			...placement("polygon"),
			{ key: "points", type: "text", ...this.io("points"), state: "polygon" },
			...placement("walls"),
			{
				key: "wallType",
				type: "text",
				...this.io("wallType"),
				state: "walls",
				field: {
					type: "select",
					default: "sight",
					options: [
						{ value: "sight", label: "Sight" },
						{ value: "sound", label: "Sound" },
						{ value: "move", label: "Movement" },
						{ value: "light", label: "Light" },
					],
				},
			},
			// 0 means no limit, which Sequencer takes as a null radius.
			{ key: "radius", type: "number", ...this.io("wallRadius"), state: "walls", field: { default: 0, min: 0, step: 0.1 } },
		];
	}

	static override get defineOutputs(): T.OutputEntrySchemaSource[] | null {
		return [{ key: "shape", type: "shape", ...this.io("shape") }];
	}

	override async _query(key: string): Promise<MaskShape | undefined> {
		const g = devGroup(`[Query] ${this.type}`);
		const shape = await this.#build();
		g.log("PIXI Shape Node", { key, state: this.state, shape });
		g.end();
		return shape;
	}

	async #build(): Promise<MaskShape | undefined> {
		const unit = (await this.getInputValue("gridUnits")) ? canvas.grid.size : 1;
		const origin = await this.#origin(unit);
		if (!origin)
			return undefined;

		switch (this.state) {
			case "circle": {
				const radius = (await this.getInputValue("radius")) * unit;
				return radius > 0 ? new PIXI.Circle(origin.x, origin.y, radius) : undefined;
			}
			case "rectangle": {
				const width = (await this.getInputValue("width")) * unit;
				const height = (await this.getInputValue("height")) * unit;
				if (width <= 0 || height <= 0)
					return undefined;
				return new PIXI.Rectangle(origin.x - width / 2, origin.y - height / 2, width, height);
			}
			case "polygon": {
				const raw = await this.getInputValue("points");
				const points = parsePoints(raw);
				if (!points) {
					if (raw?.trim())
						log(`[${this.type}] Points need at least three x,y pairs of numbers, got "${raw}".`);
					return undefined;
				}
				return new PIXI.Polygon(points.map((n, i) => n * unit + (i % 2 ? origin.y : origin.x)));
			}
			case "walls": {
				const radius = (await this.getInputValue("radius")) * unit;
				try {
					// @ts-expect-error TODO: Fix Sequencer Types
					const polygon: PIXI.Polygon | null = Sequencer.Helpers.computeWallPolygon(
						{ x: origin.x, y: origin.y, elevation: origin.elevation },
						{ type: await this.getInputValue("wallType"), radius: radius > 0 ? radius : null, level: origin.level ?? null },
					);
					return polygon ?? undefined;
				} catch (e) {
					log(`[${this.type}] could not compute the wall polygon`, e);
					return undefined;
				}
			}
		}
		return undefined;
	}

	/** The Location's center plus Offset. With no Location, Offset alone is the center in scene coordinates. */
	async #origin(unit: number): Promise<Origin | undefined> {
		const location = await this.getInputValue("location");
		const base = location ? this.#resolve(location) : { x: 0, y: 0 };
		if (!base)
			return undefined;
		const offset = await this.getInputValue("offset");
		return { ...base, x: base.x + (offset?.x ?? 0) * unit, y: base.y + (offset?.y ?? 0) * unit };
	}

	#resolve(location: PositionSource): Origin | undefined {
		switch (location.kind) {
			case "point":
				return { x: location.x, y: location.y };
			case "target": {
				const token = this.getTargetToken({ actor: location.actor, token: location.token });
				if (!token)
					return undefined;
				const center = token.object?.center ?? {
					x: token.x + (token.width * canvas.grid.size) / 2,
					y: token.y + (token.height * canvas.grid.size) / 2,
				};
				return {
					x: center.x,
					y: center.y,
					elevation: token.elevation,
					// Levels only exist on v14, which the globals here do not type.
					level: (token as unknown as { level?: unknown }).level,
				};
			}
			case "region": {
				const bounds = location.region.object?.bounds;
				return bounds ? { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 } : undefined;
			}
			case "name":
				log(`[${this.type}] "${location.name}" is a named location, which is only known once the Sequence plays. Connect a token, region or point instead.`);
				return undefined;
		}
	}
}

export { PixiShapeNode };
