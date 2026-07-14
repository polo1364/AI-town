import type { MapProject } from '../domain/mapProject'
import { mapProjectSchema } from '../domain/mapProjectSchema'

const UNSUPPORTED_PROJECT_MESSAGE = 'Unsupported map project'

export function validateProject(project: unknown): MapProject {
  const result = mapProjectSchema.safeParse(project)
  if (!result.success) throw new Error(UNSUPPORTED_PROJECT_MESSAGE)
  return result.data
}

export async function importProject(text: string): Promise<MapProject> {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error(UNSUPPORTED_PROJECT_MESSAGE)
  }
  return validateProject(value)
}

export function exportProject(project: unknown): string {
  return `${JSON.stringify(validateProject(project), null, 2)}\n`
}
