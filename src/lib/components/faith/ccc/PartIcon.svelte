<script lang="ts">
	import { PART_ICON, PRAYING_HANDS } from './parts';

	type Props = { id: string; size?: number };
	const { id, size = 16 }: Props = $props();

	const Icon = $derived(id in PART_ICON ? PART_ICON[id as keyof typeof PART_ICON] : null);
</script>

{#if id === 'p4'}
	<!-- Filled where the others are drawn in outline, so a touch larger to weigh the same. -->
	<svg viewBox="0 0 640 512" width={size + 1} height={size + 1} fill="currentColor" aria-hidden="true"><path d={PRAYING_HANDS} /></svg>
{:else if Icon}
	<Icon {size} strokeWidth={2} aria-hidden="true" />
{/if}
