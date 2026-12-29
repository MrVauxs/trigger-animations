import type { TriggerEngine as T } from "trigger-engine/types";
import { migrateTriggers } from "$lib/migrations";
import { registerTokenMagicSection } from "$lib/tmfxSection";
import { devLog, log, moduleError } from "$lib/utils";
import { id, title } from "moduleJSON";
import { API } from "./api";
import { positionConvertors, sequenceConvertors } from "./entries/convertors";
import * as tEntries from "./entries/index";
import * as tHooks from "./hooks/index";
import * as tNodes from "./nodes/index";

type BuiltInKeys = { [k in T.TriggerApplicationCollection]: (typeof T.BuiltInApplication)[k][number][0][] };

// Sequencer puts its globals up on init, so setup is the safer.
Hooks.once("setup", () => registerTokenMagicSection());

Hooks.once("ready", async () => {
	const api = new API();
	await api.createJournalDatabase();
	triggerAnimations.api.setReady();
});

Hooks.on(
	"triggerEngine.registerApplication",
	(r: typeof T.TriggerApplication.register, builtInKeys: BuiltInKeys) => {
		try {
			const builtins: NonNullable<Parameters<typeof r>[2]>["builtins"] = {
				// hooks: true,
				entries: true,
				convertors: true,
				nodes: builtInKeys.nodes.filter(x => !x.includes("event") && x !== "execute-animation"),
			};

			devLog(
				"Registering trigger-animations application",
				{
					nodes: Object.keys(tNodes),
					hooks: Object.keys(tHooks),
					entries: Object.keys(tEntries),
					builtins,
				},
			);

			const { prepareTriggers } = r(id, "anim-trigger", {
				mode: "setting",
				setting: API.setting,
				background: {
					alpha: 0.04,
					heightRatio: 0.25,
					src: "modules/trigger-animations/assets/TA.webp",
				},
				entries: Object.values(tEntries) as (typeof T.NodeEntry)[],
				nodes: Object.values(tNodes) as (typeof T.TriggerNode)[],
				hooks: Object.values(tHooks),
				convertors: [...positionConvertors, ...sequenceConvertors],
				builtins,
			})!;
			API.prepareTriggers = prepareTriggers;
		} catch (e) {
			ui.notifications.error(`Failed to register ${title} application.`, { permanent: true });
			console.error(e);
		}
	},
);

Hooks.once("triggerEngine.registerTriggers", (registerTriggers) => {
	log(`Registering triggers for trigger-engine`);
	registerTriggers("trigger-engine", "pf2e-trigger", "modules/trigger-animations/dist/pf2e-trigger.json");

	const files: string[] = [];
	for (const mod of game.modules) {
		if (!mod.active)
			continue;
		const flag = (mod?.flags?.["trigger-animations"] as { triggers: string })?.triggers;
		if (!flag)
			continue;
		log(`Registering triggers for ${mod.id}`, flag);
		files.push(flag);
	}

	Promise.all(files.map(loadTriggersFile)).then((triggers) => {
		const moduleTriggers = triggers.flat();
		API.moduleTriggerIds = moduleTriggers.flatMap(trigger => trigger.id ?? []);
		registerTriggers(id, "anim-trigger", moduleTriggers);
		if (game.ready)
			API.prepareTriggers();
	});
});

async function loadTriggersFile(path: string): Promise<T.TriggerDataInput[]> {
	try {
		const json = await (await fetch(path)).json();
		return Array.isArray(json) ? migrateTriggers(json) : [];
	} catch (error) {
		moduleError(`Failed to load the triggers file ${path}`, error);
		return [];
	}
}
