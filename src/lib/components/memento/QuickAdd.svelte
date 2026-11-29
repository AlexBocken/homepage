<script lang="ts">
	import ActionButton from '$lib/components/ActionButton.svelte';

	/**
	 * The floating "+" in the corner (the site's ActionButton, as on the recipe
	 * pages): a link to a create page, or a button that opens an inline form.
	 */
	let { href, onclick, label }: { href?: string; onclick?: () => void; label: string } = $props();
</script>

<ActionButton {href} onclick={onclick ? () => onclick() : undefined} ariaLabel={label}>
	<svg class="icon_svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" aria-hidden="true"
		><path
			d="M256 80c0-17.7-14.3-32-32-32s-32 14.3-32 32V224H48c-17.7 0-32 14.3-32 32s14.3 32 32 32H192V432c0 17.7 14.3 32 32 32s32-14.3 32-32V288H400c17.7 0 32-14.3 32-32s-14.3-32-32-32H256V80z"
		/></svg
	>
</ActionButton>
