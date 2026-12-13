<script>
	import { onMount } from "svelte";

	// `blur` is the recipe image's placeholder data: URI (see #lib/server/lqip);
	// it replaced the dominant-colour hex this used to take.
	let { src, blur = '', alt = "", transitionName = '', children } = $props();

	let isredirected = $state(false);

	onMount(() => {
		fetch(src, { method: 'HEAD' })
		  .then(response => {
			isredirected = response.redirected
		    })
	})

	function show_dialog_img(){
		if(isredirected){
			return
		}
		/** @type {HTMLDialogElement} */(document.querySelector("#img_carousel")).showModal();
	}
	function close_dialog_img(){
		/** @type {HTMLDialogElement} */(document.querySelector("#img_carousel")).close();
	}
	import Cross from "#lib/assets/icons/Cross.svelte";
	import "#lib/css/action_button.css";
	import "#lib/css/shake.css";
	import { do_on_key } from "#lib/components/recipes/do_on_key.js";
</script>
<style>
:root {
  --scale: 0.3;
  --space: 10vw;
  --font-primary: 'Lato', sans-serif;
  --font-heading: 'Playfair Display', serif;
}

@media (prefers-reduced-motion) {
  :root {
    --scale: 0;
  }
}

* {
  box-sizing: border-box;
}

.section {
  margin-bottom: -20vh;
  margin-top: calc(-3.5rem - 12px - env(safe-area-inset-top, 0px));
  transform-origin: center top;
  transform: scaleY(calc(1 - var(--scale)));
}

.section > * {
  transform-origin: center top;
  transform: scaleY(calc(1 / (1 - var(--scale))));
}

.content {
  position: relative;
  margin: 30vh auto 0;
}

.image-container {
  position: sticky;
  display: flex;
  align-items: center;
  justify-content: center;
  top: 0;
  height: max(55dvh, 540px);
  z-index: -10;
  margin: 0;
}

.image-wrap {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  margin-inline: auto;
  width: min(calc(1000px + 2rem), 100dvw);
  height: max(65dvh, 640px);
  overflow: hidden;
  background-color: var(--color-bg-elevated);
}

.image{
  display: block;
  position: absolute;
  top: 0;
  width: min(calc(1000px + 2rem), 100dvw);
  height: max(65dvh, 640px);
  object-fit: cover;
  object-position: 50% 20%;
  /* Placeholder + dither on the <img> itself: this element carries
     `view-transition-name` into the morph from the card, and a background left
     on the wrapper would stay behind while the photo flies. It is also the
     page's LCP image, so this is where a placeholder earns the most.
     `background-position` mirrors `object-position` so both crop alike. */
  background-image: var(--lqip-grain), var(--lqip, none);
  background-size: 96px 96px, cover;
  background-position: center, 50% 20%;
  background-repeat: repeat, no-repeat;
}

.image-container::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 0;
  height: 50%;
}
:global(h1){
	width: 100%;
}

/* DIALOG */
dialog{
	position: relative;
	background-color: unset;
	padding:0;
	max-height: 90vh;
	margin-inline: auto;
	overflow: visible;
	border: unset;
}
dialog img{
	max-width: calc(95vmin - 2rem);
	max-height: 95vmin; /* cannot use calc() for some reason */
}
dialog[open]::backdrop{
    animation: show 200ms ease forwards;
}
@keyframes show{
    from {
	backdrop-filter: blur(0px);
    }
    to {
	backdrop-filter: blur(10px);
    }
}
dialog button{
	position: absolute;
	top: -2rem;
	right: -2rem;
}
.zoom-in{
	cursor: zoom-in;
}

</style>
<section class="section">
    <figure class="image-container">
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
    	<div class:zoom-in={!isredirected} onclick={show_dialog_img}>
		<div class="image-wrap">
			<img
				class="image"
				{src}
				{alt}
				style:--lqip={blur ? `url("${blur}")` : null}
				style:view-transition-name={transitionName || null}
				fetchpriority="high"
			/>
		</div>
		<noscript>
			<div class="image-wrap">
				<img class="image" {src} {alt} style:--lqip={blur ? `url("${blur}")` : null}/>
			</div>
		</noscript>
	</div>
    </figure>
    <div class=content>{@render children()}</div>
</section>

<dialog id=img_carousel>
	<img {src} {alt}>
	<button class=action_button onkeydown={(event) => do_on_key(event, 'Enter', false, close_dialog_img)} onclick={close_dialog_img}>
		<Cross fill=white width=2rem height=2rem></Cross>
	</button>
</dialog>
