/**
 * Plain names for routes. The demo shop's route ids (`store_home`) come from src/plan/catalog.ts; routes found on
 * a person's own site have generated ids, so their path is the name. Exports, plans and AI prompts keep the ids.
 */
const DEMO_ROUTES: Readonly<Record<string, { name: string; inSentence: string }>> = {
  store_home: { name: 'Home page', inSentence: 'the home page' },
  catalog_list: { name: 'Catalog', inSentence: 'the catalog' },
  product_detail: { name: 'Product page', inSentence: 'the product page' },
  ledger: { name: 'Recent orders', inSentence: 'the recent orders list' },
  order_create: { name: 'Place an order', inSentence: 'placing an order' },
  health: { name: 'Health check', inSentence: 'the health check' },
};

type RoutePaths = readonly { id: string; path: string }[];

const entryOf = (id: string, path: string | undefined) =>
  Object.hasOwn(DEMO_ROUTES, id) ? DEMO_ROUTES[id] : path === '/' ? DEMO_ROUTES['store_home'] : undefined;

/** The name of a route for a label. Text that is not a known route, such as `none`, comes back as it is. */
export function routeName(id: string, routes: RoutePaths = []): string {
  const path = routes.find((r) => r.id === id)?.path;
  return entryOf(id, path)?.name ?? path ?? id;
}

/** The same name inside a sentence. */
export function routePhrase(id: string, routes: RoutePaths = []): string {
  const path = routes.find((r) => r.id === id)?.path;
  return entryOf(id, path)?.inSentence ?? path ?? id;
}
