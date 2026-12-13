/**
 * Map tile sources for the hikes maps.
 *
 * Tiles are served through the region-switching caching proxy (see
 * `tile-proxy/`), which transparently picks swisstopo inside Switzerland and
 * global providers (OpenTopoMap / Esri) elsewhere. The app just uses one
 * canonical scheme and never talks to the providers directly.
 *
 * To point back at swisstopo directly (e.g. local dev without the proxy),
 * change `TILE_BASE` here — it's the single switch.
 */
export const TILE_BASE = 'https://maps.bocken.org';

export const TILE_URL = {
	/** Schematic / topographic ("Karte"). */
	karte: `${TILE_BASE}/karte/{z}/{x}/{y}`,
	/** Satellite ("Luftbild"). */
	luftbild: `${TILE_BASE}/luftbild/{z}/{x}/{y}`,
	/** Satellite with vector labels on top — a MapLibre style whose imagery
	 * is the `luftbild` layer above; labels are swisstopo's in CH/LI and
	 * OpenFreeMap's elsewhere. See `#lib/hikes/imageryLayer.ts`. */
	luftbildStyle: `${TILE_BASE}/vt/styles/ch.swisstopo.imagerybasemap.vt/style.json`,
	/** Historical Dufour map — Switzerland only. */
	dufour: `${TILE_BASE}/dufour/{z}/{x}/{y}`
} as const;

/**
 * Tile-layer options that make the basemap sharp on high-DPI screens.
 *
 * Every provider behind the proxy serves plain 256 px tiles — there is no
 * `@2x` variant to ask for. So on a retina screen we do what Leaflet's own
 * `detectRetina` does: request tiles one zoom level deeper and draw each
 * into a 128 CSS px square, i.e. four deeper tiles cover the area one tile
 * used to, at twice the pixel density. The proxy and its nginx cache see
 * only ordinary `{z}/{x}/{y}` requests — just four times as many per view.
 *
 * Unlike `detectRetina: true` this keeps `maxZoom` where the caller put it.
 * Leaflet's flag lowers the layer's `maxZoom` by one, and because our maps
 * pin the *map's* max zoom to the provider's native max, the layer would go
 * blank at that last level. Instead `maxNativeZoom` stops the deeper
 * request one short of the provider's limit and Leaflet upscales the
 * native max level — exactly what a non-retina screen shows there today.
 *
 * @param nativeMaxZoom the provider's deepest zoom for this layer; also
 *   becomes the layer's `maxZoom`.
 */
export function tileLayerOptions(nativeMaxZoom: number): {
	maxZoom: number;
	maxNativeZoom: number;
	tileSize: number;
	zoomOffset: number;
} {
	const retina = typeof window !== 'undefined' && (window.devicePixelRatio || 1) > 1;
	if (!retina) {
		return { maxZoom: nativeMaxZoom, maxNativeZoom: nativeMaxZoom, tileSize: 256, zoomOffset: 0 };
	}
	return {
		maxZoom: nativeMaxZoom,
		maxNativeZoom: nativeMaxZoom - 1,
		tileSize: 128,
		zoomOffset: 1
	};
}

/**
 * Recorded GPS-track outline. A vivid, aggressive deep orange — punchy enough
 * to dominate the map (the route is the subject) and warm against the mostly
 * blue/green/grey surfaces, while the white casing carries the contrast over
 * any tile (topo, street, satellite). Distinct from the other map marks: green
 * start (nord14), red end (nord11) and the blue snapped-track overlay (nord10).
 * Draw the casing wider and below the core.
 */
export const ROUTE_COLOR = '#f4511e';
export const ROUTE_CASING = '#ffffff';

/** Combined attribution — the proxy may serve any provider depending on the
 * region in view, so all are credited. Shown in the page footer (the on-map
 * control is disabled). Thunderforest is the primary `karte` upstream abroad
 * when the proxy was built with a `THUNDERFOREST_API_KEY`; OpenTopoMap is
 * the no-key fallback. Both are credited so the attribution stays correct
 * regardless of which build is deployed. */
export const TILE_ATTRIBUTION =
	'&copy; <a href="https://www.swisstopo.admin.ch/" target="_blank" rel="noopener">swisstopo</a> · ' +
	'Maps &copy; <a href="https://www.thunderforest.com/" target="_blank" rel="noopener">Thunderforest</a>, ' +
	'Data &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · ' +
	'&copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> · ' +
	'<a href="https://opentopomap.org/" target="_blank" rel="noopener">OpenTopoMap</a> · ' +
	'&copy; <a href="https://www.esri.com/" target="_blank" rel="noopener">Esri</a>';
