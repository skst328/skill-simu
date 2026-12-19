import { createHash } from 'node:crypto'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * 公開版の index.html に CSP を書き、外部への通信や外部のファイルの読み込みをブラウザに止めさせる。
 * GitHub Pages はレスポンスヘッダーを設定できないので meta で書く。開発サーバーは HMR のために
 * inline のスクリプトと WebSocket を使うので、ビルドのときだけ入れる
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        // inline のスクリプト（表示モードを最初の描画前に当てるもの）は、中身のハッシュで許す
        const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
          ([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`,
        )
        const policy = [
          "default-src 'none'",
          `script-src 'self' ${hashes.join(' ')}`,
          // 部品の style 属性（CSS 変数など）を使う
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data:",
          "font-src 'self'",
          // 検索の Worker が防具・装飾品の JSON を読む
          "connect-src 'self'",
          "worker-src 'self'",
          "base-uri 'none'",
          "form-action 'none'",
        ].join('; ')
        const charset = '<meta charset="UTF-8" />'
        if (!html.includes(charset)) throw new Error('index.html に CSP を入れる場所（meta charset）がない')
        // スクリプトより前に置かないと、それより前のものには効かない
        return html.replace(charset, `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`)
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // GitHub Pages はリポジトリ名のサブパスで配信される。開発サーバーは / のままにする
  base: mode === 'production' ? '/skill-simu/' : '/',
  plugins: [react(), tailwindcss(), contentSecurityPolicy()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  build: {
    // 画面の JS はほとんどが React と Base UI で、標準の 500 kB を少し超える。大きく増えたときには気づけるよう、上げ幅は小さくする
    chunkSizeWarningLimit: 600,
  },
}))
