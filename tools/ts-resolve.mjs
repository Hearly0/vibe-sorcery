// Lets Node run the mod's TypeScript as is: its imports have no extension ('./i18n'),
// as the mod's own runtime allows. This hook tries '.ts' then '.tsx' when a relative import is not found.
import { registerHooks } from 'node:module'

registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx)
    } catch (err) {
      if (!/^\.{1,2}\//.test(spec) || /\.[cm]?[jt]sx?$/.test(spec)) throw err
      for (const ext of ['.ts', '.tsx']) {
        try {
          return next(spec + ext, ctx)
        } catch {}
      }
      throw err
    }
  },
})
