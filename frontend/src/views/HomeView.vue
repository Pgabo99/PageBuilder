<script setup lang="ts">
import { computed } from 'vue'

import { websitesApi } from '@/api/websites'
import AppIcon from '@/components/AppIcon.vue'
import StatusBlock from '@/components/StatusBlock.vue'
import { useAsyncData } from '@/composables/useAsyncData'

const { data, loading, error, reload } = useAsyncData(websitesApi.list)
const websites = computed(() => data.value ?? [])
</script>

<template>
  <main class="container">
    <div class="page-head">
      <h1>Webhelyeim</h1>
      <RouterLink class="btn" :to="{ name: 'website-new' }">Új webhely</RouterLink>
    </div>

    <StatusBlock
      :loading="loading"
      :error="error"
      :empty="websites.length === 0"
      skeleton="cards"
      empty-icon="globe"
      empty-title="Még nincs webhelyed"
      empty-text="Hozd létre az elsőt, és kezdj el oldalakat építeni."
      @retry="reload"
    >
      <template #empty-action>
        <RouterLink class="btn" :to="{ name: 'website-new' }">Első webhely létrehozása</RouterLink>
      </template>
      <ul class="list card-grid">
        <li v-for="website in websites" :key="website.id" class="list__item">
          <div class="list__main">
            <RouterLink class="list__title" :to="{ name: 'website', params: { id: website.id } }">
              {{ website.name }}
            </RouterLink>
            <div class="muted list__meta">/sites/{{ website.slug }}/</div>
          </div>
          <AppIcon class="list__chevron" name="chevron-right" kind="ui" />
        </li>
      </ul>
    </StatusBlock>
  </main>
</template>
