import { ElementRef } from '@angular/core';
import { InventoryHistoryComponent } from '../inventory-history/inventory-history.component';
import { InventoryConsumeDialogComponent } from '../inventory-consume-dialog/inventory-consume-dialog.component';
import { InventoryFilterDialogComponent, InventoryFilters } from './inventory-filter-dialog.component';
import { CacheNoticeComponent } from '../../../shared/components/cache-notice/cache-notice.component';
import { LocalReadCache, watchReadPage } from '../../../core/services/local-read-cache.service';
import { LocalStore } from '../../../core/services/local-store.service';
import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReadErrorComponent, readErrorMessage } from '../../../shared/components/read-error/read-error.component';
import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { MatTabsModule } from '@angular/material/tabs';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { InventoryService } from '../../../core/services/inventory.service';
import {
  InventoryItem,
  ItemType,
  ItemRarity,
  ItemCategory,
  ITEM_RARITY_LABELS,
  ITEM_CATEGORY_LABELS,
  RARITY_COLORS,
} from '../../../core/models/inventory.model';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../../shared/components/confirm-dialog/confirm-dialog.component';

import {
  LucideSparkles,
  LucideFlaskConical,
  LucideClock,
  LucideArrowDown,
  LucideArrowUp,
  LucidePlus,
  LucideBookmark,
  LucidePencil,
  LucideTrash2,
  LucideSlidersHorizontal,
  LucideChevronDown,
  LucideSearch,
  LucideX,
  LucideInfinity,
} from '@lucide/angular';

export type InventorySortField = 'createdAt' | 'rarity';



const RARITY_WEIGHT: Record<string, number> = {
  COMMON: 1,
  UNCOMMON: 2,
  RARE: 3,
  VERY_RARE: 4,
  LEGENDARY: 5,
  ARTIFACT: 6,
};

@Component({
  selector: 'app-inventory-list',
  standalone: true,
  imports: [
    InventoryHistoryComponent,
    CacheNoticeComponent,
    ReadErrorComponent,
    RouterLink,
    CommonModule,
    MatTabsModule,
    MatCardModule,
    MatButtonModule,
    MatChipsModule,
    MatTooltipModule,
    LucideSparkles,
    LucideFlaskConical,
    LucideClock,
    LucideArrowDown,
    LucideArrowUp,
    LucidePlus,
    LucideBookmark,
    LucidePencil,
    LucideTrash2,
    LucideSlidersHorizontal,
    LucideChevronDown,
    LucideSearch,
    LucideX,
    LucideInfinity,
  ],
  templateUrl: './inventory-list.component.html',
  styleUrl: './inventory-list.component.scss',
})
export class InventoryListComponent implements OnInit {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly local = inject(LocalStore);
  private readonly reads = inject(LocalReadCache);
  private readonly destroy = inject(DestroyRef);
  protected readonly readSource = signal<'cloud' | 'copy' | null>(null);
  protected readonly fetchedAt = signal<number | null>(null);
  protected readonly readOnly = computed(() => this.readSource() !== 'cloud' || !this.local.freshCharacters().has(this.characterId));
  private readSubscription?: import('rxjs').Subscription;
  private readGeneration = -1;
  private readonly refreshWatcher = watchReadPage(reason => {
    if (reason === 'offline' || reason === 'invalidated' || navigator.onLine !== false) {
      this.loadItems(reason === 'online' && this.readSource() !== 'cloud');
    }
  }, {
    state: () => this.historyView() ? 'inactive' : this.isLoading() ? 'pending' :
      this.readSource() ?? 'failed',
    retry: () => this.loadItems(true),
  });

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly inventoryService = inject(InventoryService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);

  private readonly SORT_FIELD_KEY = 'inventory_sort_field';
  private readonly SORT_ORDER_KEY = 'inventory_sort_order';

