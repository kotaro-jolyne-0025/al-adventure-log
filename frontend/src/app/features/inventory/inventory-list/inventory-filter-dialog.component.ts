import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { ITEM_CATEGORIES, ITEM_CATEGORY_OPTION_LABELS, ITEM_RARITY_LABELS, ItemCategory, ItemRarity } from '../../../core/models/inventory.model';

export interface InventoryFilters {
  categories: Set<ItemCategory>;
  rarities: Set<ItemRarity>;
  attunement: boolean;
}

@Component({
  selector: 'app-inventory-filter-dialog',
  imports: [MatButtonModule, MatCheckboxModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title>篩選倉庫</h2>
    <mat-dialog-content>
      <fieldset>
        <legend>物品類別</legend>
        <div class="options">
          @for (category of categories; track category) {
            <mat-checkbox [checked]="draft.categories.has(category)"
              (change)="toggle(draft.categories, category, $event.checked)">{{ categoryLabels[category] }}</mat-checkbox>
          }
        </div>
      </fieldset>
      <fieldset>
        <legend>稀有度</legend>
        <div class="options">
          @for (rarity of data.rarityOptions; track rarity) {
            <mat-checkbox [checked]="draft.rarities.has(rarity)"
              (change)="toggle(draft.rarities, rarity, $event.checked)">{{ rarityLabels[rarity] }}</mat-checkbox>
          }
        </div>
      </fieldset>
      @if (data.showAttunement) {
        <fieldset>
          <legend>同調</legend>
          <mat-checkbox [checked]="draft.attunement" (change)="draft.attunement = $event.checked">需同調</mat-checkbox>
        </fieldset>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" (click)="reset()">清除勾選</button>
      <button mat-button type="button" mat-dialog-close>取消</button>
      <button mat-flat-button type="button" [mat-dialog-close]="draft">套用</button>
    </mat-dialog-actions>
  `,
  styles: `
    fieldset { border: 0; padding: 0; margin: 0 0 12px; min-inline-size: 0; }
    legend { font-weight: 600; }
    .options { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr)); }
    mat-checkbox { min-height: 44px; overflow-wrap: anywhere; }
    mat-dialog-actions { gap: 4px; flex-wrap: wrap; }
  `,
})
export class InventoryFilterDialogComponent {
  readonly data = inject<{
    filters: InventoryFilters;
    showAttunement: boolean;
    rarityOptions: ItemRarity[];
  }>(MAT_DIALOG_DATA);
  readonly categories = ITEM_CATEGORIES;
  readonly categoryLabels = ITEM_CATEGORY_OPTION_LABELS;
  readonly rarityLabels = ITEM_RARITY_LABELS;
  draft: InventoryFilters = {
    categories: new Set(this.data.filters.categories),
    rarities: new Set(this.data.filters.rarities),
    attunement: this.data.filters.attunement,
  };

  toggle<T>(options: Set<T>, value: T, checked: boolean): void {
    if (checked) options.add(value);
    else options.delete(value);
  }

  reset(): void {
    this.draft = { categories: new Set(), rarities: new Set(), attunement: !this.data.showAttunement && this.draft.attunement };
  }
}
