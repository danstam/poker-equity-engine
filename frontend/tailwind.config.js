/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        felt: {
          950: '#071411',
          900: '#0b1f1b',
          800: '#12332b',
          700: '#174437',
          600: '#1c5a49',
        },
        brass: {
          400: '#d8b777',
          300: '#ecd6a3',
          200: '#f7ebca',
        },
        ember: {
          500: '#c96d43',
          400: '#dd885d',
        },
      },
      boxShadow: {
        table: '0 30px 80px rgba(0, 0, 0, 0.45)',
        card: '0 18px 35px rgba(0, 0, 0, 0.28)',
      },
      backgroundImage: {
        grain:
          'radial-gradient(circle at top, rgba(236, 214, 163, 0.08), transparent 34%), radial-gradient(circle at 20% 20%, rgba(201, 109, 67, 0.10), transparent 28%), linear-gradient(135deg, rgba(255, 255, 255, 0.02), transparent)',
      },
    },
  },
  plugins: [],
}
