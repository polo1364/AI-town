import { z } from 'zod'

const halfGridPointSchema = z
  .object({
    x: z.number().int(),
    y: z.number().int(),
  })
  .strict()

const collisionRectSchema = z
  .object({
    x: z.number().int(),
    y: z.number().int(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  })
  .strict()

const mapObjectSchema = z
  .object({
    id: z.string(),
    assetId: z.string(),
    name: z.string(),
    position: halfGridPointSchema,
    layerId: z.string(),
    visible: z.boolean(),
    locked: z.boolean(),
    collision: z.array(collisionRectSchema),
    interaction: z
      .object({
        action: z.string(),
        standAt: halfGridPointSchema,
        facing: z.enum(['up', 'down', 'left', 'right']),
      })
      .strict()
      .nullable(),
    rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
  })
  .strict()

const mapSceneSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    kind: z.enum(['outdoor', 'indoor']),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    tileLayers: z.array(
      z
        .object({
          id: z.string(),
          name: z.string(),
          tiles: z.record(z.string(), z.string()),
        })
        .strict(),
    ),
    objects: z.array(mapObjectSchema),
    spawnPoints: z.array(
      z
        .object({
          id: z.string(),
          position: halfGridPointSchema,
        })
        .strict(),
    ),
    portals: z.array(
      z
        .object({
          id: z.string(),
          position: halfGridPointSchema,
          targetSceneId: z.string(),
          targetSpawnId: z.string(),
        })
        .strict(),
    ),
  })
  .strict()

const mapScenesSchema = z
  .array(mapSceneSchema)
  .min(2)
  .superRefine((scenes, context) => {
    if (scenes.filter((scene) => scene.kind === 'outdoor').length !== 1) {
      context.addIssue({ code: 'custom', message: 'Expected exactly one outdoor scene' })
    }
    if (!scenes.some((scene) => scene.kind === 'indoor')) {
      context.addIssue({ code: 'custom', message: 'Expected at least one indoor scene' })
    }
  })

export const mapProjectSchema = z
  .object({
    schemaVersion: z.literal(1),
    projectId: z.string(),
    name: z.string(),
    gridSize: z.literal(24),
    assetPackIds: z.array(z.string()),
    scenes: mapScenesSchema,
  })
  .strict()
