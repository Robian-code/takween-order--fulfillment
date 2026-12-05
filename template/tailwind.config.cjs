// Tailwind config for the screen-fit template (build tool only — the compiled CSS is inlined into one offline file).
// fluid-* utilities: a modular type scale locked between two viewport widths with clamp() (Riethmuller / Utopia method:
// size = min at minVw, max at maxVw, linear in between). Ratio 1.2 on small screens, 1.333 on large ones. Written here
// from the published method; no plugin package is used.
const plugin = require('tailwindcss/plugin');
const MIN_VW = 360, MAX_VW = 3840, BASE_MIN = 14, BASE_MAX = 22, R_MIN = 1.2, R_MAX = 1.333;
const r = (v) => +v.toFixed(4);
function fluid(step) {
  const lo = BASE_MIN * Math.pow(R_MIN, step), hi = BASE_MAX * Math.pow(R_MAX, step);
  const slope = (hi - lo) / (MAX_VW - MIN_VW), icpt = lo - slope * MIN_VW;
  return `clamp(${r(lo / 16)}rem, calc(${r(slope * 100)}vw + ${r(icpt / 16)}rem), ${r(hi / 16)}rem)`;
}
module.exports = {
  content: ['./template/src/index.html'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: { brand: { 50: '#EEF6F7', 100: '#D3E8EC', 500: '#0F6E84', 600: '#0B5A6C', 700: '#08495A' } },
      fontFamily: { sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'Roboto', 'Arial', 'sans-serif'] },
    },
  },
  plugins: [plugin(({ addUtilities }) => {
    const steps = { xs: -2, sm: -1, base: 0, lg: 1, xl: 2, '2xl': 3, '3xl': 4 };
    addUtilities(Object.fromEntries(Object.entries(steps).map(([k, s]) => [`.fluid-${k}`, { fontSize: fluid(s), lineHeight: s > 1 ? '1.2' : '1.45' }])));
  })],
};
