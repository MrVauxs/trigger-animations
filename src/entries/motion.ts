const { NodeEntry } = globalThis.triggerEngine;

class MotionEntry extends NodeEntry<MotionSection> {
	static override get type() {
		return "motion";
	}

	static override get default() {
		return undefined;
	}

	/** The color of the node connection. */
	static override get color(): ColorSource {
		return "#d6457a";
	}

	static override isValidType(value: unknown): boolean {
		return true;
	}
}

export { MotionEntry };
