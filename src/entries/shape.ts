const { NodeEntry } = globalThis.triggerEngine;

declare global {
	/** A raw PIXI shape in scene coordinates, which Sequencer's `.mask()` takes directly. */
	type MaskShape = PIXI.Polygon | PIXI.Circle | PIXI.Rectangle;
}

class ShapeEntry extends NodeEntry<MaskShape> {
	static override get type() {
		return "shape";
	}

	static override get default() {
		return undefined;
	}

	/** The color of the node connection. */
	static override get color(): ColorSource {
		return "#8fbc3f";
	}

	static override isValidType(value: unknown): value is MaskShape {
		return value instanceof PIXI.Polygon || value instanceof PIXI.Circle || value instanceof PIXI.Rectangle;
	}
}

export { ShapeEntry };
