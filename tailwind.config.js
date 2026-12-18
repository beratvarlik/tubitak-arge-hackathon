/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Durum renkleri — cihazdaki RGB LED ile birebir aynı anlam
        status: {
          waiting: { DEFAULT: '#6B7280', soft: '#F1F2F4', ink: '#374151' }, // Bekliyor — gri
          alerting: { DEFAULT: '#2563EB', soft: '#DBE7FE', ink: '#1E3A8A' }, // Uyarılıyor — mavi
          open: { DEFAULT: '#EAB308', soft: '#FEF6C3', ink: '#713F12' }, // Bölme açık — sarı
          water: { DEFAULT: '#06B6D4', soft: '#CDF7FD', ink: '#155E75' }, // Su bekleniyor — turkuaz
          done: { DEFAULT: '#16A34A', soft: '#DCFCE7', ink: '#14532D' }, // Tamamlandı — yeşil
          danger: { DEFAULT: '#DC2626', soft: '#FEE2E2', ink: '#7F1D1D' }, // Kaçırıldı/Engellendi — kırmızı
        },
        // Tek vurgu rengi (durum renkleriyle karışmasın diye mor)
        accent: { DEFAULT: '#5B4BDB', hover: '#4A3BC4', soft: '#EEEBFC', ink: '#33298F' },
        // Nötrler
        ink: { DEFAULT: '#1C1F26', muted: '#545B68', faint: '#868D99' },
        line: '#E3E5EA',
        canvas: '#F5F6F8',
        surface: '#FFFFFF',
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
      },
      // Rol ve ekran genişliğine göre değişen ölçek (bkz. src/index.css)
      fontSize: {
        meta: ['var(--fs-meta)', { lineHeight: '1.4' }],
        body: ['var(--fs-body)', { lineHeight: '1.5' }],
        lead: ['var(--fs-lead)', { lineHeight: '1.4' }],
        title: ['var(--fs-title)', { lineHeight: '1.25', fontWeight: '700' }],
        display: ['var(--fs-display)', { lineHeight: '1.15', fontWeight: '800' }],
      },
      minHeight: {
        touch: '48px', // en küçük dokunma alanı
        cta: '56px', // hasta ana butonu
      },
      borderRadius: {
        card: '16px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(16,24,40,.04), 0 1px 3px rgba(16,24,40,.06)',
        pop: '0 8px 24px rgba(16,24,40,.14)',
      },
    },
  },
  plugins: [],
}
