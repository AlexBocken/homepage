<script lang="ts">
	import { slugParam } from '#lib/memento/slug.ts';
	import { resolve } from '$app/paths';
	import Avatar from '#lib/components/memento/Avatar.svelte';
	import CompanyMark from '#lib/components/memento/CompanyMark.svelte';
	import ReconnectActions from '#lib/components/memento/ReconnectActions.svelte';
	import FollowUpList from '#lib/components/memento/FollowUpList.svelte';
	import FollowUpForm from '#lib/components/memento/FollowUpForm.svelte';
	import NewsList from '#lib/components/memento/NewsList.svelte';
	import { worthMentioning } from '#lib/memento/news.ts';
	import { api } from '#lib/memento/api.ts';
	import { refreshAll } from '$app/navigation';
	import { languageStore } from '#lib/stores/language.svelte.ts';
	import { m, enumLabel, mementoLang } from '#lib/js/mementoI18n.ts';
	import { formatFuzzy } from '#lib/memento/fuzzyDate.ts';
	import { upcomingDates } from '#lib/memento/upcoming.ts';
	import { contactName, currentJobs, overdueDays, primaryPhoto, type ContactDTO } from '#lib/memento/types.ts';

	let { data } = $props();
	const lang = $derived(mementoLang(languageStore.value));
	const t = $derived(m[lang]);
	const fill = (s: string, n: number) => s.replace('{n}', String(n));

	const now = new Date();
	const people = $derived(data.contacts.map((c) => ({ _id: c._id, name: contactName(c), photo: primaryPhoto(c)?.file ?? null, archived: c.archived })));
	const openFollowUps = $derived(data.followUps.filter((f) => !f.done).length);
	let addingFollowUp = $state(false);
	const companyById = $derived(new Map(data.companies.map((c) => [c._id, c])));
	// News: "worth mentioning" (about people I know), everything new, pinned, or all recent.
	type NewsView = 'mentions' | 'new' | 'pinned' | 'all';
	const NEWS_PAGE = 8;
	const newsViews = $derived({
		mentions: worthMentioning(data.news, Infinity),
		new: data.news.filter((n) => n.status === 'new'),
		pinned: data.news.filter((n) => n.status === 'pinned'),
		all: data.news
	} satisfies Record<NewsView, typeof data.news>);
	const newsTabs = $derived<{ v: NewsView; label: string }[]>([
		{ v: 'mentions', label: t.worth_mentioning },
		{ v: 'new', label: t.news_tab_new },
		{ v: 'pinned', label: t.news_tab_pinned },
		{ v: 'all', label: t.news_tab_all }
	]);
	let pickedView = $state<NewsView | null>(null);
	// Until I pick one: the most useful non-empty view.
	const newsView = $derived<NewsView>(pickedView ?? (newsViews.mentions.length ? 'mentions' : newsViews.new.length ? 'new' : 'all'));
	let newsShown = $state(NEWS_PAGE);
	const newsItems = $derived(newsViews[newsView]);
	const unseen = $derived(newsItems.filter((n) => n.status === 'new'));
	function pickView(v: NewsView) {
		pickedView = v;
		newsShown = NEWS_PAGE;
	}
	async function allSeen() {
		await api('/news/seen', 'POST', { ids: unseen.map((n) => n._id) }).catch(() => {});
		await refreshAll();
	}
	const dates = $derived(upcomingDates(data.contacts, now, 30));
	const due = $derived(
		data.contacts
			.map((c) => ({ c, over: overdueDays(c, now, data.settings) }))
			.filter((x): x is { c: ContactDTO; over: number } => x.over !== null && x.over > 0)
			.sort((a, b) => b.over - a.over)
	);

	// The calendar leaf: day numeral and month for the next occurrence.
	const monthFmt = $derived(new Intl.DateTimeFormat(lang === 'de' ? 'de-CH' : 'en-GB', { month: 'short', timeZone: 'UTC' }));
	function leaf(inDays: number) {
		const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + inDays));
		return { day: d.getUTCDate(), month: monthFmt.format(d) };
	}
	const when = (d: number) => (d === 0 ? t.today_label : d === 1 ? t.tomorrow : fill(t.in_days, d));
	function jobOf(c: ContactDTO) {
		const job = currentJobs(c)[0];
		if (!job) return null;
		return { role: job.role, company: companyById.get(job.companyId) ?? null };
	}
	const lastLabel = (c: ContactDTO) =>
		c.lastContactAt ? formatFuzzy({ precision: 'day', start: c.lastContactAt, end: c.lastContactAt }, lang) : t.never_talked;
</script>

<svelte:head><title>{t.upcoming} · Memento</title></svelte:head>

<h1>{t.upcoming}</h1>

