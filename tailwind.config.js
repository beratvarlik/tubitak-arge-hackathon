/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Durum renkleri — tasarım kılavuzu ve cihaz LED'i ile uyumlu
        status: {
          waiting: { DEFAULT: '#7A716E', soft: '#F2EEEC', ink: '#4A4A50' }, // Bekliyor — sıcak gri
          alerting: { DEFAULT: '#D92D20', soft: '#FEF3F2', ink: '#B42318' }, // İlaç zamanı / uyarılıyor — marka kırmızısı
          open: { DEFAULT: '#F79009', soft: '#FEF0C7', ink: '#93370D' }, // Bölme açık / uyarı — kehribar
          water: { DEFAULT: '#F79009', soft: '#FEF0C7', ink: '#93370D' }, // Su bekleniyor — kehribar
          done: { DEFAULT: '#12B76A', soft: '#D1FADF', ink: '#05603A' }, // Tamamlandı — yeşil
          danger: { DEFAULT: '#D92D20', soft: '#FEF3F2', ink: '#912018' }, // Kaçırıldı / kritik — kırmızı
        },
        // Marka & ana aksiyon kırmızısı
        accent: { DEFAULT: '#D92D20', hover: '#B42318', soft: '#FEF3F2', ink: '#B42318' },
        // Koyu yüzey (sol menü, giriş paneli, LCD çerçeve)
        dark: { DEFAULT: '#1E1817', soft: '#3A302E', ink: '#B9B1AE' },
        // Nötrler
        ink: { DEFAULT: '#1D1D1F', muted: '#4A4A50', faint: '#7A716E' },
        line: '#EFE9E6',
        canvas: '#F6F2EF',
        surface: '#FFFFFF',
      },
      fontFamily: {
        sans: ['Figtree', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        display: ['"Bricolage Grotesque"', 'Figtree', 'system-ui', 'sans-serif'],
        mono: ['"Atkinson Hyperlegible Mono"', 'ui-monospace', 'monospace'],
      },
      // Rol ve ekran genişliğine göre değişen ölçek (bkz. src/index.css)
      fontSize: {
        meta: ['var(--fs-meta)', { lineHeight: '1.4' }],
        body: ['var(--fs-body)', { lineHeight: '1.5' }],
        lead: ['var(--fs-lead)', { lineHeight: '1.4' }],
        title: ['var(--fs-title)', { lineHeight: '1.25', fontWeight: '700' }],
        display: ['var(--fs-display)', { lineHeight: '1.1', fontWeight: '800' }],
      },
      minHeight: {
        touch: '48px', // en küçük dokunma alanı
        cta: '56px', // hasta ana butonu
      },
      borderRadius: {
        card: '16px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(40,20,15,.06)',
        pop: '0 8px 24px rgba(40,20,15,.12)',
      },
    },
  },
  plugins: [],
}