  protected allItems = signal<InventoryItem[]>([]);
  protected isLoading = signal(true);
  protected isRefreshing = signal(false);
  protected loadError = signal<string | null>(null);
  protected hasLoaded = signal(false);
  protected activeTab = signal(0); // 0=PERMANENT, 1=CONSUMABLE
  protected historyView = signal(false);
  protected characterId!: string;
  private listScrollY = 0;
  private restoreListScroll = false;
  private loadGeneration = 0;

  // --- 搜尋 & 篩選狀態 ---
  protected readonly searchQuery = signal('');
  protected readonly selectedRarities = signal<Set<ItemRarity>>(new Set());
  protected readonly filterAttunementOnly = signal(false);
  protected readonly selectedCategories = signal<Set<ItemCategory>>(new Set());
  protected readonly showAttunementFilter = computed(() => this.activeTab() === 0 && this.filterAttunementOnly());
  protected readonly activeFilterCount = computed(() =>
    this.selectedCategories().size + this.selectedRarities().size + (this.showAttunementFilter() ? 1 : 0)
  );

  /** 所有可選稀有度選項（順序固定） */
  protected readonly RARITY_OPTIONS: ItemRarity[] = [
    'COMMON', 'UNCOMMON', 'RARE', 'VERY_RARE', 'LEGENDARY', 'ARTIFACT'
  ];
  protected readonly RARITY_SHORT_LABELS: Record<ItemRarity, string> = {
    COMMON: '普通',
    UNCOMMON: '非普通',
    RARE: '珍稀',
    VERY_RARE: '極珍稀',
    LEGENDARY: '傳說',
    ARTIFACT: '神器',
  };

  // 排序欄位與方向
  protected readonly sortField = signal<InventorySortField>(
    (localStorage.getItem(this.SORT_FIELD_KEY) as InventorySortField) === 'createdAt' ? 'createdAt' : 'rarity'
  );
  protected readonly sortOrder = signal<'desc' | 'asc'>(
    (localStorage.getItem(this.SORT_ORDER_KEY) as 'desc' | 'asc') || 'desc'
  );

  protected readonly sortFieldLabel = computed(() => {
    return this.sortField() === 'rarity' ? '稀有度' : '取得時間';
  });

  protected readonly directionLabel = computed(() => {
    const field = this.sortField();
    const order = this.sortOrder();
    if (field === 'rarity') {
      return order === 'desc' ? '由高至低' : '由低至高';
    }
    return order === 'desc' ? '由新至舊' : '由舊至新';
  });

  protected readonly directionTooltip = computed(() => {
    const field = this.sortField();
    const order = this.sortOrder();
    if (field === 'rarity') {
      return order === 'desc' ? '目前：由高至低（點擊切換為由低至高）' : '目前：由低至高（點擊切換為由高至低）';
    }
    return order === 'desc' ? '目前：由新至舊（點擊切換為由舊至新）' : '目前：由舊至新（點擊切換為由新至舊）';
  });

  /** 套用搜尋 + 篩選後的物品 */
  private filterItems(items: InventoryItem[]): InventoryItem[] {
    const q = this.searchQuery().trim().toLowerCase();
    const rarities = this.selectedRarities();
    const categories = this.selectedCategories();
    const attuneOnly = this.filterAttunementOnly();
    return items.filter(item => {
      const categoryLabel = item.itemCategory ? this.categoryLabels[item.itemCategory] : undefined;
      if (q && !(item.itemName.toLowerCase().includes(q) ||
        item.source?.toLowerCase().includes(q) || categoryLabel?.includes(q))) return false;
      if (categories.size && (!item.itemCategory || !categories.has(item.itemCategory))) return false;
      if (rarities.size > 0 && item.rarity && !rarities.has(item.rarity)) return false;
      if (attuneOnly && item.itemType === 'PERMANENT' && !item.requiresAttunement) return false;
      return true;
    });
  }

  protected permanentItems = computed(() => {
    const list = this.allItems().filter((i) => i.itemType === 'PERMANENT' && i.quantity > 0);
    return this.sortItems(this.filterItems(list), this.sortField(), this.sortOrder());
  });

