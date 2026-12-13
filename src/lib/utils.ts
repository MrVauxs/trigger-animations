/* eslint-disable no-console */
import type Document from "@7h3laughingman/foundry-types/common/abstract/document.mjs";
import type BaseUser from "@7h3laughingman/foundry-types/common/documents/user.mjs";
import type { AnyDocument } from "./tmfxRegistry";

export function dev() {
	return import.meta.env.DEV
		|| !!(CONFIG.debug as any)["trigger-animations"]
		|| !!(CONFIG.debug as any).triggerAnimations;
}

export function i18n(str: string, format?: any) {
	return game.i18n.format(`trigger-animations.${str}`, format);
}

export function isValidUpdater(data: Document, update?: Record<string, unknown>): boolean {
	// V13 and earlier compatible
	const isThereAnActiveGM = game.users.activeGM;
	// No GM, see if you can do it yourself.
	if (!isThereAnActiveGM)
		return data.canUserModify(game.user as unknown as BaseUser, "update", update);
	// If there is a GM, you have to be the GM to update.
	return game.users.activeGM?.isSelf || false;
	// >V14
	return game.users.getDesignatedUser(u => data.canUserModify(u as unknown as BaseUser, "update", update))?.isSelf || false;
}

export function log(...args: unknown[]): void {
	console.log("\x1B[1;31mTrigger-Animations:", ...args);
}

export function devLog(...args: unknown[]): void {
	if (dev())
		log(...args);
}

export function moduleWarn(...args: unknown[]): void {
	console.warn("\x1B[1;31mTrigger-Animations:", ...args);
}

export function moduleError(...args: unknown[]): void {
	console.error("\x1B[1;31mTrigger-Animations:", ...args);
}

export function devGroup(s: string) {
	if (dev()) {
		console.groupCollapsed("\x1B[1;31mTrigger-Animations", s);
	}

	return {
		log: dev() ? console.log : () => { },
		end: dev() ? console.groupEnd : () => { },
	};
}

export function triggerIdOf(node: { triggerPath: string }): string {
	return node.triggerPath.slice(node.triggerPath.lastIndexOf(":") + 1);
}

export function toggleHook(type: "on" | "once", str: string, fn: (...args: any[]) => void) {
	let hook: number;
	return {
		activate: () => { hook = Hooks[type](str, fn); },
		deactivate: () => Hooks.off(str, hook),
	};
}

/** Resolves once `user` disconnects. Call `cancel` when you no longer care. */
export function whenUserDisconnects(user: User): { promise: Promise<void>; cancel: () => void } {
	let hook: number | undefined;
	const cancel = () => {
		if (hook !== undefined)
			Hooks.off("userConnected", hook);
		hook = undefined;
	};
	const promise = new Promise<void>((resolve) => {
		hook = Hooks.on("userConnected", (changed: User, connected: boolean) => {
			if (changed.id !== user.id || connected)
				return;
			cancel();
			resolve();
		});
	});
	return { promise, cancel };
}

export function getMajorMinor(version: string): string | null {
	if (typeof version !== "string")
		return null;
	const match = version.match(/^(\d+)\.(\d+)/);
	if (!match || !match[1] || !match[2])
		return null;
	return `${match[1]}.${match[2]}`;
}
/** Whether a PF2e degree of success ("failure", "criticalFailure", ...) counts as a miss. */
export function isMissOutcome(outcome: string | undefined): boolean {
	return !!outcome && outcome.toLowerCase().includes("fail");
}

export function resolveTiedDocument(
	node: { getTargetToken: (target: BaseTargetDocuments) => TokenDocument | undefined },
	value: unknown,
): AnyDocument | undefined {
	if (!value)
		return undefined;
	const candidate: any = typeof value === "string" ? fromUuidSync(value.trim()) : value;
	if (typeof candidate !== "object" || candidate === null)
		return undefined;
	const doc = candidate.document
		?? (candidate.documentName ? candidate : undefined)
		// Actor only when it has no token on the scene; tying to the token ends the effect with it.
		?? (candidate.actor instanceof Actor ? node.getTargetToken(candidate) ?? candidate.actor : undefined);
	return doc?.documentName ? doc : undefined;
}
