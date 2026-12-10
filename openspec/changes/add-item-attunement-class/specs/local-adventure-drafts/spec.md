# Spec Delta

## ADDED Requirements

### Requirement: Attunement condition text in adventure drafts

冒險草稿 SHALL 保存並恢復已填寫的同調條件文字，包括尚未提交的輸入。恢復未含新欄位的舊草稿時，SHALL 為表單保留原有同調勾選狀態。舊草稿省略條件欄位 MUST NOT 被當作玩家清除雲端原值，且恢復與送出仍受既有草稿基準和版本檢查。

#### Scenario: 恢復同調條件輸入
- **WHEN** 玩家填寫同調條件並在草稿保存後離開，再恢復同一草稿
- **THEN** 表單還原輸入與同調勾選狀態，沒有進行雲端寫入
