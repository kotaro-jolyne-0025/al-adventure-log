import { WritePrecondition } from '../services/write-precondition';
export type ItemType = 'PERMANENT' | 'CONSUMABLE';
export type ItemRarity = 'COMMON' | 'UNCOMMON' | 'RARE' | 'VERY_RARE' | 'LEGENDARY' | 'ARTIFACT';
export type ItemCategory = 'ARMOR' | 'POTION' | 'RING' | 'ROD' | 'SCROLL' | 'STAFF' | 'WAND' | 'WEAPON' | 'WONDROUS_ITEM';
export type AcquisitionSource = 'ADVENTURE' | 'DOWNTIME';

export const ITEM_CATEGORIES: ItemCategory[] = ['ARMOR', 'POTION', 'RING', 'ROD', 'SCROLL', 'STAFF', 'WAND', 'WEAPON', 'WONDROUS_ITEM'];
export const PERMANENT_ITEM_CATEGORIES = ITEM_CATEGORIES;
export const ITEM_CATEGORY_LABELS: Record<ItemCategory, string> = {
  ARMOR: '護甲', POTION: '藥水', RING: '戒指', ROD: '權杖', SCROLL: '卷軸', STAFF: '法杖', WAND: '魔杖', WEAPON: '武器', WONDROUS_ITEM: '奇物',
};
export const ITEM_CATEGORY_OPTION_LABELS: Record<ItemCategory, string> = {
  ARMOR: '護甲 (Armor)', POTION: '藥水 (Potion)', RING: '戒指 (Ring)', ROD: '權杖 (Rod)',
  SCROLL: '卷軸 (Scroll)', STAFF: '法杖 (Staff)', WAND: '魔杖 (Wand)',
  WEAPON: '武器 (Weapon)', WONDROUS_ITEM: '奇物 (Wondrous Item)',
};

export const ITEM_TYPE_LABELS: Record<ItemType, string> = {
  PERMANENT: '永久性魔法物品',
  CONSUMABLE: '消耗品',
};

export const ITEM_RARITY_LABELS: Record<ItemRarity, string> = {
  COMMON: '普通 (Common)',
  UNCOMMON: '非普通 (Uncommon)',
  RARE: '珍稀 (Rare)',
  VERY_RARE: '極珍稀 (Very Rare)',
  LEGENDARY: '傳說 (Legendary)',
  ARTIFACT: '神器 (Artifact)',
};

export const RARITY_COLORS: Record<ItemRarity, string> = {
  COMMON: 'var(--rarity-common)',
  UNCOMMON: 'var(--rarity-uncommon)',
  RARE: 'var(--rarity-rare)',
  VERY_RARE: 'var(--rarity-very-rare)',
  LEGENDARY: 'var(--rarity-legendary)',
  ARTIFACT: 'var(--rarity-artifact)',
};

export interface InventoryItem {
  id: string;           // UUID
  characterId: string;  // UUID
  adventureEntryId?: string | null;
  adventureGainedItemId?: string | null;
  itemName: string;
  itemType: ItemType;
  rarity?: ItemRarity;
  itemCategory?: ItemCategory | null;
  requiresAttunement?: boolean;
  attunementClass?: string | null;
  isSoulCoin?: boolean;
  quantity: number;
  acquisitionSource?: AcquisitionSource | null;
  needsDetails?: boolean;
  source?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface InventoryItemRequest extends WritePrecondition {
  adventureEntryId?: string | null;
  adventureGainedItemId?: string | null;
  itemName: string;
  itemType: ItemType;
  rarity?: ItemRarity | null;
  itemCategory?: ItemCategory | null;
  requiresAttunement?: boolean;
  attunementClass?: string | null;
  isSoulCoin?: boolean;
  quantity?: number;
  source?: string | null;
  notes?: string | null;
}

export interface InventoryMovement {
  id: string;
  characterId: string;
  itemId: string;
  itemName: string;
  itemType: ItemType;
  previousItemType?: ItemType | null;
  operation: 'BASELINE' | 'ACQUIRE' | 'ADJUST' | 'CONSUME' | 'REMOVE' | 'REVERSE';
  reason: string;
  quantityBefore: number;
  quantityDelta: number;
  quantityAfter: number;
  sourceEntryId?: string | null;
  sourceName?: string | null;
  sourceCode?: string | null;
  usageEntryId?: string | null;
  usageOriginalEntryId?: string | null;
  usageName?: string | null;
  usageCode?: string | null;
  notes?: string | null;
  reversalOf?: string | null;
  reversed: boolean;
  reversible: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryMovementPage {
  items: InventoryMovement[];
  nextCursor: string | null;
}

export function soulCoinQuantity(items: readonly { itemType: ItemType; isSoulCoin?: boolean; itemCategory?: ItemCategory | null; itemName?: string; quantity?: number }[]): number {
  return items.filter(item => item.itemType === 'CONSUMABLE' && item.isSoulCoin === true).reduce((total, item) => total + (item.quantity ?? 1), 0);
}
