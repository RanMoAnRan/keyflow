import { articleWordsPlugin } from './scripts/articleWords'
import { examplesPlugin, notesPlugin } from './scripts/examples'
import react from '@vitejs/plugin-react'
import { getLastCommit } from 'git-last-commit'
import jotaiDebugLabel from 'jotai/babel/plugin-debug-label'
import jotaiReactRefresh from 'jotai/babel/plugin-react-refresh'
import path from 'node:path'
import { visualizer } from 'rollup-plugin-visualizer'
import Icons from 'unplugin-icons/vite'
import { defineConfig } from 'vite'
import type { PluginOption } from 'vite'

// https://vitejs.dev/config/
export default defineConfig(async ({ mode }) => {
  const latestCommitHash = await new Promise<string>((resolve) => {
    return getLastCommit((err, commit) => (err ? 'unknown' : resolve(commit.shortHash)))
  })
  const isPagesDeploy = process.env.REACT_APP_DEPLOY_ENV === 'pages'

  return {
    base: isPagesDeploy ? '/qwerty-learner/' : '/',
    plugins: [
      react({ babel: { plugins: [jotaiDebugLabel, jotaiReactRefresh] } }),
      visualizer() as PluginOption,
      examplesPlugin() as PluginOption,
      notesPlugin() as PluginOption,
      articleWordsPlugin() as PluginOption,
      Icons({
        compiler: 'jsx',
        jsx: 'react',
      }),
    ],
    build: {
      minify: true,
      outDir: 'build',
      sourcemap: false,
    },
    esbuild: {
      drop: mode === 'development' ? [] : ['console', 'debugger'],
    },
    define: {
      REACT_APP_DEPLOY_ENV: JSON.stringify(process.env.REACT_APP_DEPLOY_ENV),
      LATEST_COMMIT_HASH: JSON.stringify(latestCommitHash + (process.env.NODE_ENV === 'production' ? '' : ' (dev)')),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    css: {
      modules: {
        localsConvention: 'camelCaseOnly',
      },
    },
    server: {
      proxy: {
        '/api/youdao-dictvoice': {
          target: 'https://dict.youdao.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/youdao-dictvoice/, '/dictvoice'),
        },
      },
    },
  }
})
