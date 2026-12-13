<script>
  import { onMount, onDestroy, untrack } from 'svelte';
  import { getShoppingSync } from '#lib/js/shoppingSync.svelte.ts';
  import { SHOPPING_CATEGORIES } from '#lib/data/shoppingCategoryItems.ts';
  import Plus from '@lucide/svelte/icons/plus';
  import ListX from '@lucide/svelte/icons/list-x';
  import Apple from '@lucide/svelte/icons/apple';
  import Beef from '@lucide/svelte/icons/beef';
  import Milk from '@lucide/svelte/icons/milk';
  import Croissant from '@lucide/svelte/icons/croissant';
  import Wheat from '@lucide/svelte/icons/wheat';
  import FlameKindling from '@lucide/svelte/icons/flame-kindling';
  import GlassWater from '@lucide/svelte/icons/glass-water';
  import Candy from '@lucide/svelte/icons/candy';
  import Bean from '@lucide/svelte/icons/bean';
  import Snowflake from '@lucide/svelte/icons/snowflake';
  import SprayCan from '@lucide/svelte/icons/spray-can';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Package from '@lucide/svelte/icons/package';
  import Search from '@lucide/svelte/icons/search';
  import Store from '@lucide/svelte/icons/store';
  import SyncIndicator from '#lib/components/fitness/SyncIndicator.svelte';
  import { flip } from 'svelte/animate';
  import { slide } from 'svelte/transition';
  import { SvelteSet } from 'svelte/reactivity';
  import catalogData from '#lib/data/shoppingCatalog.json';
  import iconCategoriesData from '#lib/data/shoppingIconCategories.json';

  import Share2 from '@lucide/svelte/icons/share-2';
  import CreditCard from '@lucide/svelte/icons/credit-card';
  import LoyaltyCards from '#lib/components/shopping/LoyaltyCards.svelte';

  import X from '@lucide/svelte/icons/x';

  import Copy from '@lucide/svelte/icons/copy';

  import Check from '@lucide/svelte/icons/check';
  import { page } from '$app/state';
  import { detectCospendLang, locale, categoryName, formatTTL as formatTTLi18n, ttlOptions, m } from '#lib/js/cospendI18n.ts';

  let { data } = $props();
  let user = $derived(data.session?.user?.nickname || 'guest');
  let shareToken = $derived(data.shareToken);
  let isGuest = $derived(!data.session);
  const sync = getShoppingSync();

  // Seed sync state immediately so SSR can render the list
  untrack(() => {
    if (data.initialList) {
      sync.seed(data.initialList, data.shareToken);
    }
  });

  const lang = $derived(detectCospendLang(page.url.pathname));
  const t = $derived(m[lang]);
  const loc = $derived(locale(lang));

  /** @type {Record<string, { icon: typeof Plus, color: string }>} */
  const categoryMeta = {
    'Obst & Gemüse':          { icon: Apple, color: 'var(--nord14)' },
    'Fleisch & Fisch':        { icon: Beef, color: 'var(--nord11)' },
    'Konserven':              { icon: Bean, color: 'var(--nord13)' },
    'Milchprodukte':          { icon: Milk, color: 'var(--nord9)' },
    'Brot & Backwaren':       { icon: Croissant, color: 'var(--nord12)' },
    'Pasta, Reis & Getreide': { icon: Wheat, color: 'var(--nord13)' },
    'Gewürze & Saucen':       { icon: FlameKindling, color: 'var(--nord11)' },
    'Getränke':               { icon: GlassWater, color: 'var(--nord10)' },
    'Süsses & Snacks':         { icon: Candy, color: 'var(--nord15)' },
    'Tiefkühl':               { icon: Snowflake, color: 'var(--nord9)' },
    'Haushalt':               { icon: SprayCan, color: 'var(--nord8)' },
    'Hygiene & Körperpflege': { icon: Sparkles, color: 'var(--nord15)' },
    'Sonstiges':              { icon: Package, color: 'var(--nord4)' },
  };

  /** @type {Record<string, string[]>} */
  const STORE_PRESETS = {
    'Coop Max-Bill Platz': [
      'Haushalt', 'Hygiene & Körperpflege', 'Gewürze & Saucen', 'Süsses & Snacks',
      'Getränke', 'Pasta, Reis & Getreide', 'Konserven', 'Brot & Backwaren', 'Milchprodukte',
      'Obst & Gemüse', 'Fleisch & Fisch', 'Tiefkühl', 'Sonstiges',
    ],
    'Migros Seebach': [
      'Obst & Gemüse', 'Fleisch & Fisch', 'Milchprodukte', 'Süsses & Snacks',
      'Getränke', 'Brot & Backwaren', 'Gewürze & Saucen', 'Pasta, Reis & Getreide',
      'Konserven', 'Haushalt', 'Hygiene & Körperpflege', 'Tiefkühl', 'Sonstiges',
    ],
  };
  const STORE_NAMES = Object.keys(STORE_PRESETS);

  let selectedStore = $state(STORE_NAMES[0]);
  let categoryOrder = $derived(STORE_PRESETS[selectedStore] || STORE_PRESETS[STORE_NAMES[0]]);

  /** @param {string} name */
  function setStore(name) {
    selectedStore = name;
    try { localStorage.setItem('shopping-store', name); } catch { /* ignore */ }
  }

  let newItemName = $state('');
  /** @type {HTMLInputElement | null} */
  let inputEl = $state(null);
  let categorizing = new SvelteSet();


  /**
   * Parse quantity + unit from item name.
   * "10L Milch" → { qty: "10L", name: "Milch" }
   * "3x Milch" → { qty: "3x", name: "Milch" }
   * "3 x Milch" → { qty: "3x", name: "Milch" }
   * "Milch, 3x" → { qty: "3x", name: "Milch" }
   * "Milch 3x" → { qty: "3x", name: "Milch" }
   * "500g Hackfleisch" → { qty: "500g", name: "Hackfleisch" }
   * "Milch" → { qty: null, name: "Milch" }
   * @param {string} raw
   * @returns {{ qty: string | null, name: string }}
   */
  /**
   * Title-case an entry as it is written: every word starts upper, the rest of
   * each word is left exactly as typed, so deliberate casing survives ("BBQ
   * Sauce", "H-Milch") while an all-lowercase entry comes out looking like the
   * rest of the list. A leading quantity ("500g milch") starts on a digit and is
   * therefore untouched. The categorizer lowercases its query, so this changes
   * nothing about icon or category matching.
   * @param {string} raw
   */
  function toTitleCase(raw) {
    return raw.replace(/(^|[\s\-/])(\p{L})/gu, (_, sep, letter) => sep + letter.toLocaleUpperCase(lang));
  }

  /** @param {string} raw */
  function parseQuantity(raw) {
    // Trailing: "Milch, 3x" or "Milch 3x" or "Milch, 500g"
    const trailingMatch = raw.match(/^(.+?)[,\s]+(\d+\s*[xX×]|\d+(?:\.\d+)?\s*(?:L|l|kg|g|ml|mL|st|St|Stk|stk|Pkg|pkg))\s*$/);
    if (trailingMatch) {
      return { qty: trailingMatch[2].replace(/\s+/g, ''), name: trailingMatch[1].trim() };
    }

    // Leading: "3x Milch" or "3 x Milch" or "10L Milch" or "500g Hackfleisch"
    const leadingMatch = raw.match(/^(\d+(?:\.\d+)?\s*[xX×]|\d+(?:\.\d+)?\s*(?:L|l|kg|g|ml|mL|st|St|Stk|stk|Pkg|pkg)?)\s+(.+)$/);
    if (leadingMatch) {
      const qtyRaw = leadingMatch[1].replace(/\s+/g, '');
      // Only treat bare numbers as quantity if followed by text (avoid stripping "7up")
      if (/[xX×LlgkmsSPp]/.test(qtyRaw) || /^\d+$/.test(qtyRaw)) {
        return { qty: qtyRaw, name: leadingMatch[2].trim() };
      }
    }

    return { qty: null, name: raw };
  }

  /**
   * The letter whose drawn tile stands in for an item with no icon of its own.
   *
   * Diacritics are folded first, because the tiles only run a–z: "Äpfel" has to
   * reach a.png rather than falling through to a bare glyph, and on a German list
   * that fallback was hitting umlauts constantly. If the first character still is
   * not a letter — "7up" — the first one that is stands in, which beats showing a
   * digit in a font.
   *
   * @param {string} name
   * @returns {string | null}
   */
  function iconLetter(name) {
    const folded = name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ß/g, 's') // ß-ok: folding an input someone may have typed, not our own prose
      .toLowerCase();
    return folded.match(/[a-z]/)?.[0] ?? null;
  }

  /**
   * Get icon URL for an item.
   *
   * `displayName` is the name with any quantity already stripped. Reading the raw
   * `item.name` instead meant "2 Milch" looked up 2.png, which does not exist, so
   * every item entered with a leading quantity lost its tile.
   *
   * @param {import('#lib/js/shoppingSync.svelte.ts').ShoppingItem} item
   * @param {string} displayName
   */
  function iconUrl(item, displayName) {
    if (item.icon) return `https://bocken.org/static/shopping-icons/${item.icon}.png`;
    const letter = iconLetter(displayName);
    return letter ? `https://bocken.org/static/shopping-icons/${letter}.png` : null;
  }

  // Group items by category, unchecked first within each group
  let groupedItems = $derived.by(() => {
    /** @type {Map<string, import('#lib/js/shoppingSync.svelte.ts').ShoppingItem[]>} */
    const groups = new Map();

    for (const item of sync.items) {
      let arr = groups.get(item.category);
      if (!arr) {
        arr = [];
        groups.set(item.category, arr);
      }
      arr.push(item);
    }

    for (const [, items] of groups) {
      items.sort((a, b) => Number(a.checked) - Number(b.checked));
    }

    const ordered = categoryOrder
      .filter(cat => groups.has(cat))
      .map(cat => ({ category: cat, items: groups.get(cat) ?? [] }));

    for (const [cat, items] of groups) {
      if (!categoryOrder.includes(cat)) {
        ordered.push({ category: cat, items });
      }
    }

    return ordered;
  });

  let checkedCount = $derived(sync.items.filter(i => i.checked).length);
  let totalCount = $derived(sync.items.length);

  onMount(() => {
    try {
      const saved = localStorage.getItem('shopping-store');
      if (saved && STORE_PRESETS[saved]) selectedStore = saved;
    } catch { /* ignore */ }

    if (data.initialList) {
      sync.connect(shareToken);
    } else {
      sync.init(shareToken);
    }
  });
  onDestroy(() => { sync.disconnect(); });

  async function addItem() {
    const name = toTitleCase(newItemName.trim());
    if (!name) return;

    sync.addItem(name, user);
    newItemName = '';
    inputEl?.focus();

    const addedItem = sync.items[sync.items.length - 1];
    if (!addedItem) return;

    const itemId = addedItem.id;
    categorizing.add(itemId);

    try {
      const cleanName = parseQuantity(name).name;
      console.log(`[shopping] Categorizing "${cleanName}" (item ${itemId})...`);
      const res = await fetch(sync.apiUrl('/api/cospend/list/categorize'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleanName })
      });
      console.log(`[shopping] Categorize response: ${res.status}`);
      if (res.ok) {
        const { category, icon } = await res.json();
        console.log(`[shopping] Got category=${category}, icon=${icon}, updating item ${itemId}`);
        sync.updateItemCategory(itemId, category, icon);
      } else {
        console.warn(`[shopping] Categorize failed: ${res.status} ${await res.text()}`);
      }
    } catch (err) {
      console.error('[shopping] Categorize error:', err);
    }

    categorizing.delete(itemId);
  }

  /** @param {KeyboardEvent} e */
  function onKeydown(e) {
    if (e.key === 'Enter') { e.preventDefault(); addItem(); }
  }

  // --- Long press edit ---

  /** @type {number | null} */
  let longPressTimer = $state(null);
  // When a long-press opens the edit modal, the finger is still down. The trailing
  // click on finger-lift would otherwise land on the freshly-rendered backdrop and
  // close the modal immediately (or toggle the item). Swallow that one click.
  let swallowNextClick = false;

  $effect(() => {
    /** @param {MouseEvent} e */
    function swallow(e) {
      if (!swallowNextClick) return;
      swallowNextClick = false;
      e.stopPropagation();
      e.preventDefault();
    }
    window.addEventListener('click', swallow, true); // capture: before backdrop/card
    return () => window.removeEventListener('click', swallow, true);
  });
  /** @type {import('#lib/js/shoppingSync.svelte.ts').ShoppingItem | null} */
  let editingItem = $state(null);
  let editName = $state('');
  let editQty = $state('');
  let editCategory = $state('');
  let editIcon = $state('');
  let iconSearch = $state('');
  let editSaving = $state(false);

  const allIcons = Object.entries(/** @type {Record<string, string>} */ (catalogData));
  const iconCategories = /** @type {Record<string, string>} */ (iconCategoriesData);

  /** Icons grouped by category, ordered by SHOPPING_CATEGORIES */
  const iconsByCategory = (() => {
    /** @type {Map<string, [string, string][]>} */
    const groups = new Map();
    for (const cat of SHOPPING_CATEGORIES) groups.set(cat, []);
    for (const [name, file] of allIcons) {
      const cat = iconCategories[name] || 'Sonstiges';
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat)?.push([name, file]);
    }
    return [...groups.entries()].filter(([, icons]) => icons.length > 0);
  })();

  // The icon set ships a plain letter tile per a–z (what `iconUrl` already falls
  // back to when an item has no icon). Offered as their own group so a name the
  // catalogue has nothing for can still be given a deliberate tile by hand.
  const ALPHABET = [...'abcdefghijklmnopqrstuvwxyz'];

  /** @type {HTMLDivElement | undefined} */
  let iconPickerEl = $state();
  /** @type {Record<string, HTMLDivElement | undefined>} */
  let iconGroupEls = $state({});

  /**
   * Bring a category's icons into view inside the picker. Scrolling the picker
   * itself (rather than scrollIntoView) keeps the modal around it still.
   * @param {string} cat
   */
  function scrollToIconGroup(cat) {
    const group = iconGroupEls[cat];
    if (!iconPickerEl || !group) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    iconPickerEl.scrollTo({ top: group.offsetTop, behavior: still ? 'auto' : 'smooth' });
  }

  // The modal builds a tile, so it shows the tile: name, quantity, icon and the
  // letter fallback resolve exactly as they will in the list the moment you save.
  let previewName = $derived.by(() => {
    const item = editingItem;
    return editName.trim() || (item ? parseQuantity(item.name).name : '');
  });
  let previewQty = $derived(editQty.trim());
  let previewIcon = $derived.by(() => {
    if (editIcon) return `https://bocken.org/static/shopping-icons/${editIcon}.png`;
    const item = editingItem;
    return item && previewName ? iconUrl({ ...item, icon: null }, previewName) : null;
  });

  let filteredIconGroups = $derived(
    iconSearch.trim()
      ? iconsByCategory
          .map(([cat, icons]) => /** @type {[string, [string,string][]]} */ ([cat, icons.filter(([name]) => name.toLowerCase().includes(iconSearch.trim().toLowerCase()))]))
          .filter(([, icons]) => icons.length > 0)
      : iconsByCategory
  );

  // Android hands the touch to the WebView's own gesture handling mid-hold — a
  // few px of thumb drift is read as the start of a scroll, and the icon is its
  // own long-press target — which fires pointercancel and used to kill the
  // timer, so long-press-to-edit almost never survived 500 ms on a phone. Only
  // real movement may cancel: a pointercancel/pointerleave while the finger has
  // effectively stayed put is the OS stealing the gesture, not the user
  // scrolling. Roughly Android's touch slop, in CSS px.
  const LONG_PRESS_SLOP_PX = 12;
  /** @type {{ x: number, y: number } | null} */
  let pressOrigin = null;
  let pressMoved = false;

  /**
   * @param {import('#lib/js/shoppingSync.svelte.ts').ShoppingItem} item
   * @param {PointerEvent} e
   */
  function startLongPress(item, e) {
    pressOrigin = { x: e.clientX, y: e.clientY };
    pressMoved = false;
    longPressTimer = window.setTimeout(() => {
      editingItem = item;
      const parsed = parseQuantity(item.name);
      editName = parsed.name;
      editQty = parsed.qty || '';
      editCategory = item.category;
      editIcon = item.icon || '';
      iconSearch = '';
      // Eat the click that fires when the finger lifts after this long-press, so
      // it doesn't immediately close the just-opened modal / toggle the item.
      swallowNextClick = true;
      // Safety: if no trailing click arrives (e.g. pointercancel), don't leave the
      // guard armed and swallow an unrelated later click.
      setTimeout(() => { swallowNextClick = false; }, 800);
    }, 500);
  }

  function cancelLongPress() {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
    pressOrigin = null;
  }

  /** Movement is the only thing that aborts a hold. @param {PointerEvent} e */
  function trackLongPress(e) {
    if (!longPressTimer || !pressOrigin) return;
    if (Math.hypot(e.clientX - pressOrigin.x, e.clientY - pressOrigin.y) > LONG_PRESS_SLOP_PX) {
      pressMoved = true;
      cancelLongPress();
    }
  }

  /** pointercancel / pointerleave: honour it only if the finger really moved. */
  function maybeCancelLongPress() {
    if (pressMoved) cancelLongPress();
  }

  function closeEdit() {
    editingItem = null;
    editSaving = false;
  }

  // --- Loyalty cards ---
  /** @type {'supercard' | 'cumulus' | null} */
  let activeCard = $state(null);
  const hasSupercard = $derived(!!data.loyalty?.hasSupercard);
  const hasCumulus = $derived(!!data.loyalty?.hasCumulus);

  // --- Share links ---
  let showShareModal = $state(false);
  /** @type {{ id: string, token: string, expiresAt: string, createdBy: string, createdAt: string }[]} */
  let shareTokens = $state([]);
  let shareLoading = $state(false);
  /** @type {string | null} */
  let copiedId = $state(null);
  let showCopyToast = $state(false);

  async function openShareModal() {
    showShareModal = true;
    await loadShareTokens();
  }

  async function loadShareTokens() {
    shareLoading = true;
    try {
      const res = await fetch('/api/cospend/list/share');
      if (res.ok) shareTokens = await res.json();
    } catch (err) {
      console.error('[shopping] Load tokens error:', err);
    } finally {
      shareLoading = false;
    }
  }

  /** @param {string} expiresAt */
  function formatTTL(expiresAt) {
    return formatTTLi18n(expiresAt, lang);
  }

  let TTL_OPTIONS = $derived(ttlOptions(lang));

  /**
   * @param {string} id
   * @param {Event} e
   */
  function onTTLChange(id, e) {
    const ms = Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value);
    const newExpiry = new Date(Date.now() + ms).toISOString();
    updateTokenExpiry(id, newExpiry);
  }

  async function createNewToken() {
    try {
      const res = await fetch('/api/cospend/list/share', { method: 'POST' });
      if (res.ok) await loadShareTokens();
    } catch (err) {
      console.error('[shopping] Create token error:', err);
    }
  }

  /** @param {{ id: string, token: string }} tok */
  async function copyTokenLink(tok) {
    const root = page.url.pathname.split('/')[1];
    const url = new URL(`/${root}/list`, window.location.origin);
    url.searchParams.set('token', tok.token);
    await navigator.clipboard.writeText(url.toString());
    copiedId = tok.id;
    showCopyToast = true;
    setTimeout(() => { copiedId = null; showCopyToast = false; }, 2000);
  }

  /** @param {string} id */
  async function deleteToken(id) {
    try {
      await fetch('/api/cospend/list/share', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      shareTokens = shareTokens.filter(tok => tok.id !== id);
    } catch (err) {
      console.error('[shopping] Delete token error:', err);
    }
  }

  /**
   * @param {string} id
   * @param {string} newExpiry - ISO date string
   */
  async function updateTokenExpiry(id, newExpiry) {
    try {
      await fetch('/api/cospend/list/share', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, expiresAt: newExpiry })
      });
      shareTokens = shareTokens.map(tok =>
        tok.id === id ? { ...tok, expiresAt: newExpiry } : tok
      );
    } catch (err) {
      console.error('[shopping] Update token error:', err);
    }
  }

  async function saveEdit() {
    if (!editingItem) return;
    editSaving = true;
    const trimmedName = toTitleCase(editName.trim());
    const trimmedQty = editQty.trim();
    if (!trimmedName) { editSaving = false; return; }
    const newRawName = trimmedQty ? `${trimmedQty} ${trimmedName}` : trimmedName;
    try {
      await fetch(sync.apiUrl('/api/cospend/list/categorize/override'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmedName, category: editCategory, icon: editIcon || null })
      });
      sync.updateItem(editingItem.id, {
        name: newRawName,
        category: editCategory,
        icon: editIcon || null
      });
      closeEdit();
    } catch (err) {
      console.error('[shopping] Save override error:', err);
      editSaving = false;
    }
  }

