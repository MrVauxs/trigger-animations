interface NodeLike {
	type?: string;
}

interface TriggerLike {
	nodes?: (NodeLike | null)[];
}

type Migration = (trigger: TriggerLike) => TriggerLike;

function eachNode(migrate: (node: NodeLike) => NodeLike): Migration {
	return (trigger) => {
		if (!Array.isArray(trigger.nodes))
			return trigger;
		const nodes = trigger.nodes.map(node => node && migrate(node));
		return nodes.some((node, i) => node !== trigger.nodes![i]) ? { ...trigger, nodes } : trigger;
	};
}

const MIGRATIONS: Migration[] = [
	// 1.1.0, see executeAnimation.ts
	renameNode("execute-animation", "execute-animation-ta"),
];

function renameNode(from: string, to: string): Migration {
	return eachNode(node => node.type === from ? { ...node, type: to } : node);
}

export function migrateTrigger<T extends TriggerLike>(trigger: T): T {
	if (!trigger || typeof trigger !== "object")
		return trigger;
	return MIGRATIONS.reduce<TriggerLike>((data, migrate) => migrate(data), trigger) as T;
}

export function migrateTriggers<T extends TriggerLike>(triggers: T[]): T[] {
	const migrated = triggers.map(migrateTrigger);
	return migrated.some((trigger, i) => trigger !== triggers[i]) ? migrated : triggers;
}
