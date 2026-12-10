# Proposal

## Why

倉庫在 360–600 CSS px 使用 3:2 的分類頁籤伸展比例。將兩個分類改為 M3 Fixed Primary Tabs，讓手機與桌機上的操作區域一致，並保留完整名稱及動態筆數。

## What Changes

- 「永久性魔法物品」與「消耗品」各占一半寬度，圖示在上，分類名稱與筆數在下。
- 以既有 Material 主題呈現貼合標籤的選取指示器，保留頁籤的原生互動回饋。
- 保留分類、計數、搜尋、篩選、排序與獨立的物品異動紀錄入口。

## Capabilities

### New Capabilities

無。

### Modified Capabilities

- `inventory-history` 的 Adaptive inventory classification navigation 改為全寬度等寬排列，並補充 Primary Tabs 的視覺與互動要求。

## Impact

範圍限倉庫清單樣板、元件樣式、相關驗證及文件。沿用 Angular Material、現有雙主題與 Lucide 圖示。
