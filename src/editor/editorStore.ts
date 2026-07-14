import { create } from 'zustand'

import { createEmptyProject } from '../domain/mapProject'
import type { HalfGridPoint, MapProject } from '../domain/mapProject'
import type { EditorCommand } from './commands'

const HISTORY_LIMIT = 100

interface EditorState {
  project: MapProject
  activeSceneId: string
  selectedObjectId: string | null
  past: EditorCommand[]
  future: EditorCommand[]
  previewObjectId: string | null
  previewPosition: HalfGridPoint | null
  loadProject(project: MapProject): void
  setActiveScene(sceneId: string): void
  selectObject(objectId: string | null): void
  execute(command: EditorCommand): void
  undo(): void
  redo(): void
  previewObjectMove(objectId: string, position: HalfGridPoint): void
  commitObjectMove(command: EditorCommand): void
  cancelObjectMove(): void
}

export const useEditorStore = create<EditorState>((set) => ({
  project: createEmptyProject('Untitled'),
  activeSceneId: 'outdoor',
  selectedObjectId: null,
  past: [],
  future: [],
  previewObjectId: null,
  previewPosition: null,

  loadProject: (project) => set({
    project,
    activeSceneId: project.scenes[0]?.id ?? '',
    selectedObjectId: null,
    past: [],
    future: [],
    previewObjectId: null,
    previewPosition: null,
  }),
  setActiveScene: (activeSceneId) => set({
    activeSceneId,
    selectedObjectId: null,
    previewObjectId: null,
    previewPosition: null,
  }),
  selectObject: (selectedObjectId) => set({ selectedObjectId }),
  execute: (command) => set((state) => ({
    project: command.apply(state.project),
    past: [...state.past, command].slice(-HISTORY_LIMIT),
    future: [],
  })),
  undo: () => set((state) => {
    const command = state.past.at(-1)
    if (!command) return state
    return {
      project: command.revert(state.project),
      past: state.past.slice(0, -1),
      future: [command, ...state.future],
    }
  }),
  redo: () => set((state) => {
    const [command, ...future] = state.future
    if (!command) return state
    return {
      project: command.apply(state.project),
      past: [...state.past, command].slice(-HISTORY_LIMIT),
      future,
    }
  }),
  previewObjectMove: (previewObjectId, previewPosition) => set({
    previewObjectId,
    previewPosition: { ...previewPosition },
  }),
  commitObjectMove: (command) => set((state) => ({
    project: command.apply(state.project),
    past: [...state.past, command].slice(-HISTORY_LIMIT),
    future: [],
    previewObjectId: null,
    previewPosition: null,
  })),
  cancelObjectMove: () => set({ previewObjectId: null, previewPosition: null }),
}))
