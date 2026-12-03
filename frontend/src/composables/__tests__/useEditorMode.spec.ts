import { beforeEach, describe, expect, it, vi } from 'vitest'

import { EDITOR_MODE_KEY } from '@/composables/useEditorMode'

// A Node 26 saját (kísérleti) localStorage-a elfedi a jsdom-ét, ezért memóriabeli tárhelyet telepítünk.
function installStorage(overrides: Partial<Pick<Storage, 'getItem' | 'setItem'>> = {}) {
  const data = new Map<string, string>()
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    ...overrides,
  }
  Object.defineProperty(window, 'localStorage', { value: storage, configurable: true })
  return storage
}

async function load(available: boolean) {
  vi.resetModules()
  vi.doMock('@/composables/editorModeAvailability', () => ({ VISUAL_MODE_AVAILABLE: available }))
  return (await import('@/composables/useEditorMode')).useEditorMode()
}

describe('useEditorMode', () => {
  beforeEach(() => installStorage())

  it('alapból a kétoszlopos mód, hiányzó vagy hibás tárolt érték esetén is', async () => {
    expect((await load(true)).mode.value).toBe('columns')

    window.localStorage.setItem(EDITOR_MODE_KEY, 'valami')
    expect((await load(true)).mode.value).toBe('columns')
  })

  it('elérhető vizuális módnál a választást megjegyzi és visszaadja', async () => {
    const first = await load(true)
    first.setMode('visual')
    expect(first.mode.value).toBe('visual')
    expect(window.localStorage.getItem(EDITOR_MODE_KEY)).toBe('visual')

    expect((await load(true)).mode.value).toBe('visual')

    first.setMode('columns')
    expect(window.localStorage.getItem(EDITOR_MODE_KEY)).toBe('columns')
  })

  it('amíg a vizuális mód nem elérhető, a mentett érték sem aktiválja, és nem választható', async () => {
    window.localStorage.setItem(EDITOR_MODE_KEY, 'visual')
    const editor = await load(false)

    expect(editor.available).toBe(false)
    expect(editor.mode.value).toBe('columns')
    editor.setMode('visual')
    expect(editor.mode.value).toBe('columns')
    expect(window.localStorage.getItem(EDITOR_MODE_KEY)).toBe('visual')
  })

  it('tiltott vagy hibás localStorage mellett is működik (a munkamenetben megjegyzi)', async () => {
    const fail = () => {
      throw new Error('tiltott')
    }
    installStorage({ getItem: fail, setItem: fail })
    const editor = await load(true)

    expect(editor.mode.value).toBe('columns')
    editor.setMode('visual')
    expect(editor.mode.value).toBe('visual')
  })
})
