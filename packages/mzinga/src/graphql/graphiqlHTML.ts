/**
 * The GraphiQL page served at `routes.graphQLPlayground`.
 *
 * GraphiQL and its dependencies load from esm.sh, pinned to exact versions with
 * subresource integrity hashes, as in GraphiQL's official CDN example
 * (graphql/graphiql, examples/graphiql-cdn). Nothing is installed from npm.
 * To upgrade, copy the versions and hashes from that example.
 */

const GRAPHIQL = 'graphiql@6.0.1'
const GRAPHIQL_REACT = '@graphiql/react@1.0.2'
const GRAPHIQL_TOOLKIT = '@graphiql/toolkit@1.0.1'
const REACT = '19.3.1'
const GRAPHQL = 'graphql@17.1.0'

const importMap = {
  imports: {
    '@emotion/is-prop-valid': 'data:text/javascript,',
    '@graphiql/react': `https://esm.sh/${GRAPHIQL_REACT}?standalone&external=react,react-dom,graphql,@graphiql/toolkit,@emotion/is-prop-valid`,
    '@graphiql/toolkit': `https://esm.sh/${GRAPHIQL_TOOLKIT}?standalone&external=graphql`,
    graphiql: `https://esm.sh/${GRAPHIQL}?standalone&external=react,react-dom,@graphiql/react,graphql`,
    'graphiql/': `https://esm.sh/${GRAPHIQL}/`,
    'graphiql/setup-workers/esm.sh': `https://esm.sh/${GRAPHIQL}/setup-workers/esm.sh?deps=${GRAPHIQL_REACT}`,
    graphql: `https://esm.sh/${GRAPHQL}`,
    react: `https://esm.sh/react@${REACT}`,
    'react-dom': `https://esm.sh/react-dom@${REACT}`,
    'react-dom/': `https://esm.sh/react-dom@${REACT}/`,
    'react/': `https://esm.sh/react@${REACT}/`,
  },
  integrity: {
    [`https://esm.sh/${GRAPHIQL_REACT}?standalone&external=react,react-dom,graphql,@graphiql/toolkit,@emotion/is-prop-valid`]:
      'sha384-l7ukmrEncCH4OVE82rB/fvROXefPrD96+msChs3WAc4GNgXTQHE2Bu7dofHoJyNE',
    [`https://esm.sh/${GRAPHIQL_TOOLKIT}?standalone&external=graphql`]:
      'sha384-LJfJElsaFLvP+2p/Cv6GTlXk88pgwUa6vLWpPyyH1KAaiN5DqnxqSg261OtgXolz',
    [`https://esm.sh/${GRAPHIQL}`]:
      'sha384-l5WEWNn2rXt8weGDnQhKPCwNjGcnMcKvMgAMsTyLUgOa+SW+L33iARiFkU9ANjYm',
    [`https://esm.sh/${GRAPHIQL}/setup-workers/esm.sh?deps=${GRAPHIQL_REACT}`]:
      'sha384-VVBbJdhuhI9iFxrgKgLiRdSgID2VrBVN/39iCObAUzIKnjAesl4iH2u4QkOM435C',
    [`https://esm.sh/${GRAPHIQL}?standalone&external=react,react-dom,@graphiql/react,graphql`]:
      'sha384-QtaP5o0h9IgfUFNxM4IMKTUY13lZZMCQxQT36Urb76+Nb4zhU3hojmdMaYyELzMK',
    [`https://esm.sh/${GRAPHQL}`]:
      'sha384-hdUYl3n29QjYvHsW+Ytx5SmSpSVSoLFp2IN/zVmKJCSWHtHWJuoxez3Az1mFbBTC',
    [`https://esm.sh/react-dom@${REACT}`]:
      'sha384-FKbbSw/nINZRM0ej/iwjfXbJeAZMJdBKqKmn/I+aIM4Io5qupmM8sZJxaJZDO0sv',
    [`https://esm.sh/react@${REACT}`]:
      'sha384-ut1U+oIs0ClaOE7uF1+DZAaHVvYvEJZME3mUuqn95yVqQ70a+8u2LN2LD37JgJkO',
  },
}

const STYLESHEET = {
  href: `https://esm.sh/${GRAPHIQL}/dist/style.css`,
  integrity: 'sha384-kZw6gcc6QxUhS9natgW63nMJYA/u+v0MRKt8dCsiLcdw89v6rt7aeCf1IYtVpHJf',
}

/** JSON that is safe inside a `<script>` element. */
const scriptJSON = (value: unknown): string =>
  JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')

const escapeHTML = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function graphiqlHTML({ endpoint, title }: { endpoint: string; title: string }): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex" />
    <title>${escapeHTML(title)}</title>
    <style>
      body { margin: 0; }
      #graphiql { height: 100dvh; }
      .loading {
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        color-scheme: light dark;
        background: Canvas;
        color: CanvasText;
        font: 14px/1.5 system-ui, sans-serif;
      }
    </style>
    <link rel="stylesheet" href="${STYLESHEET.href}" integrity="${STYLESHEET.integrity}" crossorigin="anonymous" />
    <script type="importmap">${scriptJSON(importMap)}</script>
    <script type="module">
      import React from 'react';
      import ReactDOM from 'react-dom/client';
      import { GraphiQL } from 'graphiql';
      import { createTransport } from '@graphiql/toolkit';
      import 'graphiql/setup-workers/esm.sh';

      const transport = createTransport({
        url: ${scriptJSON(endpoint)},
        method: 'POST',
        enableIncrementalDelivery: false,
        fetch: (input, init) => window.fetch(input, { ...init, credentials: 'include' }),
      });

      ReactDOM.createRoot(document.getElementById('graphiql')).render(
        React.createElement(GraphiQL, { transport, defaultEditorToolsVisibility: true }),
      );
    </script>
  </head>
  <body>
    <div id="graphiql"><div class="loading" role="status">Loading GraphiQL…</div></div>
  </body>
</html>
`
}
