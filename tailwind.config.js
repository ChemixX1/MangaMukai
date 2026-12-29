/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class', // Importante para tu hook de tema
  theme: {
    extend: {
      fontFamily: {
        anta: ['Anta', 'sans-serif'],
        dela: ['"Dela Gothic One"', 'Montserrat', 'sans-serif'],
        montserrat: ['Montserrat', 'sans-serif'],
      },
      colors: {
        surface: 'rgb(var(--mm-surface) / <alpha-value>)',
        ink: 'rgb(var(--mm-ink) / <alpha-value>)',
        panel: 'rgb(var(--mm-panel) / <alpha-value>)',
        muted: 'rgb(var(--mm-ink) / var(--mm-muted-alpha))',
        line: 'rgb(115 115 115 / var(--mm-line-alpha))',
        'mukai-magenta': '#ff008c',
        'mukai-purple': '#b000ad',
        // Tu amarillo mostaza específico
        'brand-yellow': '#eab308', 
        
        // Tus colores oscuros personalizados
        'dark-bg': '#0a0a0a',     
        'dark-surface': '#171717',
      },
      keyframes: {
        'dot-blink': { '0%, 100%': { opacity: '1' }, '50%': { opacity: '.45' } },
        'ring-trace': { from: { strokeDasharray: '0 239' }, to: { strokeDasharray: '239 0' } },
      },
      animation: {
        'dot-blink': 'dot-blink 2.8s ease-in-out infinite',
        'ring-trace': 'ring-trace .65s ease-out',
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"), // Asegúrate de tenerlo: npm i tailwindcss-animate
  ],
}
