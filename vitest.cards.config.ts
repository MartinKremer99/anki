import { defineConfig } from 'vitest/config'

/** Checks the card files in private/, which are not part of the repository. */
export default defineConfig({ test: { include: ['scripts/cards.test.ts'] } })
