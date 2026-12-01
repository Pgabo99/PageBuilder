import { inject, ref, type InjectionKey, type Ref } from 'vue'

/** A szerkesztő aktív komponense; a beágyazott (oszlopokban lévő) szerkesztők ebből dolgoznak. */
export interface EditorContext {
  activeId: Ref<string | null>
  /** Az aktív beágyazott elem újabb kattintásakor a szülő konténer marad aktív (`parentId`). */
  toggle: (id: string, parentId?: string) => void
  activate: (id: string, focusField?: boolean) => void
}

export const editorContextKey: InjectionKey<EditorContext> = Symbol('editorContext')

const fallback: EditorContext = {
  activeId: ref(null),
  toggle: () => undefined,
  activate: () => undefined,
}

export const useEditorContext = (): EditorContext => inject(editorContextKey, fallback)
