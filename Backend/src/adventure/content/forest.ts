import type { RegionContent, StoryVersion } from '../adventure.types';
import { FOREST_V1 } from './forest-v1.content';
import { FOREST_V2 } from './forest.content';

export const CURRENT_STORY: StoryVersion = 2;

const FOREST: Record<StoryVersion, RegionContent> = { 1: FOREST_V1, 2: FOREST_V2 };

export const forestOf = (version: StoryVersion): RegionContent => FOREST[version];
