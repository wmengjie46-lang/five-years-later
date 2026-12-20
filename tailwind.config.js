/** @type {import('tailwindcss').Config} */
// 全站配色（SPEC 补充 v1.18、v1.19、v1.21）：从樱花河道背景里取色——樱花粉做主色，天空蓝做辅色，
// 文字是带蓝调的深靛色，比之前的灰玫瑰明亮、干净。直接替换 indigo（主色）和 gray，所有页面的颜色一起变。
// blush 这个名字保留，但现在是天空蓝：和粉色主色拉开区别，用在提醒、缺口和渐变的另一端。
export default {
  content: [
    "./index.html",
    "./desk.html",
    "./src/client/**/*.{js,ts,jsx,tsx}",
    "./src/desk/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        indigo: {
          50: '#fff4f8',
          100: '#ffe4ef',
          200: '#fdcade',
          300: '#f9a9c8',
          400: '#f288b2',
          500: '#e66a9c',
          600: '#d14f86',
          700: '#b23d6d',
          800: '#8c3157',
          900: '#652641',
        },
        gray: {
          50: '#f7f9fd',
          100: '#eef2fa',
          200: '#dfe5f3',
          300: '#c5cee6',
          400: '#9aa5c8',
          500: '#6c77a0',
          600: '#525c85',
          700: '#3f476c',
          800: '#2c3255',
          900: '#1d213d',
        },
        // 辅助色：天空蓝（提醒、缺口、渐变另一端）、薄荷绿（完成、状态好）
        blush: { 50: '#eff8ff', 100: '#dcefff', 300: '#a8d5f6', 500: '#6cb2e8', 700: '#3a80bd' },
        mint: { 50: '#ecfaf3', 100: '#d3f3e3', 300: '#93dcb8', 500: '#4fbb89', 700: '#2e8a62' },
      },
      boxShadow: {
        soft: '0 10px 36px rgba(70, 90, 160, 0.14)',
        float: '0 20px 60px rgba(70, 90, 160, 0.22)',
        glass: 'inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 10px 36px rgba(70, 90, 160, 0.14)',
      },
      fontFamily: {
        // 标题用衬线体，有故事感；中文落到系统宋体
        story: ['"Songti SC"', '"STSong"', '"Noto Serif SC"', '"Source Han Serif SC"', 'Georgia', 'serif'],
        sans: ['"PingFang SC"', '"HarmonyOS Sans SC"', '"MiSans"', '"Microsoft YaHei"', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
