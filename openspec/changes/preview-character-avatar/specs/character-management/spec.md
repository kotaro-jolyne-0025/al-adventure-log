## ADDED Requirements

### Requirement: Character avatar preview

角色列表及角色頁 SHALL 讓玩家點擊已上傳的頭像開啟預覽。預覽入口 SHALL 支援觸控及鍵盤，保留圖片比例及關閉操作。角色列表中的預覽操作 SHALL 與開啟角色頁分開。

#### Scenario: 預覽已上傳頭像
- **WHEN** 玩家從角色列表或角色頁開啟頭像預覽
- **THEN** 顯示既有的頭像，關閉預覽後回到原畫面及入口

#### Scenario: 角色尚無頭像
- **WHEN** 沒有上傳角色頭像
- **THEN** 維持既有首字替代圖示，省略預覽入口
