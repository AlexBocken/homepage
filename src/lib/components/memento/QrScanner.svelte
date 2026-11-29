<script lang="ts">
	import { onMount } from 'svelte';
	import X from '@lucide/svelte/icons/x';

	/**
	 * Scan a QR code with the camera (e.g. someone's LinkedIn QR at an event).
	 * Uses the browser's BarcodeDetector when it reads QR codes, otherwise the
	 * ZXing ponyfill the site already ships (same wasm as the food scanner).
	 * Calls `onresult` once with the decoded text.
	 */
	let {
		onresult,
		onclose,
		labels
	}: {
		onresult: (text: string) => void;
		onclose: () => void;
		labels: { close: string; hint: string; noCamera: string; failed: string };
	} = $props();

	let video = $state<HTMLVideoElement>();
	let errorMsg = $state('');
	let stream: MediaStream | null = null;
	let timer: ReturnType<typeof setTimeout> | null = null;
	let stopped = false;

	type Detector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

	async function detector(): Promise<Detector> {
		const BD = (globalThis as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> } })
			.BarcodeDetector;
		try {
			if (BD && (await BD.getSupportedFormats()).includes('qr_code')) return new BD({ formats: ['qr_code'] });
		} catch {
			// fall through to ZXing
		}
		const mod = (await import('barcode-detector/ponyfill')) as unknown as {
			prepareZXingModule: (o: unknown) => Promise<unknown>;
			BarcodeDetector: new (o: { formats: string[] }) => Detector;
		};
		const resp = await fetch('/fitness/zxing_reader.wasm');
		if (!resp.ok) throw new Error(`wasm ${resp.status}`);
		await mod.prepareZXingModule({ overrides: { wasmBinary: await resp.arrayBuffer() }, fireImmediately: true });
		return new mod.BarcodeDetector({ formats: ['qr_code'] });
	}

	async function start() {
		if (!globalThis.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
			errorMsg = labels.noCamera;
			return;
		}
		try {
			stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
			if (stopped || !video) return stop();
			video.srcObject = stream;
			await video.play();
			const det = await detector();
			const tick = async () => {
				if (stopped || !video) return;
				try {
					const codes = video.readyState >= 2 ? await det.detect(video) : [];
					const hit = codes.find((c) => c.rawValue)?.rawValue;
					if (hit) {
						stop();
						onresult(hit);
						return;
					}
				} catch {
					// a frame that couldn't be read; try the next
				}
				timer = setTimeout(tick, 250);
			};
			tick();
		} catch (e) {
			errorMsg = `${labels.failed} (${e instanceof Error ? e.message : String(e)})`;
		}
	}

	function stop() {
		stopped = true;
		if (timer) clearTimeout(timer);
		stream?.getTracks().forEach((tr) => tr.stop());
		stream = null;
	}

	// Camera on while the scanner is open, off as soon as it closes.
	onMount(() => {
		start();
		return stop;
	});
</script>

<div class="scanner" role="dialog" aria-modal="true" aria-label={labels.hint}>
	<video bind:this={video} playsinline muted></video>
	<span class="frame" aria-hidden="true"></span>
	<p class="hint">{errorMsg || labels.hint}</p>
	<button type="button" class="close" aria-label={labels.close} onclick={() => (stop(), onclose())}><X size={22} /></button>
</div>

<style>
	.scanner {
		position: fixed;
		inset: 0;
		z-index: 200;
		background: #000;
		display: grid;
		place-items: center;
	}
	video {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	/* Aim here. */
	.frame {
		position: absolute;
		width: min(65vw, 18rem);
		aspect-ratio: 1;
		border: 3px solid rgb(255 255 255 / 0.85);
		border-radius: var(--radius-lg);
		box-shadow: 0 0 0 100vmax rgb(0 0 0 / 0.35);
	}
	.hint {
		position: absolute;
		bottom: 2.5rem;
		left: 1rem;
		right: 1rem;
		margin: 0;
		text-align: center;
		color: #fff;
		font-size: 0.95rem;
	}
	.close {
		position: absolute;
		top: 1rem;
		right: 1rem;
		width: 2.75rem;
		height: 2.75rem;
		display: grid;
		place-items: center;
		border: none;
		border-radius: 50%;
		background: rgb(255 255 255 / 0.9);
		color: #2e3440;
		cursor: pointer;
	}
</style>
