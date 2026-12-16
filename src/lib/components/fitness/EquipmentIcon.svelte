<script>
	import Cable from '@lucide/svelte/icons/cable';
	import Cog from '@lucide/svelte/icons/cog';
	import Dumbbell from '@lucide/svelte/icons/dumbbell';
	import PersonStanding from '@lucide/svelte/icons/person-standing';
	import Shapes from '@lucide/svelte/icons/shapes';
	import Weight from '@lucide/svelte/icons/weight';

	/** @type {{ equipment: string, size?: number, strokeWidth?: number }} */
	let { equipment, size = 14, strokeWidth = 2.2 } = $props();

	/** By the catalogue's own words, not the translated ones. @type {Record<string, typeof Cable>} */
	const ICONS = {
		barbell: Weight,
		dumbbell: Dumbbell,
		'body weight': PersonStanding,
		cable: Cable,
		machine: Cog
	};
	const Icon = $derived(ICONS[equipment] ?? Shapes);
</script>

<Icon {size} {strokeWidth} />
