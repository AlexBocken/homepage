<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import Toggle from '#lib/components/Toggle.svelte';
	import EntityPicker, { type PickItem } from './EntityPicker.svelte';
	import { m, type MementoLang } from '#lib/js/mementoI18n.ts';

	/**
	 * Put a face from a group photo on a person: drag a square around the face,
	 * pick who it is, save. The box is kept in fractions of the image so the
	 * server can crop the full-resolution original. Arrow keys move the box,
	 * Shift + arrows resize it.
	 */
	let {
		src,
		items,
		lang,
		onsave,
		onclose
	}: {
		src: string;
		/** People to pick from — the event's own first. */
		items: PickItem[];
		lang: MementoLang;
		onsave: (contactId: string, box: { x: number; y: number; w: number; h: number }, primary: boolean) => Promise<void>;
		onclose: () => void;
	} = $props();

	const t = $derived(m[lang]);
	let img = $state<HTMLImageElement>();
	let box = $state<{ x: number; y: number; w: number; h: number } | null>(null);
	let who = $state<string[]>([]);
	let primary = $state(true);
	let saving = $state(false);
	let errorMsg = $state('');
	let drag: { x0: number; y0: number } | null = null;

	const ratio = () => (img ? img.clientWidth / img.clientHeight : 1);
	const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

	function point(e: PointerEvent) {
		const r = img!.getBoundingClientRect();
		return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
	}
	/** A square (in pixels) from the drag start towards the pointer, kept inside the image. */
	function square(x0: number, y0: number, x1: number, y1: number) {
		const rt = ratio();
		let side = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0) / rt); // in width fractions
		const dx = x1 >= x0 ? 1 : -1;
		const dy = y1 >= y0 ? 1 : -1;
		side = Math.min(side, dx > 0 ? 1 - x0 : x0, (dy > 0 ? 1 - y0 : y0) / rt);
		const w = side;
		const h = side * rt;
		return { x: dx > 0 ? x0 : x0 - w, y: dy > 0 ? y0 : y0 - h, w, h };
	}
	function down(e: PointerEvent) {
		if (!img) return;
		e.preventDefault();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		const p = point(e);
		drag = { x0: p.x, y0: p.y };
		box = { x: p.x, y: p.y, w: 0, h: 0 };
	}
	function move(e: PointerEvent) {
		if (!drag) return;
		const p = point(e);
		box = square(drag.x0, drag.y0, p.x, p.y);
	}
	function up() {
		drag = null;
		if (box && box.w < 0.02) box = null;
	}
	function key(e: KeyboardEvent) {
		if (!box) return;
		const step = 0.02;
		const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
		if (!d) return;
		e.preventDefault();
		if (e.shiftKey) {
			const grow = d[0] + -d[1];
			const w = clamp(box.w + grow * step, 0.03, 1 - box.x);
			box = { ...box, w, h: clamp(w * ratio(), 0.03, 1 - box.y) };
		} else {
			box = { ...box, x: clamp(box.x + d[0] * step, 0, 1 - box.w), y: clamp(box.y + d[1] * step, 0, 1 - box.h) };
		}
	}

	async function save() {
		if (!box || !who[0]) return;
		saving = true;
		errorMsg = '';
		try {
			await onsave(who[0], box, primary);
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : t.error_generic;
		} finally {
			saving = false;
		}
	}
</script>

<div class="overlay" role="dialog" aria-modal="true" aria-label={t.face_title}>
	<div class="panel">
		<header>
			<h2>{t.face_title}</h2>
			<button type="button" class="m-btn icon" aria-label={t.cancel} onclick={onclose}><X size={18} /></button>
		</header>
		<p class="hint">{box ? t.face_hint_picked : t.face_hint}</p>
		<div class="stage">
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="frame" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
				<img bind:this={img} {src} alt="" draggable="false" />
				{#if box}
					<!-- Focusable so the crop can be moved and resized from the keyboard. -->
					<button
						type="button"
						class="box"
						aria-label={t.face_box}
						onkeydown={key}
						style:left="{box.x * 100}%"
						style:top="{box.y * 100}%"
						style:width="{box.w * 100}%"
						style:height="{box.h * 100}%"
					></button>
				{/if}
			</div>
		</div>
		<div class="pick">
			{#if box && box.w > 0}
				<span
					class="preview"
					aria-hidden="true"
					style:background-image="url({src})"
					style:background-size="{100 / box.w}% {100 / box.h}%"
					style:background-position="{box.w < 1 ? (box.x / (1 - box.w)) * 100 : 0}% {box.h < 1 ? (box.y / (1 - box.h)) * 100 : 0}%"
				></span>
			{/if}
			<div class="who">
				<EntityPicker id="face-who" {items} bind:value={who} label={t.face_who} placeholder={t.picker_people} removeLabel={t.remove} suggestLabel={t.q_suggestions} max={6} />
				<Toggle bind:checked={primary} label={t.face_primary} />
			</div>
		</div>
		{#if errorMsg}<p class="m-error" role="alert">{errorMsg}</p>{/if}
		<div class="actions">
			<button type="button" class="m-btn" onclick={onclose}>{t.cancel}</button>
			<button type="button" class="m-btn primary" disabled={saving || !box || !who.length} onclick={save}>{saving ? t.saving : t.face_save}</button>
		</div>
	</div>
</div>

<style>
	.overlay {
		position: fixed;
		inset: 0;
		z-index: 150;
		display: grid;
		place-items: center;
		padding: 1rem;
		background: rgb(0 0 0 / 0.55);
	}
	.panel {
		width: min(100%, 52rem);
		max-height: calc(100dvh - 2rem);
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding: 1rem 1.1rem;
		background: var(--color-surface);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-lg);
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	h2 {
		margin: 0;
		font-size: 1.15rem;
	}
	.hint {
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-text-secondary);
	}
	.stage {
		display: grid;
		place-items: center;
		background: var(--color-bg-tertiary);
		border-radius: var(--radius-md);
	}
	.frame {
		position: relative;
		touch-action: none;
		cursor: crosshair;
		user-select: none;
		line-height: 0;
	}
	.frame img {
		display: block;
		max-width: 100%;
		max-height: 60dvh;
	}
	/* The crop: everything outside it dims. */
	.box {
		position: absolute;
		padding: 0;
		background: none;
		border: 2px solid #fff;
		border-radius: 4px;
		box-shadow: 0 0 0 100vmax rgb(0 0 0 / 0.45);
		pointer-events: none;
	}
	.box:focus-visible {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}
	.pick {
		display: flex;
		gap: 1rem;
		align-items: flex-start;
	}
	.preview {
		flex: 0 0 auto;
		width: 5rem;
		height: 5rem;
		border-radius: 50%;
		background-repeat: no-repeat;
		box-shadow: var(--shadow-sm);
	}
	.who {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		min-width: 0;
	}
	.actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
	}
</style>
