## ADDED Requirements

### Requirement: Inventory filter selections apply together
手機與桌機 SHALL 使用同一個倉庫篩選視窗，提供物品類別與稀有度多選及永久物品的需同調條件。同群組選項任一命中，不同群組與關鍵字須同時成立。套用後 SHALL 顯示可單獨移除的條件，並保留未篩選的分類筆數。

倉庫清單及已套用條件的物品類別與稀有度 SHALL 以純中文顯示。篩選視窗的類別與稀有度選項 SHALL 在中文後附英文名稱。

#### Scenario: 確認或取消勾選
- **WHEN** 玩家在視窗勾選、取消勾選或清除草稿
- **THEN** 只有按下套用才更新清單，取消或以 Esc 關閉保留原條件並將焦點還給篩選入口
