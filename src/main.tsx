import '@fontsource-variable/anek-latin/wdth.css'
import '@fontsource-variable/anek-devanagari'
import '@fontsource-variable/anek-tamil'
import '@fontsource-variable/anek-telugu'
import '@fontsource-variable/anek-kannada'
import '@fontsource-variable/anek-malayalam'
import '@fontsource-variable/anek-bangla'
import '@fontsource-variable/anek-gujarati'
import '@fontsource-variable/anek-gurmukhi'
import '@fontsource-variable/anek-odia'
import './ui/app.css'
import { createRoot } from 'react-dom/client'
import { useShop } from './state/shop'
import { useView } from './state/show'
import { App } from './ui/App'
import { useTalk } from './voice/line'

if (import.meta.env.DEV) Object.assign(window, { dabba: { useTalk, useShop, useView } })

// The carton's print is drawn with the same font, so it has to be there first.
const ready = Promise.all([500, 700, 800].map((w) => document.fonts.load(`${w} 20px "Anek Latin Variable"`, 'dabba ₹')))
void Promise.race([ready, new Promise((ok) => setTimeout(ok, 1500))]).then(() => createRoot(document.getElementById('root')!).render(<App />))
