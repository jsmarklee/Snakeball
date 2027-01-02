import { defineConfig } from '@apps-in-toss/web-framework/config';

// Deliberately separate from any registered app. For local packaging checks only.
export default defineConfig({
  appName: 'balldozer-local-qa',
  brand: { primaryColor: '#63f8cf' },
  permissions: [],
  navigationBar: {
    withBackButton: false, withHomeButton: false, withTitle: false,
    transparentBackground: true, theme: 'dark',
  },
  webView: {
    bounces: false, pullToRefreshEnabled: false, overScrollMode: 'never',
    allowsBackForwardNavigationGestures: false,
  },
  webBundleDir: 'dist/web',
});
