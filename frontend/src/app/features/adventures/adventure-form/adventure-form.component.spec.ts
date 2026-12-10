import { TestBed } from '@angular/core/testing';
import { ElementRef } from '@angular/core';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { forkJoin, map, of, Subject, switchMap, throwError } from 'rxjs';
import { AdventureFormComponent } from './adventure-form.component';
import { AdventureDraftSession } from '../../../core/services/adventure-draft-session';
import { AdventureService } from '../../../core/services/adventure.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { AdventureEntry, AdventureGainedItem } from '../../../core/models/adventure.model';
import { InventoryItem } from '../../../core/models/inventory.model';
import { AdventureDraftInput } from '../../../core/models/adventure-draft';

describe('Adventure form complete loading', () => {
  let component: AdventureFormComponent;
  let entry: Subject<AdventureEntry>;
  let items: Subject<AdventureGainedItem[]>;
  let warehouse: Subject<InventoryItem[]>;
  let api: { detailsCaches: Map<string, unknown>; getById: ReturnType<typeof vi.fn>; getGainedItems: ReturnType<typeof vi.fn>;
    getDetails: AdventureService['getDetails']; updateWithDetails: ReturnType<typeof vi.fn> };
  const data: AdventureEntry = { id: 'e', characterId: 'c', playDate: '2026-09-17',
    adventureName: 'A', startingLevel: 1, endingLevel: 1, magicItemsLost: 0, magicItemsDowntimeLost: 0, downtimeActivities: [], storyAwards: [], gainedItems: [], legacyItems: [], updatedAt: '2026-10-14T00:00:00.123456' };

  beforeEach(() => {
    entry = new Subject(); items = new Subject(); warehouse = new Subject();
    api = { detailsCaches: new Map(), getById: vi.fn(() => forkJoin({ value: entry, gainedItems: items }).pipe(
      switchMap(({ value, gainedItems }) => gainedItems.length
        ? of({ ...value, gainedItems, legacyItems: [] } as AdventureEntry)
        : warehouse.pipe(map(legacyItems => ({ ...value, gainedItems, legacyItems } as AdventureEntry)))))), getGainedItems: vi.fn(() => items),
      getDetails: AdventureService.prototype.getDetails, updateWithDetails: vi.fn(() => of(data)) };
    TestBed.configureTestingModule({ providers: [
      AdventureDraftSession,
      { provide: ElementRef, useValue: { nativeElement: document.createElement('div') } },
      { provide: ActivatedRoute, useValue: { parent: { snapshot: { paramMap: convertToParamMap({ id: 'c' }) } },
        snapshot: { paramMap: convertToParamMap({ entryId: 'e' }) } } },
      { provide: Router, useValue: { navigate: vi.fn() } },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: AdventureService, useValue: api },
      { provide: InventoryService, useValue: { getAllByCharacter: () => warehouse } },
    ] });
    component = TestBed.runInInjectionContext(() => new AdventureFormComponent());
    component.ngOnInit();
  });

  function submit(): void { component['onSubmit'](); }
  function emitEntry(): void { entry.next(data); entry.complete(); }

  it('reopens an edited catchup cost and sends the complete activity total', () => {
    entry.next({ ...data, startingClassesString: 'Fighter1', endingClassesString: 'Fighter2',
      endingLevel: 2, linkedCatchupCount: 1, startingDowntime: 25, downtimeDowntimeChange: -18,
      downtimeActivities: [
        { id: 'catchup', description: '迎頭趕上（升等） (休整期 -15天)' },
        { id: 'other', description: '訓練 (休整期 -3天)' },
      ] });
    entry.complete();
    items.next([]); items.complete(); warehouse.next([]); warehouse.complete();

    expect(component['levelUp']()).toBe(false);
    expect(component['linkedCatchupCount']()).toBe(1);
    expect(component['downtimeNetChange']()).toBe(-18);
    expect(component['DOWNTIME_PRESETS'].some(preset => preset.name === '迎頭趕上')).toBe(false);
    expect(component['downtimeActivities']()[0]).toMatchObject({ description: '迎頭趕上（升等）', downtime: -15 });
    component['updateActivityDowntime'](1, -5);
    expect(component['form'].getRawValue().downtimeDowntimeChange).toBe(-20);
    submit();
    expect(api.updateWithDetails).toHaveBeenCalledWith('c', 'e', expect.objectContaining({
      entry: expect.objectContaining({ levelChange: 1, linkedCatchupCount: 1, downtimeDowntimeChange: -20 }),
    }));
  });

  function changeCatchup(levels: number): void {
    const input = document.createElement('input');
    input.type = 'number';
    input.valueAsNumber = levels;
    input.addEventListener('input', event => component['onCatchupCountChange'](event));
    input.dispatchEvent(new Event('input'));
  }

  it('prefills and updates one activity, preserving an override and manual removal', () => {
    entry.next({ ...data, startingClassesString: 'Fighter1', endingClassesString: 'Fighter1', startingDowntime: 25 });
    entry.complete(); items.next([]); items.complete(); warehouse.next([]); warehouse.complete();
    component['onLevelUpToggle'](true);
    changeCatchup(2);
    expect(component['endingLevel']()).toBe(4);
    expect(component['downtimeActivities']()).toMatchObject([{ description: '迎頭趕上', downtime: -20 }]);
    changeCatchup(1);
    expect(component['downtimeActivities']()).toMatchObject([{ downtime: -10 }]);
    changeCatchup(0);
    expect(component['downtimeActivities']()).toEqual([]);
    changeCatchup(2);
    component['updateActivityDowntime'](0, -15);
    changeCatchup(1);
    expect(component['downtimeActivities']()).toMatchObject([{ downtime: -15 }]);
    const draft = component['captureInput']();
    expect(draft.catchupPrefillEdited).toBe(true);
    component['removeDowntimeActivity'](0);
    vi.spyOn(component['draft'], 'accept').mockReturnValue(draft);
    component['restoreDraft']();
    expect(component['downtimeActivities']()).toMatchObject([{ downtime: -15 }]);
    submit();
    expect(api.updateWithDetails).toHaveBeenCalledWith('c', 'e', expect.objectContaining({
      entry: expect.objectContaining({ levelChange: 2, downtimeDowntimeChange: -15 }),
    }));
    component['removeDowntimeActivity'](0);
    changeCatchup(2);
    expect(component['downtimeActivities']()).toEqual([]);
  });

  it.each([
    { level: 3, days: null, activities: [] },
    { level: 1, days: -10, activities: [{ id: 'old', description: '迎頭趕上 (休整期 -10 天)' }] },
  ])('preserves unconverted level $level and activity total $days when editing notes', ({ level, days, activities }) => {
    entry.next({ ...data, startingClassesString: 'Fighter1', endingClassesString: `Fighter${level}`,
      endingLevel: level, startingDowntime: 25, downtimeDowntimeChange: days ?? undefined, downtimeActivities: activities });
    entry.complete(); items.next([]); items.complete(); warehouse.next([]); warehouse.complete();
    component['form'].patchValue({ adventureNotes: '補記' });
    submit();
    expect(api.updateWithDetails).toHaveBeenCalledWith('c', 'e', expect.objectContaining({
      entry: expect.objectContaining({ levelChange: level - 1, linkedCatchupCount: null, downtimeDowntimeChange: days }),
      downtimeActivities: expect.any(Array),
    }));
    expect(api.updateWithDetails.mock.calls[0][2].downtimeActivities).toHaveLength(activities.length);
  });

  it('blocks submit while item loading is pending and allows it after successful completion', () => {
    emitEntry(); submit();
    expect(api.updateWithDetails).not.toHaveBeenCalled();
    items.next([{ id: 'snapshot', adventureEntryId: 'e', itemType: 'PERMANENT', itemName: 'Sword' }]);
    items.complete(); component['form'].patchValue({ magicItemsChange: 1 }); submit();
    expect(api.updateWithDetails).toHaveBeenCalledWith('c', 'e', expect.objectContaining({
      gainedItems: [expect.objectContaining({ id: 'snapshot' })],
    }));
    const payload = api.updateWithDetails.mock.calls[0][2];
    expect(payload.entry).toMatchObject({ levelChange: 0, classChanges: [] });
    expect(payload.entry).not.toHaveProperty('startingLevel');
    expect(payload.entry).not.toHaveProperty('endingLevel');
    expect(payload.entry).not.toHaveProperty('startingGold');
    expect(payload.entry).not.toHaveProperty('startingDowntime');
    expect(payload.entry).not.toHaveProperty('startingMagicItems');
    expect(payload.entry).not.toHaveProperty('endingClassesString');
    submit();
    expect(api.updateWithDetails).toHaveBeenCalledTimes(1);
  });

  it('keeps saving blocked on read error and can recover through retry', () => {
    emitEntry(); items.error(new Error('offline')); submit();
    expect(component['loadFailed']()).toBe(true);
    expect(api.updateWithDetails).not.toHaveBeenCalled();
    api.getById.mockReturnValue(of(data));
    api.getGainedItems.mockReturnValue(of([]));
    component['retryLoad']();
    warehouse.next([]); warehouse.complete(); submit();
    expect(api.updateWithDetails).toHaveBeenCalledTimes(1);
  });

  it('blocks an update reload and retains the current form values when draft persistence fails', async () => {
    const draft = component['draft'];
    vi.spyOn(draft, 'isReady').mockReturnValue(true);
    vi.spyOn(draft, 'isCurrentOwner').mockReturnValue(true);
    vi.spyOn(draft, 'hasChanges').mockReturnValue(true);
    vi.spyOn(draft, 'capture');
    vi.spyOn(draft, 'flush').mockResolvedValue();
    vi.spyOn(draft, 'isSaved').mockReturnValue(false);
    draft.error.set('裝置空間不足，草稿未能暫存。');
    component['form'].patchValue({ adventureNotes: '更新時仍需保留的冒險內容' });

    expect(await component['prepareUpdateReload']()).toBe(false);
    expect(draft.capture).toHaveBeenCalledOnce();
    expect(draft.capture).toHaveBeenCalledWith(expect.objectContaining({
      form: expect.objectContaining({ adventureNotes: '更新時仍需保留的冒險內容' }),
    }));
    expect(draft.flush).toHaveBeenCalledOnce();
    expect(component['leaveFailed']()).toBe(true);
    expect(component['recoveredText']()).toBe('');
  });

  it('restores the saved snapshot over stale form values and keeps only the current baseline fields', () => {
    const baseline: AdventureDraftInput = {
      form: { ...component['form'].getRawValue(), adventureName: '', dmName: '', adventureNotes: '', goldChange: null },
      levelUp: false, catchup: false, catchupCount: 1,
      classes: [{ className: 'Fighter', level: 1 }], magicItems: [], consumables: [], awards: [], activities: [],
    };
    const saved: AdventureDraftInput = {
      ...baseline,
      form: { adventureName: '原草稿冒險', playDate: '2026-10-01' },
      levelUp: true,
      classes: [{ className: 'Wizard', level: 3 }],
      magicItems: [{ itemName: '原草稿法杖', rarity: 'RARE', itemCategory: 'WAND', notes: '', requiresAttunement: true,
        attunementClass: ' 能施法 ' }],
      consumables: [], awards: [{ awardName: '原草稿獎勵', description: '保存在草稿中的獎勵' }],
      activities: [],
    };
    component['initialInput'] = baseline;
    component['form'].patchValue({ adventureName: '不應殘留', dmName: '不應殘留', goldChange: 999 });
    vi.spyOn(component['draft'], 'accept').mockReturnValue(saved);

    vi.spyOn(component['draft'], 'canRestore').mockReturnValue(true);

    component['recoverDraftText']();

    expect(api.updateWithDetails).not.toHaveBeenCalled();

    expect(component['form'].getRawValue()).toMatchObject({
      adventureName: '原草稿冒險', dmName: '', goldChange: null,
    });
    expect(component['levelUp']()).toBe(true);
    expect(component['classEntries']()).toEqual([{ className: 'Wizard', level: 3 }]);
    expect(component['gainedMagicItems']()).toEqual(saved.magicItems);
    expect(component['storyAwards']()).toEqual(saved.awards);

    const legacyItem = { id: 'reward', itemName: 'Spellbook', rarity: 'RARE', itemCategory: 'WONDROUS_ITEM',
      notes: '', requiresAttunement: true };
    component['initialInput'] = { ...baseline, magicItems: [{ ...legacyItem, attunementClass: '能施法' }] };
    vi.mocked(component['draft'].accept).mockReturnValue({ ...saved, magicItems: [legacyItem] });
    component['restoreDraft']();
    expect(component['gainedMagicItems']()).toEqual([{ ...legacyItem, attunementClass: '能施法' }]);
    expect(api.updateWithDetails).not.toHaveBeenCalled();
  });

  it('ignores manual count and saves consumables without increasing permanent totals', () => {
    emitEntry();
    items.next([{ id: 'potion', adventureEntryId: 'e', itemType: 'CONSUMABLE',
      itemName: 'Potion', quantity: 2, itemCategory: 'POTION' }]);
    items.complete();
    expect(component['isSectionExpanded']('magic-items', 0)).toBe(false);
    expect(component['isSectionExpanded']('consumables', 1)).toBe(true);
    component['form'].patchValue({ magicItemsChange: 3 });
    submit();
    expect(component['magicItemsNetChange']()).toBe(0);
    expect(api.updateWithDetails).toHaveBeenCalledWith('c', 'e', expect.objectContaining({
      gainedItems: [expect.objectContaining({ quantity: 2, itemCategory: 'POTION' })],
    }));
  });

  it('waits for legacy warehouse fallback and preserves its ID on save', () => {
    emitEntry(); items.next([]); items.complete(); submit();
    expect(api.updateWithDetails).not.toHaveBeenCalled();
    warehouse.next([{ id: 'legacy', characterId: 'c', adventureEntryId: 'e', itemName: 'Sword',
      itemType: 'PERMANENT', quantity: 1 }]);
    warehouse.complete(); component['form'].patchValue({ magicItemsChange: 1 }); submit();
    expect(api.updateWithDetails).toHaveBeenCalledWith('c', 'e', expect.objectContaining({
      gainedItems: [expect.objectContaining({ id: 'legacy' })],
    }));
  });

  it('reopens a collapsed item section when adding and when a hidden name fails validation', () => {
    emitEntry();
    items.next([{ id: 'snapshot', adventureEntryId: 'e', itemType: 'PERMANENT', itemName: 'Sword' }]);
    items.complete();
    component['form'].patchValue({ magicItemsChange: 1 });
    component['toggleSection']('magic-items');
    expect(component['isSectionExpanded']('magic-items', 1)).toBe(false);
    component['addGainedItem']();
    expect(component['isSectionExpanded']('magic-items', 2)).toBe(true);
    expect(component['gainedMagicItems']()[0].id).toBe('snapshot');
    component['toggleSection']('magic-items');
    submit();
    expect(api.updateWithDetails).not.toHaveBeenCalled();
    expect(component['isSectionExpanded']('magic-items', 2)).toBe(true);
  });

  it('does not permit save when the legacy fallback fails', () => {
    emitEntry(); items.next([]); items.complete();
    warehouse.error(new Error('offline')); submit();
    expect(component['loadFailed']()).toBe(true);
    expect(api.updateWithDetails).not.toHaveBeenCalled();
  });

  it('loads and saves the soul coin flag without filling or clearing other loot fields', () => {
    emitEntry();
    items.next([{ id: 'coin', adventureEntryId: 'e', itemType: 'CONSUMABLE',
      itemName: 'Custom', quantity: 2, rarity: null, itemCategory: null, isSoulCoin: true, notes: 'Player notes' }]);
    items.complete();
    const original = component['gainedConsumableItems']()[0];
    expect(original.isSoulCoin).toBe(true);
    component['updateGainedConsumableItemSoulCoin'](0, false);
    expect(component['gainedConsumableItems']()[0]).toEqual({ ...original, isSoulCoin: false });
    component['updateGainedConsumableItemSoulCoin'](0, true);
    expect(component['gainedConsumableItems']()[0]).toEqual(original);
    submit();
    expect(api.updateWithDetails.mock.calls[0][2].gainedItems).toEqual([
      expect.objectContaining({ id: 'coin', itemName: 'Custom', quantity: 2, isSoulCoin: true,
        rarity: null, itemCategory: null, notes: 'Player notes' }),
    ]);
  });

  it('derives acquisition sources and losses while consumables do not affect the count', () => {
    emitEntry();
    items.next([{ id: 'sword', adventureEntryId: 'e', itemType: 'PERMANENT', itemName: 'Sword' }]);
    items.complete();
    component['form'].patchValue({ startingMagicItems: 2, magicItemsLost: 1 });
    expect(component['magicItemsNetChange']()).toBe(0);
    component['updateGainedItemSource'](0, 'DOWNTIME');
    expect(component['adventureMagicGained']()).toBe(0);
    expect(component['downtimeMagicGained']()).toBe(1);
    component['gainedConsumableItems'].set([{ itemName: 'Coins', quantity: 3, rarity: '', isSoulCoin: true, itemCategory: 'WONDROUS_ITEM', notes: '' }]);
    expect(component['magicItemsNetChange']()).toBe(0);
    submit();
    expect(api.updateWithDetails.mock.calls[0][2].entry).toMatchObject({
      magicItemsChange: -1, magicItemsDowntimeChange: 1, magicItemsLost: 1, magicItemsDowntimeLost: 0,
    });
  });

  it('keeps saving blocked when the entry response omits story awards', () => {
    entry.next({ ...data, storyAwards: undefined }); entry.complete();
    items.next([{ id: 'snapshot', adventureEntryId: 'e', itemType: 'PERMANENT', itemName: 'Sword' }]);
    items.complete();
    submit();
    expect(component['loadFailed']()).toBe(true);
    expect(api.updateWithDetails).not.toHaveBeenCalled();
  });

  it('keeps details and supports retry after an API business error', () => {
    emitEntry();
    items.next([{ id:'sword',adventureEntryId:'e',itemType:'PERMANENT',itemName:'Sword' }]); items.complete();
    api.updateWithDetails.mockReturnValue(throwError(() => ({ error:{message:'資源不足，請修正'} })));
    submit();
    expect(component['formError']()).toBe('資源不足，請修正');
    expect(component['isSaving']()).toBe(false);
    expect(component['gainedMagicItems']()[0].itemName).toBe('Sword');
    api.updateWithDetails.mockReturnValue(of(data)); submit();
    expect(component['formError']()).toBeNull();
    expect(api.updateWithDetails).toHaveBeenCalledTimes(2);
  });

  it.each([409, 428])('retains input, items and the original token after status %i', status => {
    emitEntry();
    items.next([{ id: 'snapshot', adventureEntryId: 'e', itemType: 'PERMANENT', itemName: 'Sword' }]);
    items.complete();
    component['form'].patchValue({ adventureNotes: 'Do not lose my edits' });
    const before = component['form'].getRawValue();
    const remove = vi.spyOn(component['draft'], 'savedToCloud');
    api.updateWithDetails.mockReturnValue(throwError(() => ({ status, error: { message: 'Please review the newer version' } })));
    submit();
    expect(component['writeConflict']()).toBe(true);
    expect(component['isSaving']()).toBe(false);
    expect(component['form'].getRawValue()).toEqual(before);
    expect(component['gainedMagicItems']()[0].itemName).toBe('Sword');
    expect(component['captureInput']().expectedUpdatedAt).toBe(data.updatedAt);
    expect(remove).not.toHaveBeenCalled();
    submit();
    expect(api.updateWithDetails.mock.calls[1][2].expectedUpdatedAt).toBe(data.updatedAt);
  });

  it.each([undefined, '2026-10-13T01:02:03.123456'])('restores draft token %s without adopting the freshly loaded version', expectedUpdatedAt => {
    emitEntry(); items.next([]); items.complete(); warehouse.next([]); warehouse.complete();
    const input = component['captureInput']();
    const saved = { ...input, expectedUpdatedAt,
      form: { ...input.form, adventureNotes: 'Older draft' } } as AdventureDraftInput;
    vi.spyOn(component['draft'], 'accept').mockReturnValue(saved);
    component['restoreDraft']();
    expect(component['captureInput']().expectedUpdatedAt).toBe(expectedUpdatedAt);
    submit();
    expect(api.updateWithDetails.mock.calls[0][2].expectedUpdatedAt).toBe(expectedUpdatedAt);
    expect(api.updateWithDetails.mock.calls[0][2].entry.adventureNotes).toBe('Older draft');
  });

  it('does not adopt another adventure item through a matching source label', () => {
    emitEntry(); items.next([]); items.complete();
    warehouse.next([{ id: 'other', characterId: 'c', adventureEntryId: 'another-entry', source: 'A',
      itemName: 'Sword', itemType: 'PERMANENT', quantity: 1 }]);
    warehouse.complete(); submit();
    expect(api.updateWithDetails).toHaveBeenCalledWith('c', 'e', expect.objectContaining({ gainedItems: [] }));
  });

  it('previews totals from initial snapshots and changes without sending the initial snapshots', () => {
    emitEntry();
    items.next([{ id: 'snapshot', adventureEntryId: 'e', itemType: 'PERMANENT', itemName: 'Sword' }]);
    items.complete();
    component['form'].patchValue({
      startingGold: 100, goldChange: 50, goldDowntimeChange: -20,
      startingDowntime: 5, downtimeChange: 2, downtimeDowntimeChange: -1,
      startingMagicItems: 3, magicItemsChange: 1, magicItemsDowntimeChange: 2,
    });

    component['gainedConsumableItems'].set([{ itemName: 'Potion', quantity: 2, rarity: '', itemCategory: 'POTION', notes: '' }]);
    expect(component['goldNetChange']()).toBe(30);
    expect(component['downtimeNetChange']()).toBe(1);
    expect(component['magicItemsNetChange']()).toBe(1);
    expect(component['goldTotal']()).toBe(130);
    expect(component['downtimeTotal']()).toBe(6);
    expect(component['magicItemsTotal']()).toBe(4);
    expect(component['isResourceValid']()).toBe(true);

    submit();
    const payload = api.updateWithDetails.mock.calls[0][2];
    expect(payload.entry).toMatchObject({
      goldChange: 50, goldDowntimeChange: -20,
      downtimeChange: 2, downtimeDowntimeChange: -1,
      magicItemsChange: 1, magicItemsDowntimeChange: 0,
    });
    expect(payload.entry).not.toHaveProperty('startingGold');
  });
});

