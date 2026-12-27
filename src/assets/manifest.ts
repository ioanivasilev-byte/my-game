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
/** Fetched the first time a map that needs them is opened. */
const EXTRA_SETS = [
  'sandy_gravel_02',
  'dense_sand',
  'rough_plaster_broken',
  'clay_plaster',
  'sandstone_blocks_08',
  'terracotta_floor_tiles',
  'leafy_grass',
  'rocky_trail',
  'rock_face_03',
  'ganges_river_pebbles',
  'rustic_stone_wall',
  'forest_ground_04',
  'clay_roof_tiles_02',
  'bark_brown_02',
] as const;
export type TextureSetId = (typeof TEXTURE_SETS)[number] | (typeof EXTRA_SETS)[number];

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
const EXTRA_MODELS = [
  'rock_07',
  'rock_09',
  'namaqualand_boulder_02',
  'namaqualand_boulder_05',
  'ceramic_vase_01',
  'ceramic_vase_03',
  'antique_ceramic_vase_01',
  'brass_pot_01',
  'planter_pot_clay',
  'wicker_basket_01',
  'wooden_table_02',
  'wooden_stool_01',
  'fern_02',
  'tree_stump_01',
  'wooden_picnic_table',
  'wooden_bucket_01',
  'dead_tree_trunk_02',
] as const;
export type ModelId = (typeof MODELS)[number] | (typeof EXTRA_MODELS)[number];

/** What a landscape needs on top of the common assets, and its sky with the direction of the sun in it. */
export interface Theme {
  textures: TextureSetId[];
  models: ModelId[];
  hdri: string;
  sun: [number, number, number];
}
export type ThemeId = 'desert' | 'alpine';
export const THEMES: Record<ThemeId, Theme> = {
  desert: {
    textures: ['sandy_gravel_02', 'dense_sand', 'rough_plaster_broken', 'clay_plaster', 'sandstone_blocks_08', 'terracotta_floor_tiles', 'rock_face_03'],
    models: ['rock_07', 'rock_09', 'namaqualand_boulder_02', 'ceramic_vase_01', 'ceramic_vase_03', 'antique_ceramic_vase_01', 'brass_pot_01', 'planter_pot_clay', 'wicker_basket_01', 'wooden_table_02', 'wooden_stool_01'],
    hdri: 'qwantani_late_afternoon_puresky_1k.hdr',
    sun: [0.764, 0.328, 0.556],
  },
  alpine: {
    textures: ['leafy_grass', 'rocky_trail', 'rock_face_03', 'ganges_river_pebbles', 'rustic_stone_wall', 'forest_ground_04', 'clay_roof_tiles_02', 'bark_brown_02'],
    models: ['rock_07', 'rock_09', 'namaqualand_boulder_02', 'namaqualand_boulder_05', 'fern_02', 'tree_stump_01', 'wooden_picnic_table', 'wooden_bucket_01', 'dead_tree_trunk_02', 'wooden_table_02', 'wooden_stool_01'],
    hdri: 'kloofendal_48d_partly_cloudy_puresky_1k.hdr',
    sun: [0.553, 0.743, 0.377],
  },
};

export const HDRI = 'industrial_sunset_02_puresky_1k.hdr';
export const BASE = import.meta.env.BASE_URL + 'assets/';