<section class="segment" aria-labelledby="dates-h">
	<h2 id="dates-h">{t.upcoming_dates} {#if dates.length}<span class="n">{dates.length}</span>{/if}</h2>
	{#if dates.length}
		<ul class="leaves">
			{#each dates as d (d.contact._id + d.kind + d.label)}
				{@const l = leaf(d.inDays)}
				<li>
					<a class={['leaf', d.kind, { today: d.inDays === 0 }]} href={resolve('/memento/c/[id]', { id: slugParam(d.contact._id, contactName(d.contact)) })}>
						<span class="page">
							<span class="month">{l.month}</span>
							<span class="day">{l.day}</span>
						</span>
						<span class="who">
							<Avatar file={primaryPhoto(d.contact)?.file} name={contactName(d.contact)} size={26} />
							<span class="name">{contactName(d.contact)}</span>
						</span>
						<span class="what">{d.label || enumLabel(t, 'dk_', d.kind)}{#if d.years}, {fill(t.turns, d.years)}{/if}</span>
						<span class="when">{when(d.inDays)}</span>
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="empty">{t.dates_empty}</p>
	{/if}
</section>

<section class="segment" aria-labelledby="fu-h">
	<div class="segment-head">
		<h2 id="fu-h">{t.followups} {#if openFollowUps}<span class="n">{openFollowUps}</span>{/if}</h2>
		{#if !addingFollowUp}<button type="button" class="m-btn" onclick={() => (addingFollowUp = true)}>+ {t.add_followup}</button>{/if}
	</div>
	{#if addingFollowUp}
		<FollowUpForm {people} {lang} onsaved={() => ((addingFollowUp = false), refreshAll())} oncancel={() => (addingFollowUp = false)} />
	{/if}
	{#if data.followUps.length}
		<FollowUpList items={data.followUps} {people} {lang} grouped />
	{:else if !addingFollowUp}
		<p class="empty">{t.followups_empty}</p>
	{/if}
</section>

<section class="segment" aria-labelledby="news-h">
	<div class="segment-head">
		<h2 id="news-h">{t.news} {#if newsViews.new.length}<span class="n">{newsViews.new.length}</span>{/if}</h2>
		{#if unseen.length}<button type="button" class="m-btn" onclick={allSeen}>{t.news_all_seen}</button>{/if}
	</div>
	<div class="segmented news-tabs" role="group" aria-label={t.news_view}>
		{#each newsTabs as tab (tab.v)}
			<button type="button" aria-pressed={newsView === tab.v} onclick={() => pickView(tab.v)}>
				{tab.label}{#if tab.v !== 'all' && newsViews[tab.v].length}<span class="count">{newsViews[tab.v].length}</span>{/if}
			</button>
		{/each}
	</div>
	{#if newsItems.length}
		<NewsList items={newsItems.slice(0, newsShown)} {people} companies={data.companies} {lang} showCompany />
		{#if newsItems.length > newsShown}
			<button type="button" class="m-btn more" onclick={() => (newsShown += NEWS_PAGE * 2)}>{fill(t.news_more, newsItems.length - newsShown)}</button>
		{/if}
	{:else}
		<p class="empty">{enumLabel(t, 'news_none_', newsView)}</p>
	{/if}
</section>

<section class="segment" aria-labelledby="due-h">
	<h2 id="due-h">{t.upcoming_reconnect} {#if due.length}<span class="n">{due.length}</span>{/if}</h2>
	{#if !data.settings.nudgesEnabled}
		<p class="empty">{t.upcoming_off} <a class="m-link" href={resolve('/memento/settings')}>{t.nav_settings}</a></p>
	{:else if due.length}
		<ul class="due">
			{#each due as x (x.c._id)}
				{@const job = jobOf(x.c)}
				<li>
					<a class="person" href={resolve('/memento/c/[id]', { id: slugParam(x.c._id, contactName(x.c)) })}>
						<Avatar file={primaryPhoto(x.c)?.file} name={contactName(x.c)} size={40} />
						<span class="text">
							<span class="name">{contactName(x.c)}</span>
							{#if job}
								<span class="job"><CompanyMark company={job.company} />{job.role}{job.role && job.company ? ` ${t.works_as} ` : ''}{job.company?.name ?? ''}</span>
							{/if}
							<span class="last">{t.last_talked} {lastLabel(x.c)}</span>
						</span>
					</a>
					<span class="over" title={fill(t.overdue_by, x.over)}>{x.over}<small>{t.days_short}</small></span>
					<span class="actions"><ReconnectActions contactId={x.c._id} {lang} compact /></span>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="empty">{t.reconnect_empty}</p>
	{/if}
	<p class="footnote">{t.upcoming_footnote} <a class="m-link" href={resolve('/memento/settings')}>{t.nav_settings}</a></p>
</section>

<style>
	h1 {
		margin: 0 0 0.25rem;
	}
	.segment {
		padding: 1.75rem 0 0.5rem;
	}
	.segment + .segment {
		margin-top: 1.25rem;
		border-top: 1px solid var(--color-border);
	}
	h2 {
		font-size: 1.35rem;
		margin: 0 0 1rem;
	}
	.segment-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
	}
	.n {
		font-size: 0.85rem;
		font-weight: 400;
		color: var(--color-text-tertiary);
		margin-left: 0.2rem;
	}
	.empty {
		color: var(--color-text-secondary);
		max-width: 38rem;
		line-height: 1.5;
		margin: 0;
	}

	/* News views: a segmented control, like the company page's watch setting. */
	.segmented {
		display: inline-flex;
		flex-wrap: wrap;
		background: var(--color-bg-tertiary);
		border-radius: var(--radius-md);
		padding: 2px;
		gap: 2px;
		margin-bottom: 0.5rem;
	}
	.segmented button {
		border: none;
		background: none;
		color: var(--color-text-secondary);
		border-radius: calc(var(--radius-md) - 2px);
		padding: 0.25rem 0.65rem;
		font: inherit;
		font-size: 0.82rem;
		cursor: pointer;
	}
	.segmented button:hover {
		color: var(--color-text-primary);
	}
	.segmented button[aria-pressed='true'] {
		background: var(--color-surface);
		color: var(--color-text-primary);
		box-shadow: var(--shadow-sm);
	}
	.count {
		margin-left: 0.35rem;
		color: var(--color-text-tertiary);
		font-variant-numeric: tabular-nums;
	}
	.more {
		margin-top: 0.75rem;
	}

	/* Birthdays and anniversaries as tear-off calendar leaves. */
	.leaves {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		/* Small enough that a phone shows two leaves per row. */
		grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
		gap: 1rem;
	}
	@media (min-width: 720px) {
		.leaves {
			grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr));
		}
	}
	.leaf {
		display: flex;
		flex-direction: column;
		height: 100%;
		box-sizing: border-box;
		padding: 0 0.85rem 0.8rem;
		background: var(--color-surface);
		border-top: 4px solid var(--m-card-rule);
		border-radius: 0 0 var(--radius-sm) var(--radius-sm);
		box-shadow: var(--shadow-sm);
		color: inherit;
		text-decoration: none;
		transition:
			scale var(--transition-normal),
			box-shadow var(--transition-normal);
	}
	.leaf.anniversary,
	.leaf.other {
		border-top-color: var(--color-primary);
	}
	.leaf:hover {
		scale: 1.02;
		box-shadow: var(--shadow-hover);
	}
	.page {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 0.55rem 0 0.6rem;
		margin-bottom: 0.6rem;
		border-bottom: 1px dashed var(--color-border);
	}
	.month {
		font-size: 0.8rem;
		color: var(--color-text-secondary);
	}
	.day {
		font-family: var(--m-serif);
		font-weight: 600;
		font-size: 2.6rem;
		line-height: 1;
		font-variant-numeric: lining-nums;
	}
	.leaf.today .day {
		color: var(--m-card-rule);
	}
	.leaf.today.anniversary .day,
	.leaf.today.other .day {
		color: var(--color-primary);
	}
	.leaf .who {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		min-width: 0;
	}
	.leaf .name {
		font-family: var(--m-serif);
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.what {
		margin-top: 0.3rem;
		font-size: 0.8rem;
		color: var(--color-text-secondary);
	}
	.when {
		margin-top: auto;
		padding-top: 0.4rem;
		font-size: 0.8rem;
		color: var(--color-text-tertiary);
	}
	.leaf.today .when {
		color: var(--color-text-primary);
		font-weight: 600;
	}

	/* Who to get back to: a quiet ruled list, most overdue first. */
	.due {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.due li {
		display: grid;
		grid-template-columns: 1fr auto auto;
		gap: 1.25rem;
		align-items: center;
		padding: 0.75rem 0;
		border-bottom: 1px solid var(--color-border);
	}
	.person {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-width: 0;
		color: inherit;
		text-decoration: none;
	}
	.person:hover .name {
		color: var(--color-primary);
	}
	.text {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.3;
	}
	.due .name {
		font-family: var(--m-serif);
		font-weight: 600;
		font-size: 1.05rem;
	}
	.job,
	.last {
		font-size: 0.82rem;
		color: var(--color-text-secondary);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.last {
		color: var(--color-text-tertiary);
	}
	.over {
		font-family: var(--m-serif);
		font-size: 1.35rem;
		font-weight: 600;
		color: var(--color-text-secondary);
		font-variant-numeric: lining-nums tabular-nums;
		text-align: right;
		white-space: nowrap;
	}
	.over small {
		font-family: var(--font-default, inherit);
		font-size: 0.72rem;
		font-weight: 400;
		margin-left: 0.25rem;
		color: var(--color-text-tertiary);
	}
	@media (max-width: 640px) {
		.due li {
			grid-template-columns: 1fr auto;
			gap: 0.5rem 1rem;
		}
		.actions {
			grid-column: 1 / -1;
			padding-left: 3.25rem;
		}
	}
	.footnote {
		margin-top: 1.25rem;
		font-size: 0.85rem;
		color: var(--color-text-secondary);
	}
	@media (prefers-reduced-motion: reduce) {
		.leaf {
			transition: none;
		}
		.leaf:hover {
			scale: none;
		}
	}
</style>
