<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Header from '#lib/components/Header.svelte';
	import UserHeader from '#lib/components/UserHeader.svelte';
	import LanguageSelector from '#lib/components/LanguageSelector.svelte';
	import { languageStore } from '#lib/stores/language.svelte.ts';
	import { m, mementoLang } from '#lib/js/mementoI18n.ts';
	import { maybeSyncOffline } from '#lib/memento/offline.ts';
	import { onMount } from 'svelte';
	import WifiOff from '@lucide/svelte/icons/wifi-off';
	import Search from '@lucide/svelte/icons/search';
	import Briefcase from '@lucide/svelte/icons/briefcase';
	import Building from '@lucide/svelte/icons/building-2';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import BellRing from '@lucide/svelte/icons/bell-ring';
	import Settings from '@lucide/svelte/icons/settings';

	let { data, children } = $props();
	const user = $derived(data.session?.user);
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);

	const home = resolve('/memento');
	const settings = resolve('/memento/settings');
	const projectsUrl = resolve('/memento/projects');
	const companiesUrl = resolve('/memento/companies');
	const eventsUrl = resolve('/memento/events');
	const upcomingUrl = resolve('/memento/upcoming');
	const path = $derived(page.url.pathname);

	// Offline: say so (read-only); online: keep this device's offline copy fresh.
	let online = $state(true);
	onMount(() => {
		online = navigator.onLine;
		const on = () => {
			online = true;
			maybeSyncOffline();
		};
		const off = () => (online = false);
		window.addEventListener('online', on);
		window.addEventListener('offline', off);
		maybeSyncOffline();
		return () => {
			window.removeEventListener('online', on);
			window.removeEventListener('offline', off);
		};
	});
</script>

