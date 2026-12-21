/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      // Los colores de docs/design/referencia-registro.jpeg
      colors: {
        crema: '#fdf7ee',
        tinta: '#2f2a33',
        rosa: { claro: '#f8dcdf', DEFAULT: '#eeb0b6', fuerte: '#e8959f' },
        azul: { claro: '#d9e9f4', DEFAULT: '#b5d0e0', fuerte: '#8fb6d0', texto: '#4d7590' },
      },
      fontFamily: {
        titulo: ['"Baloo 2"', 'sans-serif'],
        sans: ['Nunito', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