  protected consumableItems = computed(() => {
    const list = this.allItems().filter((i) => i.itemType === 'CONSUMABLE' && i.quantity > 0);
    return this.sortItems(this.filterItems(list), this.sortField(), this.sortOrder());
  });

  /** 原始（未篩選）數量，用於顯示 total count */
  protected readonly rawPermanentCount = computed(() => this.allItems().filter(i => i.itemType === 'PERMANENT' && i.quantity > 0).length);
  protected readonly rawConsumableCount = computed(() => this.allItems().filter(i => i.itemType === 'CONSUMABLE' && i.quantity > 0).length);


  readonly rarityLabels = ITEM_RARITY_LABELS;
  readonly categoryLabels = ITEM_CATEGORY_LABELS;
  readonly rarityColors = RARITY_COLORS;

  protected openFilters(): void {
    const characterId = this.characterId;
    this.dialog.open<InventoryFilterDialogComponent, unknown, InventoryFilters>(InventoryFilterDialogComponent, {
      width: '480px',
      maxWidth: 'calc(100vw - 24px)',
      autoFocus: 'dialog',
      data: {
        filters: {
          categories: this.selectedCategories(),
          rarities: this.selectedRarities(),
          attunement: this.filterAttunementOnly(),
        },
        showAttunement: this.activeTab() === 0,
        rarityOptions: this.RARITY_OPTIONS,
        rarityLabels: this.RARITY_SHORT_LABELS,
      },
    }).afterClosed().pipe(takeUntilDestroyed(this.destroy)).subscribe(filters => {
      if (!filters || this.characterId !== characterId || this.historyView()) return;
      this.selectedCategories.set(filters.categories);
      this.selectedRarities.set(filters.rarities);
      this.filterAttunementOnly.set(filters.attunement);
    });
  }

  protected removeCategory(category: ItemCategory): void {
    this.selectedCategories.update(categories => new Set([...categories].filter(value => value !== category)));
  }

  protected toggleRarityFilter(rarity: ItemRarity): void {
    this.selectedRarities.update(set => {
      const next = new Set(set);
      next.has(rarity) ? next.delete(rarity) : next.add(rarity);
      return next;
    });
  }

  protected toggleAttunementFilter(): void {
    this.filterAttunementOnly.update(v => !v);
  }

  protected clearAllFilters(): void {
    this.searchQuery.set('');
    this.selectedCategories.set(new Set());
    this.selectedRarities.set(new Set());
    this.filterAttunementOnly.set(false);
  }

  ngOnInit(): void {
    this.characterId =
      this.route.parent?.snapshot.paramMap.get('id') ??
      this.route.snapshot.paramMap.get('id') ?? '';
    this.local.sessionChanged.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => {
      this.resetContext(this.characterId);
    });
    this.route.queryParamMap?.pipe(takeUntilDestroyed(this.destroy)).subscribe(params => {
      const wasHistory = this.historyView();
      const history = params.get('view') === 'history';
      if (history === wasHistory) return;
      if (history) this.listScrollY = window.scrollY;
      this.historyView.set(history);
      if (history) this.readSubscription?.unsubscribe();
      else {
        this.restoreListScroll = true;
        this.loadItems();
      }
      const characterId = this.characterId;
      setTimeout(() => {
        const host = this.element.nativeElement;
        if (!host.isConnected || this.historyView() !== history || this.characterId !== characterId) return;
        if (history) host.querySelector<HTMLElement>('app-inventory-history section')?.focus();
        else {
          const destinations = host.closest('app-root')?.querySelectorAll<HTMLElement>(
            ':is(.character-bottom-nav, .character-top-nav) [aria-current="page"]');
          const current = Array.from(destinations ?? []).find(link => link.getClientRects().length)
            ?? host.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
          current?.focus({ preventScroll: true });
          this.restoreScrollWhenLoaded();
        }
      });
    });

