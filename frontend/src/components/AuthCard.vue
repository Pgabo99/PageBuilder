<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue'

// Bejelentkezés és regisztráció közös kerete: márkajel, cím, rövid bevezető; az alapértelmezett slot az űrlap,
// a `footer` slot az átirányító link.
defineProps<{ title: string; lead: string }>()
</script>

<template>
  <main class="auth">
    <div class="auth__card">
      <span class="auth__mark" aria-hidden="true"><AppIcon name="layout" kind="type" /></span>
      <h1 class="auth__title">{{ title }}</h1>
      <p class="auth__lead">{{ lead }}</p>
      <slot />
      <p v-if="$slots.footer" class="auth__footer"><slot name="footer" /></p>
    </div>
  </main>
</template>

<style scoped>
.auth {
  display: flex;
  justify-content: center;
  padding: var(--space-8) var(--space-4);
}

.auth__card {
  width: 100%;
  max-width: 26rem;
  padding: var(--space-8) var(--space-6) var(--space-6);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
}

.auth__mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  color: var(--color-on-primary);
  background: var(--color-primary);
  border-radius: var(--radius-lg);
}

.auth__mark :deep(.icon) {
  width: var(--icon-lg);
  height: var(--icon-lg);
}

.auth__title {
  margin: var(--space-4) 0 var(--space-1);
  font-size: var(--text-xl);
  letter-spacing: -0.02em;
}

.auth__lead {
  margin: 0 0 var(--space-6);
  color: var(--color-muted);
}

.auth__footer {
  margin: var(--space-6) 0 0;
  padding-top: var(--space-4);
  color: var(--color-muted);
  border-top: 1px solid var(--color-border);
}

/* Mobilon a kártya a teljes szélességet kitölti. */
@media (max-width: 40rem) {
  .auth {
    padding: 0;
  }

  .auth__card {
    min-height: calc(100dvh - var(--header-height));
    max-width: none;
    border-width: 0;
    border-radius: 0;
    box-shadow: none;
  }
}
</style>
