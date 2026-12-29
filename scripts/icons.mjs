// Draws the app icons from public/icon.svg. Run again after changing it: node scripts/icons.mjs
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const svg = readFileSync('public/icon.svg', 'utf8')
const browser = await chromium.launch()
await Promise.all([['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]].map(async ([name, size]) => {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`)
  await page.screenshot({ path: `public/${name}.png` })
}))
await browser.close()
