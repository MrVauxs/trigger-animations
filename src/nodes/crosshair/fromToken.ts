import type { CrosshairBuilder } from "$lib/crosshairBuilder";
import type { TriggerEngine as T } from "trigger-engine/types";
import { moduleWarn } from "$lib/utils";
import { CrosshairModifierNode } from "./base";

interface TInputs {
	token?: TargetDocuments;
}

class CrosshairFromTokenNode extends CrosshairModifierNode<TInputs> {
	static override get type() {
		return "cross-from-token";
	}

	static override get aliases(): string[] {
		return ["fromToken", "token"];
	}

	override get icon() {
		// Uses Font Awesome Pro unicode, top right corner.
		return { unicode: "\uF2BD" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			this.crosshairInput,
			{ key: "token", type: "target", ...this.io("token") },
		];
	}

	protected override async apply(crosshair: CrosshairBuilder): Promise<void> {
		const target = await this.getInputValue("token");
		const token: TokenDocument | undefined = this.getTargetToken(target) ?? await target?.actor?.getTokenDocument();
		if (!token) {
			moduleWarn(`[${this.type}] no token or actor connected; skipping`);
			return;
		}

		const { width, height, ring, texture } = token;
		const grid = token.parent?.grid ?? canvas.grid;
		const { VERTEX, CENTER } = CONST.GRID_SNAPPING_MODES;

		crosshair.type("circle");
		crosshair.distance((width * grid.distance) / 2);
		crosshair.snapPosition(width % 2 === 0 ? VERTEX : CENTER);
		const src = (ring.enabled && ring.subject.texture) || texture.src;
		let scale = Math.abs(texture.scaleX) || 1;
		if (ring.enabled && token.hasDistinctSubjectTexture && CONFIG.Token.ring.isGridFitMode)
			scale *= CONFIG.Token.ring.ringClass.getRingDataBySize(Math.min(width, height)).subjectScaleAdjustment ?? 1;
		if (src)
			crosshair.texture(src, { scale, mirror: { x: texture.scaleX < 0, y: texture.scaleY < 0 } });
		if (token.rotation && !token.lockRotation)
			crosshair.direction(token.rotation);
	}
}

export { CrosshairFromTokenNode };
