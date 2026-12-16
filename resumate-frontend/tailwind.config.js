/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        sans: ['Source Sans 3', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        paper: '#f3efe4',
        card: '#fffdf8',
        ink: '#1c1915',
        copper: '#9a3412',
        line: '#e4dcc8',
      },
    },
  },
  plugins: [],
};
