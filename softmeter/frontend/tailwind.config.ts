import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        electric: '#007BFF',
        energy: '#00C853',
        amber: '#FFB300',
        critical: '#D50000',
        surface: '#1E1E1E',
        panel: '#262626',
        line: '#343434',
        ink: '#E5E5E5',
        mute: '#9CA3AF',
        brand: {
          primary: '#006970',
          'primary-container': '#00a1ab',
          'on-primary': '#ffffff',
          background: '#f7f9ff',
          'on-surface': '#0f1d29',
          'on-surface-variant': '#3d494a',
          'surface-container-high': '#EDF4F9',
          'outline-variant': '#d6e4f5',
          'error-container': '#ffdad6',
          'on-error-container': '#93000a',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Roboto', 'system-ui', 'sans-serif'],
        hanken: ['Hanken Grotesk', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