<Header>
	{#snippet links()}
		<ul class="site_header">
			<li style="--active-fill: var(--nord8)">
				<a href={home} class={{ active: path === home || path.startsWith(home + '/c/') || path === home + '/new' }}>
					<Search size={16} strokeWidth={1.5} class="nav-icon" /><span class="nav-label">{t.nav_search}</span>
				</a>
			</li>
			<li style="--active-fill: var(--nord15)">
				<a href={projectsUrl} class={{ active: path.startsWith(projectsUrl) }}>
					<Briefcase size={16} strokeWidth={1.5} class="nav-icon" /><span class="nav-label">{t.nav_projects}</span>
				</a>
			</li>
			<li style="--active-fill: var(--nord12)">
				<a href={companiesUrl} class={{ active: path.startsWith(companiesUrl) }}>
					<Building size={16} strokeWidth={1.5} class="nav-icon" /><span class="nav-label">{t.nav_companies}</span>
				</a>
			</li>
			<li style="--active-fill: var(--nord7)">
				<a href={eventsUrl} class={{ active: path.startsWith(eventsUrl) }}>
					<CalendarDays size={16} strokeWidth={1.5} class="nav-icon" /><span class="nav-label">{t.events}</span>
				</a>
			</li>
			<li style="--active-fill: var(--nord11)">
				<a href={upcomingUrl} class={{ active: path.startsWith(upcomingUrl) }}>
					<BellRing size={16} strokeWidth={1.5} class="nav-icon" /><span class="nav-label">{t.upcoming}</span>
				</a>
			</li>
			<li style="--active-fill: var(--nord13)">
				<a href={settings} class={{ active: path === settings }}>
					<Settings size={16} strokeWidth={1.5} class="nav-icon" /><span class="nav-label">{t.nav_settings}</span>
				</a>
			</li>
		</ul>
	{/snippet}

	{#snippet language_selector_mobile()}
		<LanguageSelector {lang} />
	{/snippet}

	{#snippet language_selector_desktop()}
		<LanguageSelector {lang} />
	{/snippet}

	{#snippet right_side()}
		<UserHeader {user} />
	{/snippet}

	<div class="memento">
		{#if !online}<p class="offline" role="status"><WifiOff size={15} /> {t.offline_banner}</p>{/if}
		{@render children()}
	</div>
</Header>

<style>
	.memento {
		/* Names, years and section titles: a book serif, like an engraved
		   visiting card. Everything else stays on the site's sans stack. */
		--m-serif: 'Iowan Old Style', 'Palatino Linotype', Palatino, 'P052', 'URW Palladio L', 'Book Antiqua', Georgia, serif;
		/* Event-type hues. Aurora/frost accents read in both themes; they only
		   ever colour a dot, a rule or a tint — never text on a surface. */
		--m-ev-meeting: var(--nord10);
		--m-ev-call: var(--nord8);
		--m-ev-meal: var(--nord12);
		--m-ev-conference: var(--nord15);
		--m-ev-deal: var(--nord14);
		--m-ev-gift: var(--nord11);
		--m-ev-favour: var(--nord13);
		--m-ev-milestone: var(--nord7);
		--m-ev-other: var(--color-text-secondary);
		/* The index-card header rule. */
		--m-card-rule: var(--red);
		max-width: 1000px;
		margin-inline: auto;
		padding: 1.5rem 1rem 5rem;
		color: var(--color-text-primary);
	}
	.offline {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		margin: 0 0 1rem;
		padding: 0.45rem 0.8rem;
		border-radius: var(--radius-md);
		background: var(--color-bg-tertiary);
		color: var(--color-text-secondary);
		font-size: 0.85rem;
	}
	/* The search page carries a filter rail outside the content column on wide
	   screens, so its container grows by rail + gap instead of shrinking the grid. */
	@media (min-width: 1360px) {
		.memento:has(:global(.with-rail)) {
			max-width: calc(1000px + 17rem + 2.5rem);
		}
	}

	:global(.memento h1),
	:global(.memento h2),
	:global(.memento h3) {
		font-family: var(--m-serif);
		font-weight: 600;
		letter-spacing: -0.005em;
	}
	:global(.memento h1) {
		font-size: clamp(1.9rem, 1.4rem + 2vw, 2.6rem);
		line-height: 1.1;
	}
	:global(.memento :focus-visible) {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}

	/* Event-type dot, coloured by data-type. */
	:global(.memento .m-dot) {
		display: inline-block;
		width: 0.6rem;
		height: 0.6rem;
		border-radius: 50%;
		flex: 0 0 auto;
		background: var(--m-ev, var(--m-ev-other));
	}
	:global(.memento [data-type='meeting']) { --m-ev: var(--m-ev-meeting); }
	:global(.memento [data-type='call']) { --m-ev: var(--m-ev-call); }
	:global(.memento [data-type='meal']) { --m-ev: var(--m-ev-meal); }
	:global(.memento [data-type='conference']) { --m-ev: var(--m-ev-conference); }
	:global(.memento [data-type='deal']) { --m-ev: var(--m-ev-deal); }
	:global(.memento [data-type='gift']) { --m-ev: var(--m-ev-gift); }
	:global(.memento [data-type='favour']) { --m-ev: var(--m-ev-favour); }
	:global(.memento [data-type='milestone']) { --m-ev: var(--m-ev-milestone); }

	/* Form sections: heading + hint in a left column, fields on the right,
	   a rule between sections — a form, not a stack of cards. */
	:global(.memento .m-fs) {
		display: grid;
		grid-template-columns: 13rem 1fr;
		gap: 0.5rem 2rem;
		padding: 1.4rem 0;
		border-top: 1px solid var(--color-border);
	}
	:global(.memento .m-fs:first-of-type) {
		border-top: none;
		padding-top: 0.25rem;
	}
	:global(.memento .m-fs > header h2) {
		font-size: 1.15rem;
		margin: 0 0 0.25rem;
	}
	:global(.memento .m-fs > header p) {
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-text-tertiary);
		line-height: 1.45;
	}
	:global(.memento .m-fs > .m-fs-body) {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	@media (max-width: 720px) {
		:global(.memento .m-fs) {
			grid-template-columns: 1fr;
		}
	}

	/* Shared form + card vocabulary for every Memento page. */
	:global(.memento .m-card) {
		background: var(--color-surface);
		border-radius: var(--radius-lg);
		padding: 1rem 1.1rem;
		box-shadow: var(--shadow-sm);
	}
	:global(.memento .m-section + .m-section) {
		margin-top: 1.25rem;
	}
	:global(.memento h2) {
		font-size: var(--text-lg, 1.15rem);
		margin: 0 0 0.75rem;
	}
	:global(.memento .m-field) {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		min-width: 0;
	}
	:global(.memento .m-field > span),
	:global(.memento .m-label) {
		font-size: 0.8rem;
		color: var(--color-text-secondary);
		font-weight: 500;
	}
	:global(.memento .m-hint) {
		font-size: 0.75rem;
		color: var(--color-text-tertiary);
	}
	:global(.memento input:not([type='checkbox']):not([type='file'])),
	:global(.memento select),
	:global(.memento textarea) {
		background: var(--color-bg-tertiary);
		border: 1px solid var(--color-border);
		color: var(--color-text-primary);
		border-radius: var(--radius-md);
		padding: 0.5rem 0.65rem;
		font: inherit;
		min-width: 0;
		width: 100%;
		box-sizing: border-box;
	}
	:global(.memento textarea) {
		resize: vertical;
		min-height: 6rem;
	}
	:global(.memento .m-grid) {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: 0.75rem;
	}
	:global(.memento .m-row) {
		display: flex;
		gap: 0.5rem;
		align-items: flex-end;
		flex-wrap: wrap;
	}
	:global(.memento .m-btn) {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		border: 1px solid var(--color-border);
		background: var(--color-bg-secondary);
		color: var(--color-text-primary);
		border-radius: var(--radius-pill);
		padding: 0.45rem 0.9rem;
		font: inherit;
		font-size: 0.9rem;
		cursor: pointer;
		text-decoration: none;
		transition: background var(--transition-fast);
	}
	:global(.memento .m-btn:hover) {
		background: var(--color-bg-elevated);
	}
	:global(.memento .m-btn.primary) {
		background: var(--color-primary);
		border-color: var(--color-primary);
		color: var(--color-text-on-primary);
	}
	:global(.memento .m-btn.primary:hover) {
		background: var(--color-primary-hover);
	}
	:global(.memento .m-btn.danger) {
		color: var(--red);
	}
	:global(.memento .m-btn:disabled) {
		opacity: 0.6;
		cursor: default;
	}
	:global(.memento .m-btn.icon) {
		padding: 0.4rem;
	}
	:global(.memento .m-tag) {
		display: inline-block;
		padding: 0.15rem 0.55rem;
		border-radius: var(--radius-pill);
		background: var(--color-bg-tertiary);
		color: var(--color-text-secondary);
		font-size: 0.78rem;
	}
	/* Tag colours: a hue from the tag's name (see tagHue), at one fixed
	   lightness per theme in OKLCH, so no tag shouts louder than another. */
	:global(.memento .hued) {
		--tag-bg: light-dark(oklch(0.93 0.05 var(--tag-h)), oklch(0.34 0.06 var(--tag-h)));
		--tag-fg: light-dark(oklch(0.4 0.11 var(--tag-h)), oklch(0.88 0.08 var(--tag-h)));
		--tag-solid: light-dark(oklch(0.55 0.13 var(--tag-h)), oklch(0.74 0.11 var(--tag-h)));
	}
	:global(.memento .m-tag.hued) {
		background: var(--tag-bg);
		color: var(--tag-fg);
		font-weight: 500;
	}
	:global(.memento a.m-tag.hued) {
		text-decoration: none;
		transition: scale var(--transition-fast);
	}
	:global(.memento a.m-tag.hued:hover) {
		scale: 1.05;
	}
	@media (prefers-reduced-motion: reduce) {
		:global(.memento a.m-tag.hued:hover) {
			scale: none;
		}
	}
	:global(.memento .m-muted) {
		color: var(--color-text-secondary);
	}
	:global(.memento .m-error) {
		color: var(--red);
		font-size: 0.9rem;
	}
	:global(.memento a.m-link) {
		color: var(--color-primary);
		text-decoration: none;
	}
	:global(.memento a.m-link:hover) {
		text-decoration: underline;
	}
</style>
