export interface VersionHighlight {
  title: string;
  description: string;
}

export const versionHighlights: Readonly<Partial<Record<string, readonly VersionHighlight[]>>> = {
  '4.1.0': [
    { title: '倉庫篩選', description: '倉庫可同時勾選多個類別來篩選物品。' },
    { title: '同調條件', description: '永久魔法物品可以填寫同調條件。' },
    { title: '頭像預覽', description: '點角色頭像就能放大預覽。' },
  ],
};
