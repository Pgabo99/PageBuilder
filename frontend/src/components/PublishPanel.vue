<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { errorMessage } from '@/api/client'
import { websitesApi } from '@/api/websites'
import AppCollapse from '@/components/AppCollapse.vue'
import AppIcon from '@/components/AppIcon.vue'
import AppLoader from '@/components/AppLoader.vue'
import BadgeLabel from '@/components/BadgeLabel.vue'
import { usePolling } from '@/composables/usePolling'
import { useToast } from '@/composables/useToast'
import type { Website } from '@/types/content'

// Publikálás gomb és állapot; a folyamatban lévő állapotot a háttérben lekérdezi.
const props = defineProps<{ website: Website }>()

const toast = useToast()
const current = ref<Website>(props.website)
const busy = ref(false)
const error = ref<string | null>(null)

watch(
  () => props.website,
  (website) => (current.value = website),
)

const inProgress = computed(
  () => current.value.publish_status === 'queued' || current.value.publish_status === 'running',
)

const polling = usePolling(async () => {
  current.value = await websitesApi.get(current.value.id)
  return !inProgress.value
})

watch(
  inProgress,
  (active, wasActive) => {
    if (active) {
      polling.start()
      return
    }
    polling.stop()
    // Csak akkor jelzünk, ha a publikálás ténylegesen lefutott (nem betöltéskor).
    if (wasActive && current.value.publish_status === 'succeeded')
      toast.success('Webhely publikálva.')
    if (wasActive && current.value.publish_status === 'failed')
      toast.error('A publikálás sikertelen.')
  },
  { immediate: true },
)

async function publish(): Promise<void> {
  busy.value = true
  error.value = null
  try {
    current.value = await websitesApi.publish(current.value.id)
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    busy.value = false
  }
}

// Az állapot címkéje és színe; a szöveges állapotsor (role="status") a képernyőolvasónak ugyanezt mondja.
const badge = computed<{ text: string; variant: 'neutral' | 'info' | 'success' | 'danger' }>(() => {
  switch (current.value.publish_status) {
    case 'queued':
      return { text: 'Sorban áll', variant: 'info' }
    case 'running':
      return { text: 'Folyamatban', variant: 'info' }
    case 'succeeded':
      return { text: 'Publikálva', variant: 'success' }
    case 'failed':
      return { text: 'Hibás', variant: 'danger' }
    default:
      return { text: 'Nincs publikálva', variant: 'neutral' }
  }
})

// A legutóbbi publikálás részletei összecsukhatók (az API csak ezt az egy állapotot adja).
const detailsOpen = ref(false)
const publishedAt = computed(() =>
  current.value.published_at ? new Date(current.value.published_at).toLocaleString('hu-HU') : null,
)
const fullUrl = computed(() =>
  current.value.published_url ? `${window.location.origin}${current.value.published_url}` : null,
)

const statusText = computed(() => {
  switch (current.value.publish_status) {
    case 'queued':
      return 'Sorban áll…'
    case 'running':
      return 'Publikálás folyamatban…'
    case 'succeeded':
      return `Publikálva: ${new Date(current.value.published_at ?? '').toLocaleString('hu-HU')}`
    case 'failed':
      return `Sikertelen: ${current.value.publish_error ?? 'ismeretlen hiba'}`
    default:
      return 'Még nincs publikálva.'
  }
})
</script>

<template>
  <section class="publish" aria-labelledby="publish-title">
    <div class="publish__head">
      <div class="publish__title">
        <h2 id="publish-title">Publikálás</h2>
        <BadgeLabel :variant="badge.variant" dot aria-hidden="true">{{ badge.text }}</BadgeLabel>
      </div>
      <button class="btn" type="button" :disabled="busy || inProgress" @click="publish">
        <AppLoader :loading="busy || inProgress" size="button" />
        {{ busy || inProgress ? 'Publikálás…' : 'Publikálás' }}
      </button>
    </div>

    <p
      class="publish__status"
      :class="{ 'publish__status--failed': current.publish_status === 'failed' }"
      role="status"
    >
      {{ statusText }}
    </p>
    <a
      v-if="current.published_url"
      :href="current.published_url"
      target="_blank"
      rel="noopener"
      class="publish__link"
    >
      <AppIcon name="external-link" kind="ui" />
      Megnyitás az új lapon
    </a>
    <p v-if="error" class="alert publish__error" role="alert">{{ error }}</p>

    <template v-if="current.publish_status">
      <button
        class="publish__toggle"
        type="button"
        :aria-expanded="detailsOpen"
        aria-controls="publish-details"
        @click="detailsOpen = !detailsOpen"
      >
        <AppIcon class="publish__chevron" name="chevron-down" kind="ui" />
        Legutóbbi publikálás részletei
      </button>
      <AppCollapse id="publish-details" :open="detailsOpen">
        <dl class="publish__details">
          <dt>Állapot</dt>
          <dd>{{ badge.text }}</dd>
          <template v-if="publishedAt">
            <dt>Időpont</dt>
            <dd>{{ publishedAt }}</dd>
          </template>
          <template v-if="fullUrl">
            <dt>Cím</dt>
            <dd class="publish__url">{{ fullUrl }}</dd>
          </template>
          <template v-if="current.publish_error">
            <dt>Hiba</dt>
            <dd class="publish__failure">{{ current.publish_error }}</dd>
          </template>
        </dl>
      </AppCollapse>
    </template>
  </section>
</template>

<style scoped>
.publish {
  display: grid;
  gap: var(--space-2);
  margin-bottom: var(--space-6);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-xs);
}

.publish__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.publish__title {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

h2 {
  margin: 0;
  font-size: var(--text-lg);
}

.publish__status {
  margin: 0;
  color: var(--color-muted);
}

.publish__status--failed {
  color: var(--color-danger);
}

.publish__link {
  display: inline-flex;
  width: fit-content;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
}

.publish__link :deep(.icon) {
  width: var(--icon-sm);
  height: var(--icon-sm);
}

.publish__toggle {
  display: flex;
  width: fit-content;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-1) 0;
  font: inherit;
  font-size: var(--text-sm);
  color: var(--color-muted);
  cursor: pointer;
  background: none;
  border: 0;
}

.publish__toggle:hover {
  color: var(--color-text);
}

.publish__chevron {
  width: var(--icon-sm);
  height: var(--icon-sm);
  transform: rotate(-90deg);
  transition: transform var(--motion-normal) var(--ease);
}

.publish__toggle[aria-expanded='true'] .publish__chevron {
  transform: none;
}

.publish__details {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: var(--space-1) var(--space-4);
  margin: 0;
  padding: var(--space-3);
  font-size: var(--text-sm);
  background: var(--color-bg);
  border-radius: var(--radius-md);
}

.publish__details dt {
  color: var(--color-muted);
}

.publish__details dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.publish__failure {
  color: var(--color-danger);
}
</style>
