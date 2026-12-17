/** All external assets are CC0 (Poly Haven, polyhaven.com). */
export const TEXTURE_SETS = [
  'concrete_wall_008',
  'concrete_panels',
  'brick_wall_02',
  'asphalt_02',
  'concrete_pavers_02',
  'concrete_floor_worn_001',
  'damaged_plaster',
  'corrugated_iron_02',
  'green_metal_rust',
  'old_wood_floor',
  'dirty_tiles',
  'painted_metal_shutter',
  'metal_plate',
  'gravel_floor',
  'concrete_floor_damaged_01',
  'snow_02',
] as const;
export type TextureSetId = (typeof TEXTURE_SETS)[number];

export const MODELS = [
  'Barrel_01',
  'covered_car',
  'concrete_road_barrier',
  'wooden_crate_01',
  'cardboard_box_01',
  'old_tyre',
  'trashbag',
  'street_lamp_01',
  'utility_box_01',
  'old_military_crate',
] as const;
export type ModelId = (typeof MODELS)[number];

export const HDRI = 'industrial_sunset_02_puresky_1k.hdr';
export const BASE = import.meta.env.BASE_URL + 'assets/';
