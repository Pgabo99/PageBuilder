import { computed, ref } from 'vue'

import { VISUAL_MODE_AVAILABLE } from '@/composables/editorModeAvailability'

export type EditorMode = 'columns' | 'visual'

export const EDITOR_MODE_KEY = 'editor-mode'

function readStored(): EditorMode {
  try {
    return window.localStorage.getItem(EDITOR_MODE_KEY) === 'visual' ? 'visual' : 'columns'
  } catch {
    // A tárhely tiltott vagy nem elérhető (pl. privát mód): az alapértelmezett kétoszlopos mód marad.
    return 'columns'
  }
}

/**
 * A szerkesztési mód: alapból kétoszlopos, a választás `localStorage`-ban él. Amíg a vizuális mód nem elérhető,
 * a mentett érték sem aktivál semmit. Csak nézet-választás: a szerkesztő állapota nem ide tartozik.
 */
export function useEditorMode() {
  const chosen = ref<EditorMode>(readStored())
  const available = VISUAL_MODE_AVAILABLE
  const mode = computed<EditorMode>(() => (available ? chosen.value : 'columns'))

  function setMode(next: EditorMode): void {
    if (next === 'visual' && !available) return
    chosen.value = next
    try {
      window.localStorage.setItem(EDITOR_MODE_KEY, next)
    } catch {
      // A választás ekkor csak a munkamenet végéig él.
    }
  }

  return { mode, available, setMode }
}
