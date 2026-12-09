import { TestBed } from '@angular/core/testing';
import { ElementRef } from '@angular/core';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { InventoryService } from '../../../core/services/inventory.service';
import { InventoryItem } from '../../../core/models/inventory.model';
import { InventoryListComponent } from './inventory-list.component';
import { LocalStore } from '../../../core/services/local-store.service';

describe('Inventory delete recovery', () => {
  it('shows an error rather than stale inventory when deletion and refresh fail, retaining filters', () => {
    const item = {id:'i',characterId:'c',itemName:'test item',itemType:'PERMANENT',rarity:'RARE',quantity:1} as InventoryItem;
    const getAllByCharacter = vi.fn().mockReturnValueOnce(of([item]))
      .mockReturnValueOnce(throwError(() => ({status:500}))).mockReturnValue(of([item]));
    TestBed.configureTestingModule({providers:[
      {provide:ElementRef,useValue:new ElementRef(document.createElement('div'))},
      {provide:ActivatedRoute,useValue:{parent:{snapshot:{paramMap:convertToParamMap({id:'c'})}}}},
      {provide:Router,useValue:{navigate:vi.fn()}},
      {provide:MatSnackBar,useValue:{open:vi.fn()}},
      {provide:MatDialog,useValue:{open:()=>({afterClosed:()=>of(true)})}},
      {provide:InventoryService,useValue:{getAllByCharacter,delete:()=>throwError(()=>({status:500}))}},
    ]});
    const component=TestBed.runInInjectionContext(()=>new InventoryListComponent());
    component.ngOnInit();
    TestBed.inject(LocalStore).markFresh('c', true);
    component['searchQuery'].set('test');
    component['selectedRarities'].set(new Set(['RARE']));
    component['onDeleteItem'](new Event('click'),item);
    expect(component['allItems']()).toEqual([]);
    expect(component['loadError']()).toContain('重試');
    expect(component['hasLoaded']()).toBe(false);
    component['loadItems']();
    expect(component['loadError']()).toBeNull();
    expect(component['searchQuery']()).toBe('test');
    expect(component['selectedRarities']()).toEqual(new Set(['RARE']));
  });
});

describe('Inventory navigation', () => {
  it('matches visible category labels in both lists and combines search with existing filters', () => {
    TestBed.configureTestingModule({ providers: [
      { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
      { provide: ActivatedRoute, useValue: { parent: { snapshot: { paramMap: convertToParamMap({ id: 'c' }) } } } },
      { provide: Router, useValue: {} },
      { provide: MatSnackBar, useValue: {} },
      { provide: MatDialog, useValue: {} },
      { provide: InventoryService, useValue: {} },
    ] });
    const component = TestBed.runInInjectionContext(() => new InventoryListComponent());
    component['allItems'].set([
      { id: 'p1', itemName: 'Moonlight', itemType: 'PERMANENT', itemCategory: 'STAFF', source: 'Crypt', rarity: 'RARE', requiresAttunement: true, quantity: 1 },
      { id: 'p2', itemName: 'Twilight', itemType: 'PERMANENT', itemCategory: 'STAFF', rarity: 'UNCOMMON', quantity: 1 },
      { id: 'p3', itemName: 'Dusk', itemType: 'PERMANENT', itemCategory: 'STAFF', rarity: 'RARE', quantity: 1 },
      { id: 'c1', itemName: 'Sunrise', itemType: 'CONSUMABLE', itemCategory: 'SCROLL', quantity: 2 },
      { id: 'c2', itemName: 'Antidote', itemType: 'CONSUMABLE', itemCategory: null, quantity: 1 },
    ] as InventoryItem[]);

    component['searchQuery'].set(' 法杖 ');
    expect(component['permanentItems']().map(item => item.id).sort()).toEqual(['p1', 'p2', 'p3']);
    component['selectedRarities'].set(new Set(['RARE']));
    expect(component['permanentItems']().map(item => item.id).sort()).toEqual(['p1', 'p3']);
    component['filterAttunementOnly'].set(true);
    expect(component['permanentItems']().map(item => item.id)).toEqual(['p1']);
    expect(component['rawPermanentCount']()).toBe(3);

    component['selectedRarities'].set(new Set());
    component['searchQuery'].set('卷軸');
    expect(component['consumableItems']().map(item => item.id)).toEqual(['c1']);
    component['selectedCategories'].set(new Set(['SCROLL', 'POTION']));
    expect(component['consumableItems']().map(item => item.id)).toEqual(['c1']);
    expect(component['rawConsumableCount']()).toBe(2);
    component['selectedCategories'].set(new Set());
    component['filterAttunementOnly'].set(false);
    component['searchQuery'].set(' ANTIDOTE ');
    expect(component['consumableItems']().map(item => item.id)).toEqual(['c2']);
    component['searchQuery'].set(' CRYPT ');
    expect(component['permanentItems']().map(item => item.id)).toEqual(['p1']);
  });

  it('keeps two item categories, unfiltered counts, and list state when opening history', () => {
    const navigate = vi.fn();
    const queryParamMap = new BehaviorSubject(convertToParamMap({}));
    const route = {
      parent: { snapshot: { paramMap: convertToParamMap({ id: 'c' }) } },
      snapshot: {
        paramMap: convertToParamMap({ id: 'c' }),
        queryParamMap: convertToParamMap({}),
      },
      queryParamMap,
    };
    TestBed.configureTestingModule({ providers: [
      { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
      { provide: ActivatedRoute, useValue: route },
      { provide: Router, useValue: { navigate } },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: MatDialog, useValue: { open: vi.fn() } },
      { provide: InventoryService, useValue: { getAllByCharacter: () => of([]) } },
    ] });
    const component = TestBed.runInInjectionContext(() => new InventoryListComponent());
    component.ngOnInit();
    TestBed.inject(LocalStore).markFresh('c', true);
    component['allItems'].set([
      { id: 'p1', itemName: 'Permanent', itemType: 'PERMANENT', quantity: 1 },
      { id: 'c1', itemName: 'Potion', itemType: 'CONSUMABLE', quantity: 3 },
      { id: 'c2', itemName: 'Antidote', itemType: 'CONSUMABLE', quantity: 1 },
    ] as InventoryItem[]);
    component['activeTab'].set(1);
    component['searchQuery'].set('Potion');

    expect(component['rawPermanentCount']()).toBe(1);
    expect(component['rawConsumableCount']()).toBe(2);
    expect(component['consumableItems']()).toHaveLength(1);
    component['onAddItem']();
    expect(navigate).toHaveBeenLastCalledWith(['/characters', 'c', 'inventory', 'new'], {
      queryParams: { type: 'CONSUMABLE' },
    });
    component['selectedRarities'].set(new Set(['RARE']));
    component['sortOrder'].set('asc');
    queryParamMap.next(convertToParamMap({ view: 'history' }));
    expect(component['historyView']()).toBe(true);
    queryParamMap.next(convertToParamMap({}));
    expect(component['historyView']()).toBe(false);
    expect(component['activeTab']()).toBe(1);
    expect(component['searchQuery']()).toBe('Potion');
    expect(component['selectedRarities']()).toEqual(new Set(['RARE']));
    expect(component['sortOrder']()).toBe('asc');
    component['resetContext']('other-character');
    expect(component['activeTab']()).toBe(0);
    expect(component['searchQuery']()).toBe('');
  });
});