describe('New adventure defaults', () => {
  const defaults = { startingLevel: 1, startingClassesString: 'Fighter1', startingGold: 0,
    startingDowntime: 0, startingMagicItems: 3, characterUpdatedAt: '2026-10-14T01:02:03.123456' };
  let component: AdventureFormComponent;
  let api: { getDefaults: ReturnType<typeof vi.fn>; createWithDetails: ReturnType<typeof vi.fn> };
  let warehouse: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    api = { getDefaults: vi.fn(() => of(defaults)), createWithDetails: vi.fn(() => new Subject<AdventureEntry>()) };
    warehouse = vi.fn(() => of([]));
    TestBed.configureTestingModule({ providers: [AdventureDraftSession,
      { provide: ElementRef, useValue: { nativeElement: document.createElement('div') } },
      { provide: ActivatedRoute, useValue: { parent: { snapshot: { paramMap: convertToParamMap({ id: 'c' }) } },
        snapshot: { paramMap: convertToParamMap({}) } } },
      { provide: Router, useValue: { navigate: vi.fn() } },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: AdventureService, useValue: api },
      { provide: InventoryService, useValue: { getAllByCharacter: warehouse } },
    ] });
    component = TestBed.runInInjectionContext(() => new AdventureFormComponent());
  });

  it('uses server quantity and character token without downloading the warehouse', () => {
    component.ngOnInit();
    expect(api.getDefaults).toHaveBeenCalledWith('c', true);
    expect(warehouse).not.toHaveBeenCalled();
    expect(component['loadFailed']()).toBe(false);
    expect(component['form'].get('startingMagicItems')!.value).toBe(3);
    expect(component['captureInput']().expectedUpdatedAt).toBe(defaults.characterUpdatedAt);
    component['form'].patchValue({ adventureName: 'New adventure', playDate: new Date(2026, 9, 14) });
    component['onSubmit']();
    expect(api.createWithDetails).toHaveBeenCalledWith('c', expect.objectContaining({ expectedUpdatedAt: defaults.characterUpdatedAt }));
    expect(warehouse).not.toHaveBeenCalled();
  });

  it.each([
    { ...defaults, startingMagicItems: undefined },
    { ...defaults, startingMagicItems: -1 },
    { ...defaults, startingMagicItems: 1.5 },
    { ...defaults, characterUpdatedAt: undefined },
  ])('blocks new saves when defaults are incomplete', response => {
    api.getDefaults.mockReturnValue(of(response));
    component.ngOnInit();
    component['form'].patchValue({ adventureName: 'Keep edits', playDate: new Date(2026, 9, 14) });
    component['onSubmit']();
    expect(component['loadFailed']()).toBe(true);
    expect(api.createWithDetails).not.toHaveBeenCalled();
    expect(warehouse).not.toHaveBeenCalled();
  });
});
