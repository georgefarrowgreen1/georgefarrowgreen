/* tslint:disable */
/* eslint-disable */

/**
 * connectorWaypoints(tracks, scouts, query) → [-1] or [n, (x, y) × n]
 */
export function connector_waypoints(tracks: Float64Array | number[], scouts: Float64Array | number[], start_lon: number, start_lat: number, metres: number, surface_code: number, avoid_unpaved: boolean): Float64Array;

/**
 * excursionWaypoints(route, { from, to }, query) → [-1] or [n, (x, y) × n]
 */
export function excursion_waypoints(route: Float64Array | number[], from: number, to: number, start_lon: number, start_lat: number, metres: number, surface_code: number, avoid_unpaved: boolean): Float64Array;

/**
 * indexedWaypoints(corridors.slice(0, 16), query, seedBearing) → [-1] or [rank, bit, outbound, homeward]: the
 * wrapper returns the corridor's own points, as the JS does.
 */
export function indexed_waypoints(corridors: any, start_lon: number, start_lat: number, metres: number, surface_code: number, avoid_unpaved: boolean, seed_bearing: number): Float64Array;

/**
 * junctionWaypoints(observations, query) → [-1] or [n, (x, y) × n]
 */
export function junction_waypoints(observations: Float64Array | number[], start_lon: number, start_lat: number, metres: number, surface_code: number, avoid_unpaved: boolean): Float64Array;

/**
 * networkWaypoints(tracks, query) → [k, (n, (x, y) × n) × k]
 */
export function network_waypoints(tracks: Float64Array | number[], start_lon: number, start_lat: number, metres: number, surface_code: number, avoid_unpaved: boolean): Float64Array;

/**
 * builtUpMetres for one line, and inUK of each of its points
 */
export function selftest_built_up(coords: Float64Array | number[]): Float64Array;

/**
 * the fdlibm port's sin and cos of each value: equal to Node's Math.sin and Math.cos (not workerd's)
 */
export function selftest_fdlibm(values: Float64Array | number[]): Float64Array;

export function selftest_hypot(pairs: Float64Array | number[]): Float64Array;

export function selftest_metres_between(quads: Float64Array | number[]): Float64Array;

export function selftest_min_max(pairs: Float64Array | number[]): Float64Array;

/**
 * `[...values].sort((a, b) => a - b)`
 */
export function selftest_sort(values: Float64Array | number[]): Float64Array;

export function selftest_to_fixed6(values: Float64Array | number[]): Float64Array;

/**
 * terrainWaypoints(route, roads, query) → [k, (n, (x, y) × n, anchor, via, priority) × k]
 */
export function terrain_waypoints(track: Float64Array | number[], start_lon: number, start_lat: number, metres: number, surface_code: number, avoid_unpaved: boolean): Float64Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly connector_waypoints: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number, number];
    readonly excursion_waypoints: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number, number];
    readonly indexed_waypoints: (a: any, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly junction_waypoints: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly network_waypoints: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly selftest_built_up: (a: number, b: number) => [number, number];
    readonly selftest_fdlibm: (a: number, b: number) => [number, number];
    readonly selftest_hypot: (a: number, b: number) => [number, number];
    readonly selftest_metres_between: (a: number, b: number) => [number, number];
    readonly selftest_min_max: (a: number, b: number) => [number, number];
    readonly selftest_sort: (a: number, b: number) => [number, number];
    readonly selftest_to_fixed6: (a: number, b: number) => [number, number];
    readonly terrain_waypoints: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
