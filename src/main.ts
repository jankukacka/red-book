import { mount } from 'svelte'
// Book typeface, self-hosted (the CSP allows only our own fonts). Upright + italic.
import '@fontsource-variable/crimson-pro'
import '@fontsource-variable/crimson-pro/wght-italic.css'
import './app.css'
import App from './App.svelte'

const app = mount(App, {
  target: document.getElementById('app')!,
})

export default app
