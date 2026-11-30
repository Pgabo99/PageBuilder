<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { errorMessage } from '@/api/client'
import { pagesApi } from '@/api/pages'
import { websitesApi } from '@/api/websites'
import ActionMenu from '@/components/ActionMenu.vue'
import AppIcon from '@/components/AppIcon.vue'
import PublishPanel from '@/components/PublishPanel.vue'
import StatusBlock from '@/components/StatusBlock.vue'
import { useAsyncData } from '@/composables/useAsyncData'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'

const route = useRoute()
const router = useRouter()
const websiteId = computed(() => Number(route.params.id))

const website = useAsyncData(() => websitesApi.get(websiteId.value))
const pages = useAsyncData(() => pagesApi.list(websiteId.value))
const toast = useToast()
const { confirm } = useConfirm()
const actionError = ref<string | null>(null)
const busy = ref(false)

async function run(action: () => Promise<void>): Promise<void> {
  busy.value = true
  actionError.value = null
  try {
    await action()
  } catch (e) {
    actionError.value = errorMessage(e)
  } finally {
    busy.value = false
  }
}

const removeWebsite = async () => {
  const confirmed = await confirm({
    title: 'Webhely törlése',
    message: `Biztosan törlöd a(z) „${website.data.value?.name}” webhelyet, minden oldalával és a publikált változatával együtt? A művelet nem vonható vissza.`,
    confirmLabel: 'Törlés',
    danger: true,
  })
  if (!confirmed) return
  await run(async () => {
    await websitesApi.remove(websiteId.value)
    toast.success('Webhely törölve.')
    await router.push({ name: 'home' })
  })
}

const removePage = async (id: number, title: string) => {
  const confirmed = await confirm({
    title: 'Oldal törlése',
    message: `Biztosan törlöd a(z) „${title}” oldalt? A művelet nem vonható vissza.`,
    confirmLabel: 'Törlés',
    danger: true,
  })
  if (!confirmed) return
  await run(async () => {
    await pagesApi.remove(id)
    toast.success('Oldal törölve.')
    await pages.reload()
  })
}
</script>

<template>
  <main class="container">
    <StatusBlock
      :loading="website.loading.value"
      :error="website.error.value"
      :empty="website.data.value === null"
      empty-title="A webhely nem található."
      @retry="website.reload"
    >
      <div class="page-head">
        <div>
          <h1>{{ website.data.value?.name }}</h1>
          <div class="muted">/sites/{{ website.data.value?.slug }}/</div>
        </div>
        <div class="actions">
          <RouterLink
            class="btn btn--secondary"
            :to="{ name: 'website-edit', params: { id: websiteId } }"
          >
            Szerkesztés
          </RouterLink>
          <ActionMenu label="Webhely műveletei">
            <button
              class="menu__item menu__item--danger"
              type="button"
              role="menuitem"
              :disabled="busy"
              @click="removeWebsite"
            >
              <AppIcon name="trash-2" kind="ui" />
              Webhely törlése
            </button>
          </ActionMenu>
        </div>
      </div>

      <p v-if="actionError" class="alert" role="alert">{{ actionError }}</p>

      <PublishPanel v-if="website.data.value" :website="website.data.value" />

      <div class="page-head">
        <h2>Oldalak</h2>
        <RouterLink class="btn btn--secondary" :to="{ name: 'page-new', params: { websiteId } }"
          >Új oldal</RouterLink
        >
      </div>

      <StatusBlock
        :loading="pages.loading.value"
        :error="pages.error.value"
        :empty="(pages.data.value ?? []).length === 0"
        skeleton="list"
        empty-icon="layout"
        empty-icon-kind="type"
        empty-title="Még nincs oldal"
        empty-text="Hozd létre a webhely első oldalát."
        @retry="pages.reload"
      >
        <template #empty-action>
          <RouterLink class="btn" :to="{ name: 'page-new', params: { websiteId } }"
            >Első oldal létrehozása</RouterLink
          >
        </template>
        <ul class="list">
          <li v-for="page in pages.data.value" :key="page.id" class="list__item">
            <div class="list__main">
              <RouterLink class="list__title" :to="{ name: 'page-edit', params: { id: page.id } }">
                {{ page.title }}
              </RouterLink>
              <div class="muted list__meta">/{{ page.slug }}</div>
            </div>
            <div class="list__actions">
              <ActionMenu :label="`${page.title} műveletei`">
                <button
                  class="menu__item"
                  type="button"
                  role="menuitem"
                  @click="router.push({ name: 'page-edit', params: { id: page.id } })"
                >
                  <AppIcon name="edit-2" kind="ui" />
                  Szerkesztés
                </button>
                <div class="menu__separator" role="separator"></div>
                <button
                  class="menu__item menu__item--danger"
                  type="button"
                  role="menuitem"
                  :disabled="busy"
                  @click="removePage(page.id, page.title)"
                >
                  <AppIcon name="trash-2" kind="ui" />
                  Törlés
                </button>
              </ActionMenu>
            </div>
          </li>
        </ul>
      </StatusBlock>
    </StatusBlock>
  </main>
</template>