    this.loadItems();
    (this.route.parent?.paramMap ?? this.route.paramMap ?? of(
      this.route.parent?.snapshot.paramMap ?? this.route.snapshot.paramMap,
    )).pipe(takeUntilDestroyed(this.destroy)).subscribe(params => {
      const characterId = params.get('id') ?? '';
      if (characterId !== this.characterId) this.resetContext(characterId);
    });
  }

  private resetContext(characterId: string): void {
    this.characterId = characterId;
    this.activeTab.set(0);
    this.searchQuery.set('');
    this.selectedRarities.set(new Set());
    this.filterAttunementOnly.set(false);
    this.selectedCategories.set(new Set());
    this.listScrollY = 0;
    this.restoreListScroll = false;
    this.allItems.set([]);
    this.hasLoaded.set(false);
    this.readSource.set(null);
    this.loadItems();
  }

  private restoreScrollWhenLoaded(): void {
    if (!this.restoreListScroll || this.historyView() || !this.hasLoaded() || this.isLoading()) return;
    this.restoreListScroll = false;
    const id = this.characterId;
    requestAnimationFrame(() => {
      if (!this.destroy.destroyed && id === this.characterId && !this.historyView()) {
        window.scrollTo({ top: this.listScrollY, behavior: 'instant' });
      }
    });
  }

  protected onSortFieldChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    const field = target.value as InventorySortField;
    this.sortField.set(field);
    this.sortOrder.set('desc');
    localStorage.setItem(this.SORT_ORDER_KEY, 'desc');
    localStorage.setItem(this.SORT_FIELD_KEY, field);
  }

  protected toggleSortOrder(): void {
    const next = this.sortOrder() === 'desc' ? 'asc' : 'desc';
    this.sortOrder.set(next);
    localStorage.setItem(this.SORT_ORDER_KEY, next);
  }

  /**
   * 排序邏輯：
   *
   *   「稀有度」模式：
   *     主排序 — 稀有度（方向由 order 控制）
   *     次排序 — 取得時間（固定由新至舊）
   *
   *   「取得時間」模式：
   *     主排序 — 取得時間（方向由 order 控制）
   *     次排序 — 稀有度（固定由高至低）
   *
   *   末排序 — 物品名稱 → ID（穩定排序）
   */
  private getRarityWeight(item: InventoryItem): number {
    return item.rarity ? (RARITY_WEIGHT[item.rarity] ?? 0) : 0;
  }

  private getValidTime(item: InventoryItem): number {
    if (!item.createdAt) return 0;
    const time = new Date(item.createdAt).getTime();
    return isNaN(time) ? 0 : time;
  }

  /**
   * 排序邏輯：
   *
   *   「稀有度」模式：
   *     主排序 — 稀有度（方向由 order 控制）
   *     次排序 — 取得時間（固定由新至舊）
   *
   *   「取得時間」模式：
   *     主排序 — 取得時間（方向由 order 控制）
   *     次排序 — 稀有度（固定由高至低）
   *
   *   末排序 — 物品名稱 → ID（穩定排序）
   */
  private sortItems(
    items: InventoryItem[],
    field: InventorySortField,
    order: 'desc' | 'asc'
  ): InventoryItem[] {
    const isAsc = order === 'asc';

    return [...items].sort((a, b) => {
      const rarityDesc = this.getRarityWeight(b) - this.getRarityWeight(a);
      const timeDesc = this.getValidTime(b) - this.getValidTime(a);

      if (field === 'createdAt') {
        if (timeDesc !== 0) return isAsc ? -timeDesc : timeDesc;
        if (rarityDesc !== 0) return rarityDesc;
      } else {
        if (rarityDesc !== 0) return isAsc ? -rarityDesc : rarityDesc;
        if (timeDesc !== 0) return timeDesc;
      }

      const nameDiff = (a.itemName || '').localeCompare(b.itemName || '', 'zh-Hant');
      if (nameDiff !== 0) return nameDiff;

      return (a.id || '').localeCompare(b.id || '');
    });
  }

  protected loadItems(refresh = false): void {
    this.readSubscription?.unsubscribe();
    if (this.historyView()) return;
    if (navigator.onLine === false && this.local.owner() &&
        this.readGeneration === this.local.currentGeneration() && this.hasLoaded()) {
      this.readSource.set('copy');
      this.isRefreshing.set(false);
      this.isLoading.set(false);
      this.loadError.set(null);
      this.restoreScrollWhenLoaded();
      return;
    }
    const generation = ++this.loadGeneration;
    const characterId = this.characterId;
    this.readSource.set(null);
    this.loadError.set(null);
    this.isRefreshing.set(true);
    this.isLoading.set(true);
    this.readSubscription = this.reads.read(characterId, 'inventory', () => this.inventoryService.getAllByCharacter(characterId, refresh), refresh).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: (result) => {
        if (generation !== this.loadGeneration || characterId !== this.characterId) return;
        const items = result.data;
        this.readSource.set(result.source);
        this.readGeneration = this.local.currentGeneration();
        this.fetchedAt.set(result.fetchedAt);
        this.allItems.set(items);
        this.hasLoaded.set(true);
        this.isLoading.set(false);
        this.restoreScrollWhenLoaded();
      },
      error: (error) => {
        if (generation !== this.loadGeneration || characterId !== this.characterId) return;
        this.readSource.set(null);
        this.allItems.set([]); this.hasLoaded.set(false);
        this.loadError.set(readErrorMessage(error, '倉庫'));
        this.isRefreshing.set(false);
        this.isLoading.set(false);
      },
      complete: () => {
        if (generation === this.loadGeneration) this.isRefreshing.set(false);
      },
    });
  }

  protected onAddItem(): void {
    if (this.readOnly()) return;
    const type: ItemType = this.activeTab() === 0 ? 'PERMANENT' : 'CONSUMABLE';
    this.router.navigate(['/characters', this.characterId, 'inventory', 'new'], {
      queryParams: { type },
    });
  }

  protected onConsume(event: Event, item: InventoryItem): void {
    event.stopPropagation();
    if (this.readOnly() || item.itemType !== 'CONSUMABLE' || item.quantity <= 0) return;
    this.dialog.open(InventoryConsumeDialogComponent, { width: '480px', maxWidth: '95vw', restoreFocus: false,
      data: { characterId: this.characterId, item, canWrite: () => !this.readOnly() } })
      .afterClosed().pipe(takeUntilDestroyed(this.destroy)).subscribe(saved => {
        if (saved) this.snackBar.open('已記錄消耗。', '關閉', { duration: 2500 });
        this.element.nativeElement.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
      });
  }

  protected onEditItem(event: Event, itemId: string): void {
    if (this.readOnly()) return;
    event.stopPropagation();
    this.router.navigate(['/characters', this.characterId, 'inventory', itemId, 'edit']);
  }

  protected onDeleteItem(event: Event, item: InventoryItem): void {
    if (this.readOnly()) return;
    event.stopPropagation();
    const data: ConfirmDialogData = {
      title: '刪除物品',
      intent: 'destructive',
      message: `確定要刪除「${item.itemName}」嗎？此操作無法復原。`,
    };
    this.dialog.open(ConfirmDialogComponent, { data, width: '360px' })
      .afterClosed()
      .subscribe((confirmed) => {
        if (!confirmed || this.readOnly()) return;
        // 樂觀更新：立即從本地移除
        this.allItems.update((items) => items.filter((i) => i.id !== item.id));
        this.inventoryService.delete(this.characterId, item.id, item.updatedAt).subscribe({
          next: () => {
            this.snackBar.open(`已刪除「${item.itemName}」`, '關閉', { duration: 2500 });
          },
          error: error => {
            this.allItems.update(items => items.some(existing => existing.id === item.id)
              ? items : [...items, item]);
            this.snackBar.open(error.error?.message || '刪除失敗', '關閉', { duration: 6000 });
            this.loadItems(true);
          },
        });
      });
  }



  protected getRarityColor(item: InventoryItem): string {
    return item.rarity ? this.rarityColors[item.rarity] : 'var(--rarity-common)';
  }

  protected getRarityLabel(item: InventoryItem): string {
    return item.rarity ? this.rarityLabels[item.rarity] : '—';
  }
}
