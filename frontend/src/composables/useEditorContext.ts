import { inject, ref, type InjectionKey, type Ref } from 'vue'

/** A szerkesztő aktív komponense; a beágyazott (oszlopokban lévő) szerkesztők ebből dolgoznak. */
export interface EditorContext {
  activeId: Ref<string | null>
  /** Az aktív beágyazott elem újabb kattintásakor a szülő konténer marad aktív (`parentId`). */
  toggle: (id: string, parentId?: string) => void
  activate: (id: string, focusField?: boolean) => void
  /**
   * A beállítási csoportok nyitott állapota (`<komponens-azonosító>:<csoportcím>`): az összecsukott komponens
   * csoportjai megszűnnek, ezért az állapot a szerkesztőben él. Szerkesztői állapot, nem a mentett tartalom része.
   */
  groupState?: Map<string, boolean>
}

export const editorContextKey: InjectionKey<EditorContext> = Symbol('editorContext')

/** A legközelebbi komponensszerkesztő komponensének azonosítója (a csoportállapot kulcsához). */
export const componentIdKey: InjectionKey<Ref<string>> = Symbol('componentId')

const fallback: EditorContext = {
  activeId: ref(null),
  toggle: () => undefined,
  activate: () => undefined,
}

export const useEditorContext = (): EditorContext => inject(editorContextKey, fallback)
