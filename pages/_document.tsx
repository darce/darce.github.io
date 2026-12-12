import { Html, Head, Main, NextScript } from 'next/document'
import { THEME_STORAGE_KEY } from '../contexts/ThemeContext'

const themeBootstrap = `
try {
  var theme = localStorage.getItem('${THEME_STORAGE_KEY}');
  if (theme === 'light' || theme === 'dark') {
    document.body.setAttribute('data-theme', theme);
    if (theme === 'light') {
      document.body.classList.replace('dark', 'light');
      document.body.classList.replace('theme--dark', 'theme--default');
    }
    var colorScheme = document.querySelector('meta[name="color-scheme"]');
    if (colorScheme) colorScheme.setAttribute('content', theme);
  }
} catch (e) {}
`

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="dark light" />
      </Head>
      <body data-theme="dark" className="dark theme--dark">
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
