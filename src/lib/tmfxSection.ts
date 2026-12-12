import type { AnyDocument, TMFXPreset } from "$lib/tmfxRegistry";
import { acquire, filterKey, hasFilter, leaseIds, owns, release, whenReleased } from "$lib/tmfxRegistry";
import { devLog, moduleError, moduleWarn } from "$lib/utils";

// This entire file could probably be moved to its own module somewhere in the future.
// Who knows. Vauxs would probably sooner make his own version of TMFX.

export const TMFX_SECTION = "tokenMagic";

export type TokenMagicAction = "add" | "release";

export interface TokenMagicSectionOptions {
	action?: TokenMagicAction;
	/** UUID of the token or region document the filter sits on. */
	uuid?: string;
	filterId?: string;
	/** Keeps nodes sharing a `filterId` from releasing each other's claim. A hand-typed Remove has none. */
	leaseId?: string;
	/** Resolved preset object; `togglePreset` needs it for both add and remove. */
	preset?: TMFXPreset;
	/** Force the client-only filter, whatever the Sequence itself does. */
	local?: boolean;
	/** Whether the containing Sequence waits for this section to finish. */
	waitUntilFinished?: boolean;
	/** Keep the filter after the Sequence ends. */
	persist?: boolean;
	duration?: number;
	/** UUIDs whose deletion releases the filter. */
	tieTo?: string[];
}

interface SerializedTokenMagicSection extends Record<string, unknown> {
	type: string;
	tokenMagic: TokenMagicSectionOptions;
}

/** Sequencer's typings expose `BaseSection` as an instance and leave out the protected members we override. */
interface SequencerBaseSection {
	sequence: Sequence;
	_waitUntilFinished: boolean;
	/* eslint-disable ts/method-signature-style -- a class may only override methods declared as methods (TS2425). */
	run(): Promise<void>;
	_serialize(): Promise<Record<string, unknown>>;
	_deserialize(data: Record<string, unknown>): unknown;
	_abortSection(): void;
	/* eslint-enable ts/method-signature-style */
}

interface SequencerBaseSectionConstructor {
	new (sequence: Sequence): SequencerBaseSection;
	niceName: string;
}

declare global {
	interface Sequence {
		/** Set by `play({ local })` and forced on by `fromJSON`. */
		local?: boolean;
		/** The same flag under its name in older Sequencer builds. */
		localOnly?: boolean;
		/** Registered by {@link registerTokenMagicSection}. */
		tokenMagic: (options?: TokenMagicSectionOptions) => Sequence;
	}
}

let registered = false;

export function registerTokenMagicSection(): void {
	if (registered || typeof Sequencer === "undefined")
		return;
	try {
		Sequencer.SectionManager.registerSection(
			"trigger-animations",
			TMFX_SECTION,
			createTokenMagicSection() as unknown as AnySection,
		);
		registered = true;
	} catch (e) {
		moduleError(`[tmfx] could not register the "${TMFX_SECTION}" section`, e);
	}
}

function createTokenMagicSection(): SequencerBaseSectionConstructor {
	const BaseSection = Sequencer.BaseSection as unknown as SequencerBaseSectionConstructor;

	return class TokenMagicSection extends BaseSection {
		static override niceName = "Token Magic FX";

		/** Not `#private`, because `Sequence.addSequence` re-homes sections with `Object.assign`, which skips private fields. */
		_options: TokenMagicSectionOptions = {};

		/** `fromJSON` builds the section with no arguments before `_deserialize` runs. */
		constructor(sequence: Sequence, options: TokenMagicSectionOptions = {}) {
			super(sequence);
			this._options = options;
			this._syncWait();
		}

		get _awaitsLifetime(): boolean {
			return this._options.action === "add" && (!!this._options.persist || (this._options.duration ?? 0) > 0);
		}

		_syncWait(): void {
			this._waitUntilFinished = !!this._options.waitUntilFinished;
		}

		get _key(): string {
			return filterKey(this._options.uuid ?? "", this._options.filterId ?? "");
		}

		/** Client-only unless the Sequence goes out to everyone. Remote plays force it on, so each client paints its own sprite filter. */
		get _transient(): boolean {
			return !!(this._options.local || this.sequence.local || this.sequence.localOnly);
		}

		_resolvePlaceable(): AnyDocument | undefined {
			const doc = this._options.uuid ? fromUuidSync(this._options.uuid) as AnyDocument | null : null;
			if (!doc?.documentName) {
				moduleWarn(`[tmfx] could not resolve ${this._options.uuid || "an empty uuid"}`);
				return undefined;
			}
			return doc;
		}

		override async run(): Promise<void> {
			const { action = "add", filterId, leaseId } = this._options;
			if (!filterId || (action === "add" && !leaseId)) {
				moduleWarn(`[tmfx] incomplete section`, this._options);
				return;
			}
			if (action === "add")
				await this._add(leaseId!);
			else
				await this._release(leaseId, leaseId ? "Sequence ended" : "Remove node");
		}

		async _add(leaseId: string): Promise<void> {
			const { preset, filterId, duration, tieTo } = this._options;
			const placeable = this._resolvePlaceable();
			if (!placeable || !preset || !filterId)
				return;

			const applied = await acquire(leaseId, {
				placeable,
				preset,
				filterId,
				transient: this._transient,
				duration,
				tieTo,
			});

			if (applied && this._awaitsLifetime)
				await whenReleased(this._key, leaseId);
		}

		async _release(leaseId: string | undefined, reason: string): Promise<void> {
			const key = this._key;

			if (leaseId) {
				if (owns(key, leaseId))
					await release(key, leaseId, reason);
				else
					devLog(`[tmfx] nothing of ours left on "${key}" (${reason})`);
				return;
			}

			// Hand-typed inputs don't say who added the filter, so only remove it if ours is the single claim.
			const { filterId, preset } = this._options;
			const claims = leaseIds(key);
			if (claims.length === 1) {
				await release(key, claims[0]!, reason);
				return;
			}

			const placeable = this._resolvePlaceable();
			const where = placeable?.uuid ?? this._options.uuid;
			if (claims.length > 1) {
				moduleWarn(`[tmfx] "${filterId}" on ${where} is held by ${claims.length} nodes; connect the Filter output to remove one`);
			} else if (placeable && preset && filterId && hasFilter(placeable, filterId, this._transient)) {
				moduleWarn(`[tmfx] "${filterId}" on ${where} was not applied by this node; leaving it alone`);
			} else {
				moduleWarn(`[tmfx] "${filterId}" is not on ${where}; nothing to remove`);
			}
		}

		/** `_abort()` never runs queued sections, so both halves clean up here. Called in a sync loop, so don't await. */
		override _abortSection(): void {
			super._abortSection();
			const { leaseId } = this._options;
			if (leaseId)
				void this._release(leaseId, "Sequence aborted");
		}

		override async _serialize(): Promise<SerializedTokenMagicSection> {
			return {
				...await super._serialize(),
				type: TMFX_SECTION,
				tokenMagic: this._options,
			};
		}

		override _deserialize(data: Record<string, unknown>): this {
			super._deserialize(data);
			this._options = (data.tokenMagic ?? {}) as TokenMagicSectionOptions;
			this._syncWait();
			return this;
		}
	};
}
