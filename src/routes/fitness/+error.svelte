<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import SectionError from '#lib/components/SectionError.svelte';
  import { detectFitnessLang } from '#lib/js/fitnessI18n.ts';

  let lang = $derived(detectFitnessLang(page.url.pathname));
  let isEnglish = $derived(lang === 'en');
</script>

<SectionError
  sectionHref={resolve('/fitness/[workout=fitnessWorkout]', { workout: isEnglish ? 'workout' : 'training' })}
  sectionLabel={{ en: 'Fitness', de: 'Fitness' }}
  {isEnglish}
/>