</script>

<svelte:head><title>{t.shopping_list_title} - {t.cospend}</title></svelte:head>

<div class="shopping-page">
  <header class="page-header">
    <div class="header-row">
      <h1 class="sr-only">{t.shopping_list_title}</h1>
      <SyncIndicator status={sync.status} />
      {#if hasSupercard}
        <button class="btn-card btn-card-coop" onclick={() => activeCard = 'supercard'} title="Coop Supercard" aria-label="Coop Supercard">
          <CreditCard size={16} />
        </button>
      {/if}
      {#if hasCumulus}
        <button class="btn-card btn-card-migros" onclick={() => activeCard = 'cumulus'} title="Migros Cumulus" aria-label="Migros Cumulus">
          <CreditCard size={16} />
        </button>
      {/if}
      {#if !isGuest}
        <button class="btn-share" onclick={openShareModal} title={t.share}>
          <Share2 size={16} />
        </button>
      {/if}
    </div>
    {#if totalCount > 0}
      <p class="subtitle">{checkedCount} / {totalCount} {t.items_done}</p>
    {/if}
    <div class="store-picker">
      <Store size={13} />
      {#each STORE_NAMES as name}
        <button
          class="store-btn"
          class:active={selectedStore === name}
          onclick={() => setStore(name)}
        >{name}</button>
      {/each}
    </div>
  </header>

  <div class="add-bar">
    <input
      bind:this={inputEl}
      bind:value={newItemName}
      onkeydown={onKeydown}
      type="text"
      placeholder={t.add_item_placeholder}
      autocomplete="off"
      autocapitalize="words"
    />
    <button class="btn-add" onclick={addItem} disabled={!newItemName.trim()}>
      <Plus size={18} />
    </button>
  </div>

  {#if totalCount === 0}
    <p class="empty-state">{t.empty_list}</p>
  {:else}
    <div class="item-list">
      {#each groupedItems as group (group.category)}
        {@const meta = categoryMeta[group.category] || categoryMeta['Sonstiges']}
        {@const CategoryIcon = meta.icon}
        <section class="category-section" style="--cat-color: {meta.color}" transition:slide={{ duration: 200 }}>
          <div class="category-header">
            <div class="category-title">
              <div class="category-icon">
                <CategoryIcon size={14} />
              </div>
              <h2>{categoryName(group.category, lang)}</h2>
              <span class="category-count">{group.items.filter(i => !i.checked).length}</span>
            </div>
          </div>

            <div class="card-grid">
              {#each group.items as item (item.id)}
                {@const parsed = parseQuantity(item.name)}
                {@const icon = iconUrl(item, parsed.name)}
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <!-- svelte-ignore a11y_click_events_have_key_events -->
                <div
                  class="item-card"
                  class:checked={item.checked}
                  animate:flip={{ duration: 200 }}
                  onclick={() => sync.toggleItem(item.id, user)}
                  onpointerdown={(e) => startLongPress(item, e)}
                  onpointermove={trackLongPress}
                  onpointerup={cancelLongPress}
                  onpointerleave={maybeCancelLongPress}
                  onpointercancel={maybeCancelLongPress}
                  oncontextmenu={(e) => e.preventDefault()}
                >
                  {#if parsed.qty}
                    <span class="qty-badge">{parsed.qty}</span>
                  {/if}
                  <div class="card-icon">
                    {#if icon}
                      <img src={icon} alt="" />
                    {:else}
                      <span class="card-letter">{parsed.name.charAt(0)}</span>
                    {/if}
                  </div>
                  <span class="card-name">{parsed.name}</span>
                </div>
              {/each}
            </div>
        </section>
      {/each}
    </div>

    {#if checkedCount > 0}
      <button class="btn-clear-checked" onclick={() => sync.clearChecked()}>
        <ListX size={16} />
        {t.clear_checked} ({checkedCount})
      </button>
    {/if}
  {/if}

</div>

<LoyaltyCards bind:card={activeCard} {hasSupercard} {hasCumulus} />

{#if editingItem}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="edit-backdrop" onclick={closeEdit}>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div class="edit-modal" onclick={(e) => e.stopPropagation()}>
      <h3>{t.edit_item}</h3>

      <div class="preview-row">
        <!-- The tile as it will land in the list. Every control below writes to
             it, so nothing about the result is left to be imagined. -->
        <div class="item-card preview" aria-hidden="true">
          {#if previewQty}
            <span class="qty-badge">{previewQty}</span>
          {/if}
          <div class="card-icon">
            {#if previewIcon}
              <img src={previewIcon} alt="" />
            {:else}
              <span class="card-letter">{previewName.charAt(0)}</span>
            {/if}
          </div>
          <span class="card-name">{previewName}</span>
        </div>

        <div class="preview-fields">
          <div class="field name-field">
            <!-- svelte-ignore a11y_label_has_associated_control -->
            <label class="edit-label">{t.edit_name}</label>
            <input class="edit-input" type="text" bind:value={editName} autocapitalize="words" />
          </div>
          <div class="field qty-field">
            <!-- svelte-ignore a11y_label_has_associated_control -->
            <label class="edit-label">{t.edit_qty}</label>
            <input class="edit-input" type="text" bind:value={editQty} placeholder={t.edit_qty_ph} />
          </div>
        </div>
      </div>

      <!-- svelte-ignore a11y_label_has_associated_control -->
      <label class="edit-label">{t.kategorie}</label>
      <div class="category-picker">
        {#each SHOPPING_CATEGORIES as cat}
          {@const meta = categoryMeta[cat] || categoryMeta['Sonstiges']}
          {@const CatIcon = meta.icon}
          <button
            class="cat-option"
            class:selected={editCategory === cat}
            style="--cat-color: {meta.color}"
            onclick={() => { editCategory = cat; scrollToIconGroup(cat); }}
          >
            <CatIcon size={16} />
            <span>{categoryName(cat, lang)}</span>
          </button>
        {/each}
      </div>

      <!-- svelte-ignore a11y_label_has_associated_control -->
      <label class="edit-label">{t.icon}</label>
      <div class="icon-search">
        <Search size={14} />
        <input bind:value={iconSearch} type="text" placeholder={t.search_icon} />
      </div>
      <div class="icon-picker" bind:this={iconPickerEl}>
        {#each filteredIconGroups as [cat, icons]}
          {@const meta = categoryMeta[cat] || categoryMeta['Sonstiges']}
          <div class="icon-group" bind:this={iconGroupEls[cat]}>
            <span class="icon-group-label" style="color: {meta.color}">{categoryName(cat, lang)}</span>
            <div class="icon-group-grid">
              {#each icons as [name, file]}
                <button
                  class="icon-option"
                  class:selected={editIcon === file}
                  onclick={() => { editIcon = file; }}
                  title={name}
                >
                  <img src="https://bocken.org/static/shopping-icons/{file}.png" alt={name} />
                </button>
              {/each}
            </div>
          </div>
        {/each}
        <!-- Always last, and never filtered by the search: the letters are the
             way out when the catalogue has nothing for this item. -->
        <div class="icon-group letters">
          <span class="icon-group-label">{t.icon_letters}</span>
          <div class="icon-group-grid">
            {#each ALPHABET as letter}
              <button
                class="icon-option"
                class:selected={editIcon === letter}
                onclick={() => { editIcon = letter; }}
                title={letter.toUpperCase()}
              >
                <img src="https://bocken.org/static/shopping-icons/{letter}.png" alt={letter.toUpperCase()} />
              </button>
            {/each}
          </div>
        </div>
      </div>

      <div class="edit-actions">
        <button class="btn-cancel" onclick={closeEdit}>{t.cancel}</button>
        <button class="btn-save" onclick={saveEdit} disabled={editSaving}>
          {editSaving ? t.saving : t.save}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if showShareModal}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div class="edit-backdrop" onclick={() => { showShareModal = false; }}>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div class="edit-modal share-modal" onclick={(e) => e.stopPropagation()}>
      <div class="share-header">
        <h3>{t.shared_links}</h3>
        <button class="close-button" onclick={() => { showShareModal = false; }}>
          <X size={18} />
        </button>
      </div>
      <p class="share-desc">{t.share_desc}</p>

      {#if shareLoading}
        <p class="share-loading">{t.loading}</p>
      {:else if shareTokens.length === 0}
        <p class="share-empty">{t.no_active_links}</p>
      {:else}
        <div class="token-list">
          {#each shareTokens as tok (tok.id)}
            <div class="token-item">
              <div class="token-info">
                <span class="token-created-by">{tok.createdBy}</span>
                <div class="token-expiry-row">
                  <span class="token-ttl">{formatTTL(tok.expiresAt)}</span>
                  <select class="token-ttl-select" onchange={(e) => onTTLChange(tok.id, e)}>
                    <option value="" disabled selected>{t.change}</option>
                    {#each TTL_OPTIONS as opt}
                      <option value={opt.ms}>{opt.label}</option>
                    {/each}
                  </select>
                </div>
              </div>
              <div class="token-actions">
                <button class="btn-token-copy" onclick={() => copyTokenLink(tok)} title={t.copy_link}>
                  {#if copiedId === tok.id}<Check size={14} />{:else}<Copy size={14} />{/if}
                </button>
                <button class="btn-token-delete" onclick={() => deleteToken(tok.id)} title={t.delete_}>
                  <X size={14} />
                </button>
              </div>
            </div>
          {/each}
        </div>
      {/if}

      <button class="btn-new-token" onclick={createNewToken}>
        <Plus size={14} />
        {t.create_new_link}
      </button>
    </div>
  </div>
{/if}

{#if showCopyToast}
  <div class="copy-toast" transition:slide={{ duration: 150 }}>
    <Check size={14} /> {t.copied}
  </div>
{/if}

<style>
  .shopping-page {
    max-width: 700px;
    margin: 0 auto;
    padding: 1.5rem 1rem;
  }

  .page-header {
    text-align: center;
    margin-bottom: 1.5rem;
  }
  .header-row {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
  }
  .btn-share {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    border: none;
    border-radius: 8px;
    background: var(--color-bg-tertiary);
    color: var(--color-text-secondary);
    cursor: pointer;
    transition: all 150ms;
  }
  .btn-share:hover {
    background: var(--color-bg-elevated);
    color: var(--color-text-primary);
  }
  .btn-card {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    border: none;
    border-radius: 8px;
    color: white;
    cursor: pointer;
    transition: transform 150ms ease, filter 150ms ease, box-shadow 150ms ease;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
  }
  .btn-card:hover {
    transform: translateY(-1px);
    filter: brightness(1.08);
    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.2);
  }
  .btn-card:active { transform: translateY(0); filter: brightness(0.95); }
  .btn-card-coop {
    background: linear-gradient(135deg, #0a6fc2 0%, #055a9e 100%);
  }
  .btn-card-migros {
    background: linear-gradient(135deg, #ff6a00 0%, #e55300 100%);
  }
  .subtitle {
    margin: 0.25rem 0 0;
    color: var(--color-text-secondary);
    font-size: 0.85rem;
  }
  .store-picker {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    margin-top: 0.5rem;
    color: var(--color-text-secondary);
  }
  .store-btn {
    padding: 0.2rem 0.5rem;
    border-radius: 100px;
    border: 1px solid var(--color-border);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 0.7rem;
    cursor: pointer;
    transition: all 150ms;
  }
  .store-btn:hover {
    border-color: var(--nord10);
    color: var(--color-text-primary);
  }
  .store-btn.active {
    background: var(--nord10);
    color: white;
    border-color: var(--nord10);
  }

  /* Add bar */
  .add-bar {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 1.5rem;
  }
  .add-bar input {
    flex: 1;
    padding: 0.6rem 0.8rem;
    border: 1px solid var(--color-border);
    border-radius: 10px;
    background: var(--color-bg-tertiary);
    color: var(--color-text-primary);
    font-size: 0.9rem;
  }
  .add-bar input:focus {
    outline: none;
    border-color: var(--nord10);
  }
  .btn-add {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 2.5rem;
    height: 2.5rem;
    border: none;
    border-radius: 10px;
    background: var(--nord10);
    color: white;
    cursor: pointer;
    transition: background 150ms;
    flex-shrink: 0;
  }
  .btn-add:hover { background: var(--nord9); }
  .btn-add:disabled { opacity: 0.4; cursor: default; }

  .empty-state {
    text-align: center;
    color: var(--color-text-secondary);
    font-size: 0.9rem;
    margin-top: 3rem;
  }

  /* Categories */
  .item-list {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .category-section {
    overflow: hidden;
  }

  .category-header {
    display: flex;
    align-items: center;
    padding: 0.4rem 0.2rem;
    user-select: none;
  }
  .category-title {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .category-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 6px;
    color: var(--cat-color);
    background: color-mix(in srgb, var(--cat-color) 12%, transparent);
  }
  .category-header h2 {
    font-size: 0.78rem;
    font-weight: 700;
    margin: 0;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: var(--cat-color);
  }
  .category-count {
    font-size: 0.68rem;
    font-weight: 700;
    color: var(--cat-color);
    background: color-mix(in srgb, var(--cat-color) 10%, var(--color-bg-tertiary));
    padding: 0.1rem 0.45rem;
    border-radius: 100px;
  }

  /* Card grid */
  .card-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
    gap: 0.5rem;
    padding: 0.25rem 0;
  }

  .item-card {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.3rem;
    padding: 0.6rem 0.3rem;
    border-radius: 12px;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    cursor: pointer;
    transition: all 150ms;
    aspect-ratio: 1;
    user-select: none;
    /* Keep vertical scrolling, but deny the WebView the double-tap-zoom and
       pinch gestures it would otherwise weigh up during a long press. */
    touch-action: pan-y;
    /* No "save image"/link callout on hold (WebKit; Blink uses contextmenu). */
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }
  .item-card:hover {
    background: var(--color-bg-elevated);
  }
  .item-card:active {
    transform: scale(0.95);
  }
  .item-card.checked {
    opacity: 0.35;
    background: color-mix(in srgb, var(--nord14) 8%, var(--color-surface));
  }
  .item-card.checked::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      to top right,
      transparent calc(50% - 1px),
      var(--color-text-secondary) calc(50% - 1px),
      var(--color-text-secondary) calc(50% + 1px),
      transparent calc(50% + 1px)
    );
    border-radius: 12px;
    pointer-events: none;
    opacity: 0.5;
  }

  .card-icon {
    width: 56px;
    height: 56px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .card-icon img {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
    filter: var(--shopping-icon-filter, none);
    /* The icon covers most of the card, so a hold usually lands on it — and an
       image is its own long-press target (drag / "save image"), which aborts
       the pointer stream. Taking it out of hit-testing hands the hold to the
       card; nothing here needs events of its own. */
    pointer-events: none;
  }
  .item-card.checked .card-icon {
    filter: grayscale(0.6);
  }

  .card-letter {
    font-size: 1.4rem;
    font-weight: 700;
    color: var(--color-text-secondary);
    text-transform: uppercase;
  }

  .card-name {
    font-size: 0.72rem;
    font-weight: 500;
    text-align: center;
    line-height: 1.2;
    color: var(--color-text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    word-break: break-word;
  }
  .item-card.checked .card-name {
    text-decoration: line-through;
    color: var(--color-text-secondary);
  }

  .qty-badge {
    position: absolute;
    top: 0.2rem;
    left: 0.2rem;
    background: var(--cat-color);
    color: var(--nord0);
    font-size: 0.72rem;
    font-weight: 700;
    padding: 0.15rem 0.35rem;
    border-radius: 0.5rem;
    line-height: 1.2;
    white-space: nowrap;
  }

  /* Clear checked */
  .btn-clear-checked {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    margin: 1.5rem auto 0;
    padding: 0.5rem 1.2rem;
    border: 1px solid var(--color-border);
    border-radius: 10px;
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 0.82rem;
    cursor: pointer;
    transition: all 150ms;
  }
  .btn-clear-checked:hover {
    color: var(--nord11);
    border-color: var(--nord11);
    background: color-mix(in srgb, var(--nord11) 6%, transparent);
  }

  @media (max-width: 500px) {
    .shopping-page { padding: 1rem 0.75rem; }
    .card-grid {
      grid-template-columns: repeat(auto-fill, minmax(80px, 1fr));
      gap: 0.4rem;
    }
    .card-icon { width: 48px; height: 48px; }
    .card-name { font-size: 0.68rem; }
  }

  /* Edit modal */
  .edit-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
  }
  .edit-modal {
    background: var(--color-bg-secondary);
    border-radius: 16px;
    padding: 1.5rem;
    width: 100%;
    max-width: 480px;
    max-height: 85vh;
    overflow-y: auto;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
  }
  .edit-modal h3 {
    margin: 0 0 1rem;
    font-size: 1.2rem;
    color: var(--color-text-primary);
  }
  /* The item's own name is the field below, not the title — the title says what
     this screen does. Sized as an eyebrow so the tile leads instead. */
  .edit-modal h3:has(+ .preview-row) {
    margin-bottom: 0.85rem;
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--color-text-secondary);
  }
  .edit-label {
    display: block;
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    color: var(--color-text-secondary);
    margin-bottom: 0.5rem;
  }

  .preview-row {
    display: flex;
    align-items: flex-start;
    gap: 0.85rem;
    margin-bottom: 1.25rem;
  }
  /* Name and amount stay on one line, as before the preview joined them — the
     tile takes the space at the side, not from the top of the modal. */
  .preview-fields {
    display: flex;
    gap: 0.6rem;
    flex: 1;
    min-width: 0;
  }
  .name-field { flex: 2; min-width: 0; }
  .qty-field { flex: 1; min-width: 0; }
  /* Same tile as the list — reusing .item-card keeps the two from drifting —
     but scaled down: it is a reference next to the fields, not the subject of
     the screen, and at full size it pushed the controls off a phone screen. */
  .item-card.preview {
    width: 88px;
    flex: none;
    pointer-events: none; /* a mirror, not a control */
  }
  .item-card.preview .card-icon {
    width: 52px;
    height: 52px;
  }
  .item-card.preview .card-name {
    font-size: 0.65rem;
  }
  .field { display: flex; flex-direction: column; }
  .edit-input {
    padding: 0.5rem 0.65rem;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    background: var(--color-bg-tertiary);
    color: var(--color-text-primary);
    font-size: 0.9rem;
    width: 100%;
    box-sizing: border-box;
  }
  .edit-input:focus {
    outline: none;
    border-color: var(--nord10);
  }

  .category-picker {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
    margin-bottom: 1.25rem;
  }
  .cat-option {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    /* Sized as a thumb target — these are the modal's main control on a phone. */
    min-height: 40px;
    padding: 0.5rem 0.9rem;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border);
    background: var(--color-bg-tertiary);
    color: var(--color-text-primary);
    font-size: 0.85rem;
    cursor: pointer;
    transition: all 150ms;
  }
  .cat-option:hover {
    border-color: var(--cat-color);
  }
  .cat-option:focus-visible,
  .icon-option:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
  .cat-option.selected {
    background: var(--cat-color);
    color: var(--nord0);
    border-color: var(--cat-color);
  }

  .icon-search {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.4rem 0.6rem;
    border: 1px solid var(--color-border);
    border-radius: 8px;
    background: var(--color-bg-tertiary);
    color: var(--color-text-secondary);
    margin-bottom: 0.5rem;
  }
  .icon-search input {
    border: none;
    background: none;
    color: var(--color-text-primary);
    font-size: 0.85rem;
    flex: 1;
    outline: none;
  }

  .icon-picker {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    max-height: 250px;
    overflow-y: auto;
    margin-bottom: 1.25rem;
    /* No padding at the top: a sticky header pins to the padding box, so any
       padding there leaves a strip of scrolling icons visible above it. */
    padding: 0 0.25rem 0.25rem;
    /* Offset parent for the groups, so scrolling to one is just its offsetTop. */
    position: relative;
  }
  .icon-group-label {
    /* Pinned while its own shelf is on screen: with thirteen groups and a
       jump-to-category, the header answers "where am I" at any scroll offset. */
    position: sticky;
    top: 0;
    z-index: 1;
    display: block;
    /* Bleeds over the picker's side padding so nothing scrolls past its edges. */
    margin-inline: -0.25rem;
    padding: 0.4rem 0.25rem 0.3rem;
    background: var(--color-bg-secondary);
    font-size: 0.65rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    /* Category groups override this inline with their own colour. */
    color: var(--color-text-secondary);
  }
  /* The letters are a fallback, not one category among the others. */
  .icon-group.letters {
    border-top: 1px solid var(--color-border);
    padding-top: 0.5rem;
  }
  .icon-group-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(56px, 1fr));
    gap: 0.4rem;
  }
  .icon-option {
    aspect-ratio: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    border: 2px solid transparent;
    background: var(--color-bg-tertiary);
    cursor: pointer;
    padding: 0.25rem;
    transition: all 150ms;
  }
  .icon-option:hover {
    border-color: var(--color-border);
  }
  .icon-option.selected {
    border-color: var(--nord10);
    background: color-mix(in srgb, var(--nord10) 15%, var(--color-bg-tertiary));
  }
  .icon-option img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    filter: var(--shopping-icon-filter, none);
  }

  .edit-actions {
    display: flex;
    gap: 0.5rem;
    justify-content: flex-end;
  }
  .btn-cancel, .btn-save {
    padding: 0.5rem 1rem;
    border-radius: 8px;
    font-size: 0.85rem;
    cursor: pointer;
    border: none;
    transition: all 150ms;
  }
  .btn-cancel {
    background: var(--color-bg-tertiary);
    color: var(--color-text-primary);
  }
  .btn-cancel:hover {
    background: var(--color-bg-elevated);
  }
  .btn-save {
    background: var(--nord10);
    color: white;
  }
  .btn-save:hover {
    background: var(--nord9);
  }
  .btn-save:disabled {
    opacity: 0.5;
    cursor: default;
  }

  /* Share modal */
  .share-modal {
    max-width: 440px;
  }
  .share-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.5rem;
  }
  .share-header h3 {
    margin: 0;
  }
  .close-button {
    background: none;
    border: none;
    color: var(--color-text-secondary);
    cursor: pointer;
    padding: 0.25rem;
    border-radius: 6px;
    display: flex;
  }
  .close-button:hover {
    color: var(--color-text-primary);
    background: var(--color-bg-elevated);
  }
  .share-desc {
    color: var(--color-text-secondary);
    font-size: 0.85rem;
    margin: 0 0 1rem;
  }
  .share-loading, .share-empty {
    color: var(--color-text-secondary);
    font-size: 0.85rem;
    text-align: center;
    padding: 1rem 0;
    margin: 0;
  }
  .token-list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }
  .token-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.6rem 0.75rem;
    background: var(--color-bg-tertiary);
    border-radius: 10px;
  }
  .token-info {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 0;
  }
  .token-created-by {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--color-text-primary);
  }
  .token-expiry-row {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .token-ttl {
    font-size: 0.72rem;
    color: var(--color-text-secondary);
    white-space: nowrap;
  }
  .token-ttl-select {
    font-size: 0.68rem;
    padding: 0.1rem 0.25rem;
    border: 1px solid var(--color-border);
    border-radius: 6px;
    background: var(--color-bg-secondary);
    color: var(--color-text-secondary);
    cursor: pointer;
  }
  .token-actions {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    flex-shrink: 0;
  }
  .btn-token-copy {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--color-text-secondary);
    cursor: pointer;
    transition: all 150ms;
  }
  .btn-token-copy:hover {
    color: var(--nord10);
    background: color-mix(in srgb, var(--nord10) 10%, transparent);
  }
  .btn-token-delete {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--color-text-secondary);
    cursor: pointer;
    transition: all 150ms;
  }
  .btn-token-delete:hover {
    color: var(--nord11);
    background: color-mix(in srgb, var(--nord11) 10%, transparent);
  }
  .btn-new-token {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.3rem;
    width: 100%;
    padding: 0.5rem;
    border: 1px dashed var(--color-border);
    border-radius: 10px;
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 0.8rem;
    cursor: pointer;
    transition: all 150ms;
  }
  .btn-new-token:hover {
    color: var(--nord10);
    border-color: var(--nord10);
    background: color-mix(in srgb, var(--nord10) 5%, transparent);
  }

  .copy-toast {
    position: fixed;
    bottom: 1.5rem;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.4rem 0.8rem;
    border-radius: 100px;
    background: var(--nord14);
    color: var(--nord0);
    font-size: 0.8rem;
    font-weight: 600;
    z-index: 200;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
  }

  @media (max-width: 500px) {
    .edit-backdrop { padding: 0.5rem; }
    .edit-modal { padding: 1rem 0.75rem; }
    /* Thumb-sized pills are worth their room on a wide screen; on a phone the
       modal is the whole screen and thirteen of them would own most of it, so
       they go back to the compact set. */
    .category-picker { gap: 0.35rem; }
    .cat-option {
      min-height: 0;
      gap: 0.3rem;
      padding: 0.3rem 0.6rem;
      font-size: 0.72rem;
    }
    /* The icon is rendered by the Lucide component, hence :global. */
    .cat-option :global(svg) {
      width: 14px;
      height: 14px;
    }
    /* Give the two fields beside it room on a narrow screen. */
    .item-card.preview { width: 72px; }
    .item-card.preview .card-icon { width: 44px; height: 44px; }
  }
</style>
