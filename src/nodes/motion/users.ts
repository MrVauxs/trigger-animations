import type { TriggerEngine as T } from "trigger-engine/types";
import { MotionModifierNode } from "./base";

interface TInputs {
	locally: boolean;
	users: User[];
}

class MotionUsersNode extends MotionModifierNode<TInputs> {
	static override get type() {
		return "motion-users";
	}

	static override get aliases(): string[] {
		return ["locally", "forUsers"];
	}

	override get icon() {
		// Uses Font Awesome Pro unicode, top right corner.
		return { unicode: "\uF0C0" };
	}

	static override get defineInputs(): T.InputEntrySchemaSource[] | null {
		return [
			this.motionInput,
			{ key: "locally", type: "boolean", ...this.io("locally") },
			{ key: "users", type: "user", isArray: true, ...this.io("users") },
		];
	}

	protected override async apply(section: MotionSection): Promise<void> {
		if (await this.getInputValue("locally"))
			section.locally(true);

		const users = await this.getInputValue("users");
		if (users?.length) {
			const ids = users.map(u => u?.id).filter((id): id is string => !!id);
			if (ids.length)
				section.forUsers(ids);
		}
	}
}

export { MotionUsersNode };
