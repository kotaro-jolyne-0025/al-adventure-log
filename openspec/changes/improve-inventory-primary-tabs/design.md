# Design

## Context

鎖定及本機安裝的 Angular Material 均為 22.2.5。全域 `mat.theme` 以 Azure 作為預設淺色 Primary，`body.theme-dark` 以 Violet 作為深色 Primary。倉庫的 `mat-tab-group` 目前使用 150ms 切換，兩個標籤以 18px Lucide 圖示與文字橫排。元件 SCSS 在 360–600px 將伸展比例改為 3:2。

## Goals / Non-Goals

- 由倉庫頁籤群組套用 Fixed Primary Tabs，沿用現有 Material 與 Lucide 元件。
- 作用域以 `.inventory-sub-tabs` 為界。分類選取、計數條件、搜尋、篩選及排序沿用既有流程。

## Decisions

- 沿用 `mat-tab-label`，以自有標籤容器垂直排列 Sparkles 或 FlaskConical 與文字，裝飾圖示從無障礙名稱中隱藏。分類名稱維持完整，計數沿用 `hasLoaded() && !isLoading()` 與原有兩個 computed，括號及數字在同一行。
- 移除 3:2 規則。22.2.5 的 `mat-stretch-tabs` 預設啟用，內建伸展樣式使用 `flex-grow: 1`。實作時需量測實際寬度，因為等量分配剩餘空間仍可能受 flex basis、padding 或最小內容寬度影響。若有需要，只在本群組補足零基準等寬及可收縮的外框設定。
- 優先採用 `fitInkBarToContent` 與局部 `mat.tabs-overrides`。已安裝版本的 M3 預設指示器為 2px、方角，標籤預設使用 On Surface，須依本提案覆寫。指示器寬度以標籤為準，並檢查 Material 量測的內容寬度是否受標籤容器或圖示影響。色彩連到既有 `--mat-sys-*` 語意角色。
- 實作前參考 [M3 Tabs 指南](https://m3.material.io/components/tabs/guidelines) 與 [Angular Material Tabs API](https://material.angular.dev/components/tabs/api)。若公開 API 或 token 無法處理換行及共同行高，將必要的樣式覆寫限於這個群組，並用瀏覽器回歸驗證。

## Risks / Trade-offs

- 320px 寬度、三位數筆數或文字放大時，標籤可能換行。保留 64px 的基準高度，必要時讓兩個頁籤一起增高，避免裁切。確認內容確實留在頁籤列內後，再決定是否需以 `disablePagination` 表達固定頁籤行為。
- 先用相同視窗與資料建立倉庫及冒險列表基準，確認頁籤、父容器與斷點的調整未造成排序膠囊對齊或右側間距回歸。
