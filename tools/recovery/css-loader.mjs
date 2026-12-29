/** Node recovery checks exercise logic, not browser style injection. */
export async function load(url, context, nextLoad) {
  if (url.endsWith('.css')) return { format: 'module', source: 'export default "";', shortCircuit: true };
  const mod = await nextLoad(url, context);
  // Offline GLB loaders need the same asset root Vite supplies to the browser.
  if (/\/src\/systems\/(?:crystal\/models|haven\/keeper-model|outfit\/assets)\.ts(?:\?|$)/.test(url))
    return { ...mod, source: 'import.meta.env ??= { BASE_URL: "/" };\n' + mod.source };
  return mod;
}
