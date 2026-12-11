/** 轉換工具的實際入口（由 run.mjs 透過 Vite 載入，才能直接用 src 裡的 TypeScript）。 */
import { createAsk } from './ai'
import { main } from './cli'
import { townInfo } from './town'

export function run(argv: string[]): Promise<number> {
  const root = process.cwd()
  const log = (line: string) => console.log(line)
  return main(argv, { root, town: townInfo, createAsk: (provider) => createAsk(root, provider, log), log })
}
