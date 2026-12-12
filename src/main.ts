import { mount } from 'svelte'
import './lib/stores/theme.svelte'
import './styles/theme.css'
import App from './App.svelte'

mount(App, {
  target: document.getElementById('app')!,
})
