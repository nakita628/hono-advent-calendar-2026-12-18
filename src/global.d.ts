// The second argument of c.render() in a page: the props src/routes/_renderer.tsx receives.
import 'hono'

declare module 'hono' {
  interface ContextRenderer {
    (content: string | Promise<string>, props?: { title?: string }): Response | Promise<Response>
  }
}
