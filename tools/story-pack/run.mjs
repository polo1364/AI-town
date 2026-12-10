// npm run story-pack 的進入點：用 Vite 載入 TypeScript 原始碼（src 裡的 import 沒有副檔名，Node 不能直接跑）。
import { runnerImport } from 'vite'

const { module } = await runnerImport('./tools/story-pack/index.ts', { configFile: false, root: process.cwd(), logLevel: 'error' })
process.exitCode = await module.run(process.argv.slice(2))
