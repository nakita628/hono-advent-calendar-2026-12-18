import { Link, useRouterState } from 'hono-client-router'
import { jsxRenderer } from 'hono-client-router/jsx-renderer'
import { Toaster } from 'hono-hot-toast'
import { css, Style } from 'hono/css'

// The layout of every page. The second argument of c.render() arrives as props. The toasts
// (hono-hot-toast) live here, outside the pages: one that a form shows stays on screen while the
// form moves to another page.
//
// The styles are hono/css, each written where it is used. <Style> is the <style> element they go
// into: hono-client-router keeps the layout mounted across navigations, and the element with it.
// Its text is what every page shares: the colors by role, which the toasts read too, and the look
// of the elements themselves. The class of a component comes after it in the sheet, so it wins
// over a rule as specific.
export default jsxRenderer(({ children, title }) => {
  const loading = useRouterState((state) => state.status === 'loading')
  return (
    <>
      <Style>{css`
        :root {
          color-scheme: light;
          --page: #f9f9f9;
          --surface-1: #ffffff;
          --text-primary: #191919;
          --text-secondary: #666666;
          --link: #1b64be;
          --accent: #1b64be;
          --on-accent: #ffffff;
          --name: #117a43;
          --highlight: #fff6cc;
          --grid: #e7e7e7;
          --axis: #c2c2c2;
          --border: rgba(11, 11, 11, 0.1);
          --danger: #b42318;
          font-family:
            system-ui, -apple-system, 'Segoe UI', 'Hiragino Sans', 'Noto Sans JP', sans-serif;
          line-height: 1.6;
          color: var(--text-primary);
          background: var(--page);
        }
        @media (prefers-color-scheme: dark) {
          :root {
            color-scheme: dark;
            --page: #0b0b0b;
            --surface-1: #191919;
            --text-primary: #efefef;
            --text-secondary: #9c9c9c;
            --link: #84b9f3;
            --accent: #338ced;
            --on-accent: #ffffff;
            --name: #5dd39e;
            --highlight: #33300f;
            --grid: #303030;
            --axis: #474747;
            --border: rgba(255, 255, 255, 0.1);
            --danger: #f97066;
          }
        }
        body {
          margin: 0;
        }
        a {
          color: var(--link);
        }
        :focus-visible {
          outline: 2px solid var(--accent);
          outline-offset: 2px;
        }
        h1 {
          margin: 0 0 0.5rem;
          font-size: 1.5rem;
          line-height: 1.3;
        }
        h2 {
          margin: 0 0 0.5rem;
          font-size: 1.125rem;
        }
        small {
          color: var(--text-secondary);
          font-size: 0.875rem;
          font-weight: 400;
        }
        fieldset {
          margin: 1rem 0 0;
          padding: 0;
          border: none;
        }
        legend {
          float: left;
          width: 100%;
          margin-bottom: 0.5rem;
          padding: 0;
          font-weight: 600;
        }
        legend + * {
          clear: both;
        }
        label {
          display: block;
          margin: 1rem 0 0;
        }
        label > span {
          display: block;
          margin-bottom: 0.25rem;
          font-weight: 600;
        }
        fieldset label {
          margin-top: 0.5rem;
        }
        fieldset label > span {
          font-weight: 400;
        }
        input[type='text'],
        input[type='password'],
        textarea {
          box-sizing: border-box;
          width: 100%;
          padding: 0.5rem 0.75rem;
          font: inherit;
          color: inherit;
          background: var(--page);
          border: 1px solid var(--axis);
          border-radius: 6px;
        }
        input[aria-invalid='true'],
        textarea[aria-invalid='true'] {
          border-color: var(--danger);
        }
        textarea {
          min-height: 6rem;
        }
        button {
          padding: 0.5rem 1.25rem;
          font: inherit;
          font-weight: 600;
          color: var(--on-accent);
          background: var(--accent);
          border: none;
          border-radius: 6px;
          cursor: pointer;
        }
        button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
      `}</Style>
      <header
        class={css`
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem 1.5rem;
          align-items: baseline;
          padding: 1rem max(1rem, calc((100% - 48rem) / 2));
          background: var(--surface-1);
          border-bottom: 1px solid var(--border);
          & nav {
            display: flex;
            gap: 1rem;
          }
        `}
      >
        <Link
          to="/"
          activeClass=""
          class={css`
            color: var(--text-primary);
            font-weight: 600;
            text-decoration: none;
          `}
        >
          Hono Advent Calendar 2026 掲示板
        </Link>
        <nav>
          <Link to="/" activeClass="">
            スレッド一覧
          </Link>
          <Link to="/new">スレッドを立てる</Link>
        </nav>
      </header>
      {/* hono/jsx writes aria-busy={true} as aria-busy="": the strings are what ARIA reads. */}
      <main
        aria-busy={loading ? 'true' : 'false'}
        class={css`
          max-width: 48rem;
          margin: 0 auto;
          padding: 1.5rem 1rem 3rem;
          &[aria-busy='true'] {
            opacity: 0.6;
          }
        `}
      >
        {title !== undefined && <h1>{title}</h1>}
        {children}
      </main>
      <Toaster
        toastOptions={{
          style: { background: 'var(--surface-1)', color: 'var(--text-primary)' },
        }}
      />
    </>
  )
})
