# rolivino — Content Authoring Guide

寫一個 universe 的內容（events、characters、items、actions⋯）時的設計指南與 idiom。

引擎的型別定義在 `src/types/`。本文件補充那些 type 之外的**慣例與設計原則**——code comment 不會告訴你「為什麼」，這份文件會。

---

## 劇本設計總則：先寫出人想看的故事，再套進引擎

`rolivino` 的內容不是把 engine type 填滿就好。引擎只能提供狀態、隨機、分支、重跑與解鎖；真正讓玩家願意跑下一輪的是**角色有魅力、事件有因果、劇情讓人想知道後續**。

LLM 產生內容時，應先回答「這段故事為什麼值得玩家看？」再回答「要用哪個 Condition / Effect 表達？」。若順序反過來，很容易產生 technically valid 但無聊的 action/event 清單。

---

## Roguelike + Visual Novel 的互補目標

### Roguelike 提供什麼

Roguelike 的核心不是「一直重複」，而是**每一輪重複時，下一輪能更豐富或更強**：

1. 每輪應讓玩家感覺自己累積了什麼：新理解、新道具、新 route、新角色關係、新 ending 線索。
2. 成長速度要調整：幾輪能到頂、每輪解鎖多少、哪些是稀有內容，都會決定玩家覺得「想再跑一輪」還是「被迫作業」。
3. 隨機性鼓勵玩家多試幾輪，但如果隨機只是阻擋進度或填充空白，就會變成枯燥的作業感。

### Visual Novel 提供什麼

VN 的核心是劇情。劇情夠好，系統可以很簡單；劇情不好，系統再複雜也只是流程表。

傳統 VN 通常分支有限、隨機性弱，一到兩輪玩家就看完主要內容。`rolivino` 要解決的是：讓 VN 擁有更大的劇情廣度，同時不失去角色、情緒與因果。

### 結合後的設計原則

Roguelike + VN 的目標是互補：

- 用 roguelike 的隨機性與重跑結構，加上 LLM 的量產能力，拓展 VN 劇情廣度。
- 用 VN 的角色、懸念、情緒與故事結果，避免 roguelike 重複操作變成作業。
- 每輪都應有「這次看到不一樣的東西」與「我下次想試另一種走法」的理由。
- 不要把跨 run 成長寫成 checklist；最好讓玩家自然記得「上一輪我看到那件事，所以這輪我要早點去找某人」。

### 迴圈為什麼存在：寫劇本前必答的 5 題

> 這節是 roguelike VN 的劇本第一塊磚。沒回答這 5 題就動筆寫對白，後面一定要重寫。
> LLM 寫作者：開新 universe 前先回答這 5 題，答案寫進該 universe 的 STORY_GUIDE。

#### 三層敘事結構

Roguelike VN 必須同時設計三層，缺一層整套就垮：

1. **Layer 1：迴圈前提（diegetic loop）**
    - 劇本必須在「故事內部」回答「為什麼主角會重來」
    - 不是「遊戲規則」、不是「死了就重來」——是故事裡有一個 in-fiction 理由
    - 例：[A] 在神秘小廟許願 [B] 異世界門有條件才能真正打開 [C] 主角記憶被困住

2. **Layer 2：多條情感引擎並行（open-world style）**
    - 玩起來應該像**開放世界 RPG**：玩家在任何時間點都看得到「我有好幾件事可以做，先做哪個？」
    - 多條角色劇情線**同時可推進**——熟練玩家可以一輪推兩條以上，新手通常只能推一條（但不會卡死）
    - **每條線都必須有提示導入**——玩家不該想「我現在要幹嘛」。NPC 在場、action 描述、隨機事件都要做為入口提示
    - **每條線都必須帶情感**——不是「+5 spellcraft」這種，是「我幫了她，她笑了；我沒幫，她下次看見我會冷一些」
    - 一輪結束玩家不是空手——**沒推完的線會跨輪累積**（部分進度保留、NPC 認得你、某些事件下輪會比較早觸發）
    - 跨輪累積不只是 stat——是讓玩家「看到這個世界裡的人能成為什麼樣」
    - 「一輪完成一條線」是**理想攻略狀態**，不是強制——玩家亂跑也應該推進，只是進度慢

3. **Layer 3：最終選擇（informed choice）**
    - 玩家蒐集夠所有情感後，最後一輪給真選擇
    - **作者不選——資訊收齊，輪到玩家**
    - 多個結局都合理、沒有「正確答案」

#### 寫對白前必答清單

新 universe 開工前，下面 5 題每題都要有明確答案。任一題答不出來，**停下來不要寫**——這些一旦寫進對白就改不動了。

- [ ] **Q1. 迴圈在劇情裡有 diegetic 理由嗎？**
    - 寫出一句話：「主角會在第 N 天結束時 _____，回到第一天。」
    - 這個機制鎮上的人知道嗎？主角知道嗎？

- [ ] **Q2. 「再來一次」對主角是什麼意義？**
    - 是希望 / 懲罰 / 工具 / 詛咒 / 救贖機會？
    - 主角第 1 輪對「重來」是什麼反應？第 3 輪呢？第 N 輪呢？

- [ ] **Q3. 什麼東西跨輪？**
    - 知識（玩家腦中）：永遠跨
    - 成就（achievements）：永遠跨
    - 道具（cross-run items）：要用 `unlock_item` 設計
    - 關係初始 +X：要 universe 設定 starting_relationships
    - NPC 潛意識認得：要靠 flag 系統 + 對白變體
    - 主角記得多少：全記得 / 模糊片段 / 只記得情緒？決定對白怎麼寫

- [ ] **Q4. 迴圈怎麼破解？**
    - 條件具體列出來：解鎖所有主要 ending 各一次？關係全過某線？特定事件鏈？
    - 條件達成時誰知道？主角？NPC？只有玩家從 UI 上知道？

- [ ] **Q5. 第一輪玩家應該感覺到什麼？**
    - 「這世界很奇怪」 / 「我被打發了」 / 「我做的事好像有用又好像沒用」 / 「我以前來過這裡」？
    - 這個感覺決定第二輪的拉力夠不夠

#### 並行劇情線的常見類型（至少要有 3 條同時可推）

每一條都是一個獨立的情感引擎，玩家**從 day 1 就應該看得到入口**。

- **保護型**：玩家為某弱勢角色（小孩、病人、被壓迫者）做事。下輪該角色狀態改變。
- **羈絆型**：玩家培養與某 NPC 的友情或愛情。下輪該 NPC 起點不同。
- **真相型**：玩家解開世界謎團 / 政治陰謀。下輪世界對玩家展現新層次。
- **挑戰型**：玩家正面對抗反派。下輪反派反應升級或退讓。

劇本應該至少提供 3 種類型**同時並行**——讓玩家有「我這輪先做哪一條」的開放世界感，最後的選擇才有重量。

#### 提示導入：玩家絕不該想「我現在要幹嘛」

開放世界 RPG 的核心 UX：**走進場景就看得到下一個動作**。Roguelike VN 要做到同樣的事，靠以下機制：

- [ ] **NPC 在場地裡可見**——進入公會就看見莉歐拉、進入訓練場就看見加蘭
- [ ] **NPC 開場對白要鉤情緒**——不是「你好」，是「今天紅墨水又用掉一支」這種「她在幹嘛」可見
- [ ] **Action 描述帶劇情指向**——「整理帳本」的描述要寫「莉歐拉一直在處理這些」，讓玩家知道這個 action 連到誰
- [ ] **隨機事件當入口**——白色馬車駛過、Sella 在台階畫畫——這些都是「這個世界有事在發生」的訊號
- [ ] **未解線索 NPC 會主動提**——「對了，我之前那個帳本的事還沒跟你說完，等你有空」是合理 dialogue
- [ ] **避免「等到 relationship ≥ X 才解鎖」這種隱藏門檻單獨存在**——如果要這樣設計，必須在當前事件就告訴玩家「我們還不夠熟，下次再聊」

如果有玩家打開遊戲後愣住「我要做什麼」超過 30 秒——這是設計問題，不是玩家問題。

#### 每條情感引擎的必備元素

每條劇情線（角色 arc）寫完前要能填滿這張表：

| 項目 | 必填 |
|---|---|
| **入口提示**（玩家怎麼知道這條線存在） | day 1-2 自然看到 |
| **情感鉤子**（為什麼玩家會在乎這個 NPC） | 一句話講得出來 |
| **可推進的 action / event** | 玩家明確知道要做什麼 |
| **中間里程碑**（哪幾個事件是這條線的關鍵節點） | 列出來 |
| **完成解鎖**（跨輪會帶什麼） | 物品 / 關係 / 對白變體 |
| **未完成的補償**（跨輪部分進度怎麼累積） | 比如「下輪 NPC 認得你」 |
| **第二輪變化**（為什麼值得再跑一次這條線） | 具體不一樣的事件 |

#### 最終選擇的設計檢查

- [ ] 至少 2 個結局選項（去/留、保/破、選 A/選 B 等）
- [ ] 每個結局都有「合理的選擇者」（保護派玩家會選 X、浪漫派玩家會選 Y）
- [ ] 結局之間沒有「作者偏好的正解」——任何一條都可以是 true ending
- [ ] 結局敘述要回應玩家蒐集到的東西（提到救過的角色、開過的友誼、贏過的對抗）
- [ ] 最終選擇事件本身應該**有 ≥ 2 個按鈕**——一鍵 confirm 就不算選擇

#### 自我檢查（LLM 寫完後對照）

寫完一個 universe 的迴圈設計，問自己：

1. 我有沒有寫出「為什麼是迴圈」？（找得到 in-fiction 解釋的事件嗎？）
2. 每輪結束玩家是不是都帶走一點東西？（具體列得出來嗎？）
3. 最後一輪的選擇是不是真的選擇？（按鈕 ≥ 2 且每個都合理？）
4. 我有沒有偷偷暗示某個結局是「對的」？（敘述語氣有沒有偏？）
5. 第一輪沒拿到 true end 的玩家，有沒有理由開第二輪？（情緒鉤子在哪？）

---

### 跨 run 劇情解鎖：用完成紀錄開道具，再用道具組合開新線

Roguelike 要鼓勵玩家跑多輪，可以把「這輪是否完成某劇情」轉成跨 run 的 unlock，再讓玩家用 unlocked item 進入下一段劇情。這種設計的目的不是叫玩家刷素材，而是把多輪探索變成有方向的推進。

範例：

1. 第一輪完成 A 線，解鎖 `item_a_memory`。
2. 第二輪完成 B 線，解鎖 `item_b_memory`。
3. 之後玩家在 pre-run 同時帶入 A/B 相關道具，或達成 A/B 對應 unlock 狀態，才會看到 C 線的入口。

設計時要注意：

- A、B 本身都要是完整且有趣的劇情，不要只是 C 的鑰匙。
- C 必須明顯回收 A/B 的意義，讓玩家覺得「原來前兩輪看到的事在這裡合起來了」。
- 用道具 gating 時要遵守後面的 Item 規則：loadout 道具適合做 perk、提示或對白變體；若要鎖核心劇情，應提供 alternative path，避免玩家感到「沒帶對道具就整段不能玩」。
- 多輪條件最好有清楚的情感或世界觀理由。例如 A 線讓玩家理解某人的過去，B 線讓玩家知道某個制度真相，C 線才讓玩家有足夠資訊做出真正選擇。

### 奧卡姆剃刀與契訶夫之槍

作者要同時遵守兩個本質相同的原則：

- **Occam's razor**：沒有意義的劇情、角色、道具、地點、設定，不要放進來。
- **Chekhov's gun**：既然放進來了，就要賦予它意義，並在後續被使用、反轉、回收或造成情緒效果。

換句話說：不要放「只是看起來豐富」的內容。每個元素都應該至少服務一件事：

- 推動劇情
- 揭露角色
- 建立世界觀事實
- 提供玩家選擇
- 製造未來 payoff
- 強化某種情緒或主題

如果一個道具永遠不影響選擇、不改變對白、不揭露世界、不被任何角色在意，它就應該刪掉。反過來，如果某個奇怪道具、傳聞、習慣、地點被特別描寫，後面就要讓玩家理解它為什麼值得出現。

### 作者自檢

產生一組內容前先問：

1. 玩家跑第二輪時，會期待看到什麼新東西？
2. 這輪失敗或普通結局後，玩家是否得到足夠線索，知道下輪可以改變什麼？
3. 隨機事件是在增加世界活性，還是在拖慢玩家看劇情？
4. 成長、解鎖、稀有事件的節奏，會讓玩家幾輪內看到明顯進展？
5. 新增的角色、道具、設定是否都有用途？如果拿掉，劇情是否沒有損失？
6. 任何被特別描寫的元素，後面是否有 payoff？

---

## 角色設計：每個人都要有目的

角色不是關係值容器。角色必須有穩定個性、可記憶的特徵，以及自己的生涯目的。即使是 NPC，也應該像是在主角看不到的地方繼續生活。

### 個性與語氣

`rolivino` 有 personality 設定，因此角色發言要貼近角色個性。這能協助 LLM 穩定角色形象，避免同一個角色在不同 event 裡變成不同人。

寫角色時要注意：

1. 個性要多樣化。若只有兩個主要角色，通常至少要有明確對比，例如一個外向、一個內向。
2. 角色必須個性鮮明並令人喜歡。可以有缺點，但優點要蓋過缺點；缺點若只讓人厭煩，玩家不會想經營這條線。
3. 角色要有意外性。特殊嗜好、怪習慣、口頭禪、反差技能、奇怪堅持，都能讓玩家記住他。
4. 角色的語氣要可辨識。玩家不看 speaker 也應該大致猜得出誰在說話。

### 生涯目的

角色最重要的是「他人生想完成什麼」。這個目的會決定他如何行動、如何和主角互動、會被哪些事件推動。

範例：

- 想成為第一個平民魔法師的少女：她會主動追求知識、害怕階級制度、被禁書事件吸引。
- 想把冒險者公會變成安全職場的老兵：他不只是給任務，也會阻止玩家送死。
- 想證明自己不是家族附屬品的貴族少年：他在榮譽、友情、背叛事件中都會有強烈反應。

如果角色沒有目的，他只能被劇情推著走；有目的，角色就能主動製造劇情。

### 角色設計自檢問題

建立或改寫角色時，至少回答：

1. 這個角色的個性如何？對應哪些數值設定？和現有人物是否重複性太高？
2. 這個角色的優點和缺點是什麼？缺點會不會讓他太討人厭？
3. 這個角色的與眾不同之處是什麼？有什麼特殊嗜好、習慣、反差或記憶點？
4. 這個角色人生的目的是什麼？
5. 他會因為這個目的怎麼和主角互動？合作、利用、競爭、試探、保護，還是阻止？
6. 他適合放進哪一類劇情：戀愛、友情、推理、冒險、成長、背叛、喜劇、恐怖？

---

## 劇情設計：先定目的、世界與改變

劇情不是事件堆疊，而是讓玩家理解「過去發生了什麼」或「未來會因此變成什麼」。

### 兩種基本劇情手法

根據故事類型，劇情線通常有兩大類：

1. **揭露過去發生過的事**：常用於推理、懸疑、世界真相、角色創傷。玩家的推進感來自「我更懂這個世界了」。
2. **透過事件改變未來結果**：常用於戀愛、冒險、養成、戰爭、拯救世界。玩家的推進感來自「我的選擇讓事情變了」。

這兩類可以混合。例如冒險故事中，玩家一邊解開古代王國滅亡原因，一邊決定現在的城市是否重蹈覆轍。

### 手法、世界觀、故事目的要分開思考

劇情手法、世界觀、故事目的彼此獨立，不要混在一起。

- 世界觀可以是古代、現代、奇幻、科幻、校園、異世界，或混合。
- 故事目的可以是溫馨感人、甜蜜戀愛、驚悚恐怖、拓展視野、諷刺制度、訴說某種價值觀。
- 同一個世界觀可以寫不同目的：歡樂異世界、殘酷異世界、推理異世界、職場異世界都成立。

### 產生劇情前必答

產生一組 arc 或 event 前，先明確回答：

1. 這個劇情的目的是什麼？要讓玩家感到溫馨、驚訝、害怕、甜蜜、後悔、振奮，還是理解某種價值？
2. 這個世界的世界觀是怎樣的？它是殘酷、歡樂、荒謬、神秘，還是多面向？是否和劇情目的衝突？
3. 這段劇情會告訴玩家哪些世界事實？過去發生了什麼？那是好事、壞事，還是曖昧難判斷？
4. 劇情發生後，主角和其他角色有什麼不同？
5. 玩家會得到什麼實質變化：flag、item、location、ending route、relationship、skill？
6. 玩家會得到什麼心靈變化：信任、愧疚、同情、期待、警戒、愛意、成就感？

### 好劇情的最低要求

一條劇情線至少要有：

- 明確開端：玩家知道有事發生，或得到一個值得追的線索。
- 中段推進：每次事件都揭露新資訊或改變局勢，不只是重複聊天。
- 角色立場：相關角色都因自己的目的而行動，不只是等主角觸發。
- 結果回收：終點清楚告訴玩家結果如何，世界、角色或主角有什麼改變。

---

## 事件設計：誰在哪裡做什麼，然後造成什麼

在 `rolivino` 中，Event 是 storylet，但從劇本角度看，事件最簡單的定義是：

> 誰，在哪裡，做什麼；玩家看見或介入後，造成什麼結果。

如果一個 event 回答不了這句話，它通常只是 filler。

### 事件如何串成劇情

完整劇情由一連串事件銜接：

1. 開端提供線索：可以是一段隨機對話、道具說明、背景描述、別的事件中偶然遇見某人。
2. 中段讓玩家選擇是否追下去：透過 action、location、relationship、item 或 flag 打開下一步。
3. 斷點允許玩家自由行動：因為系統給玩家高自由度，事件之間應能停下來。若劇情必須連續，也要寫玩家中途放棄或錯過時的結果。
4. 每一段都檢查前因後果：角色知道什麼、玩家知道什麼、世界狀態變了什麼，都不能互相衝突。
5. 終點清楚回收：玩家必須知道結果如何，不能只停在「似乎有什麼改變」。

### Pre-action luck 的使用

為了滿足 pre-action luck，事件起點可以設計成「隨機出現一個突然可執行的 action」，讓玩家看到機會後再決定是否挑選。

範例：

- 早晨 forced/random event 告訴玩家：「今天公會來了一位外地書商。」
- 接著在 `guild_hall` 開啟限時 action：「詢問書商的封印拓本」。
- 玩家可以選擇花 stamina/mana 去追這條線，也可以放棄去做別的事。

這種隨機是好的，因為它在玩家行動前揭示機會；不是玩家花費資源後才隱藏判定成功或失敗。

### 事件設計自檢問題

寫每個 event 時，至少檢查：

1. 這件事是誰造成的？他為什麼會這麼做？
2. 發生地點合理嗎？如果換地點，事件是否還成立？
3. 玩家在事件前得到什麼線索？知道為什麼要關心嗎？
4. 事件後改變了什麼：flag、relationship、resource、item、location、ending route？
5. 下一個事件如何知道這件事已發生？用 `event_seen_this_run`、`flag_set`、relationship gate，還是 item gate？
6. 如果玩家中途不追了，劇情是否有合理沉默、錯過或替代事件？
7. 終點事件是否清楚告訴玩家結果，而不是只給一段抽象旁白？

---

## 寫作風格：對話直白、敘述補文學深度

劇情的可讀性由**對話**與**敘述**共同負擔，但兩者目的不同：

- **對話**負責**推動**——資訊、立場、情緒讓玩家明確接收。
- **敘述**負責**氛圍**——氣味、光線、潛台詞、感官細節、世界觀厚度。

很多作品把「想營造文學感」的責任壓到對話上：角色用半文不白的破碎句、丟一串謎語、留一堆白點請玩家自己腦補。這會讓所有角色聽起來像同一個冷酷的隱士。**對於 VN，這是致命的**——VN 的觀眾期待人物像人。

### 對話三條基本準則

1. **角色開口就要像真人說話。** 用該角色會用的詞、語氣、句長。
   - 緊張的人會囉嗦；熟練的人會省字；溫柔的人會反問再答。
   - 不要寫所有角色都用同一種「文言文簡短體」。如果三個角色講話沒辦法被區分，那就只有一個角色。
2. **資訊明白給。** 玩家不該需要回頭翻三次才理解這個角色在說什麼。如果一段對白有重要資訊（地點線索、人物背景、世界觀事實），就**直接給**，不要藏在比喻裡然後永遠不解釋。
3. **謎語要在這個 run 內或下個 run 解開。** 賣關子可以，但**關子必須有蓋子**：
   - 同 run 結局前 payoff（最常見）
   - 隔 run 透過 cross-run item 帶回來 payoff（一輩子最多 1~2 個這種大謎）
   - 不可以「我們留給未來的續作」——VN 玩家不會等

### 敘述（narrator）的角色

敘述句負責對話無法承擔的東西。多用、寫好。範例：

| 對話想做的 | 改丟給敘述 |
|---|---|
| 「這裡好可怕」（直接形容詞） | 「廊燈的油已經剩到只能維持外圈三盞。多走一步，就有人被陰影吞進去。」 |
| 「他生氣了」（直接情緒詞）| 「他沒抬頭。但你看見手腕上那根青筋又跳了一下，這在他臉上是會被罵的那種訊號。」 |
| 「這裡是一個邊境小鎮」（資訊轉述）| 「鎮上每個攤位都把蘋果擺得整整齊齊——你猜這是因為昨天才來過一個稽核官。」 |

敘述句可以**文學一點**、可以有比喻、可以慢——只要它不阻礙資訊流通。**文學深度走這條，不走對話。**

### 角色嗓音差異化（Voice Differentiation）

每個角色至少要有 2 種可辨識的語言特徵。範例：

- **Liora（公會櫃台、失意法師）**：句子長、愛用反問與職場式吐槽、會用文書比喻（「謊言會讓文書流血」這種）。情緒低時會壓更短，但保留刺感。
- **Garran（退役持盾兵）**：祈使句多、單字少、常用具體物件當比喻（「盾牌是帶著握把的承諾」）。不會閒聊。受傷時話會更短——這時讀者才該注意。
- **Haruto（前上班族主角）**：內心獨白多、第一直覺常是「這在會議裡會被怎樣處理」的職場類比。
- **Mina（學生主角）**：對異世界元素會「我看過這個套路」內心吐槽，但開口會收一點。

寫每個 character 之前，先列出 **3~5 個語言指紋**（特徵詞、口頭禪、句長、避用什麼字、會用什麼比喻）——這是你的 voice cheat sheet。LLM 生成同角色內容時，把這份指紋當 system prompt 一起送進去，可以維持口吻一致。

### Demographics-aware reaction：性別、年齡、個性都會改變對方語氣

Character 有可選的 `gender` 與 `age` 欄位。NPC 的 `reaction_rules.when` 可以用 `protagonist_gender_is` / `protagonist_age_in_range` 改變語氣（tone）與額外加減關係值。建議搭配 personality 一起用，避免單軸偏見：

```jsonc
"reaction_rules": [
  {
    "when": {
      "type": "and",
      "conditions": [
        { "type": "protagonist_age_in_range", "max": 22 },
        { "type": "personality_in_range", "axis_id": "nerve", "max": -10 }
      ]
    },
    "tone": "protective",
    "extra_relationship_per_chat": 2
  },
  {
    "when": {
      "type": "and",
      "conditions": [
        { "type": "protagonist_gender_is", "gender": "female" },
        { "type": "personality_in_range", "axis_id": "ego", "min": 30 }
      ]
    },
    "tone": "wary"
  }
]
```

寫對白的時候用這些 tone 標籤決定該角色對該主角的稱呼、開場、是否願意分享秘密。**讓玩家「換主角玩」真的有差，不是只差數值。**

注意：demographics 用得太重會變成刻板印象。三個原則：
- 永遠和 personality 至少組合一條（年齡不是全部）
- 同一個 NPC 對同一個 demographic 至少要有兩種 reaction，由 personality 或 relationship 分流
- 不寫單獨「因為是女性所以友善」這種；要寫「因為對方是看起來剛離開家、又緊張、又是年輕女性，這個曾經當過大姊頭的 NPC 會多分她一條毛巾」

### 字數與密度建議

VN 的事件不是「條目」，不是說一句話就過。建議下限：

| 事件類型 | 場景數（scenes）下限 | 每場景中文字數建議 |
|---|---|---|
| Forced ritual event（如 day-N 重要事件）| 4~6 | 60~120 字 |
| 一般 storylet（arc event）| 3~5 | 50~100 字 |
| Result branch event（選了某 choice 後）| 2~4 | 60~100 字 |
| 隨機 flavor event（filler） | 2~3 | 40~80 字 |
| Choice 文本本身 | — | 12~30 字（描述性動作） |

英文翻譯字數一般是中文的 1.5~2 倍，照感覺寫就好，別硬湊。

如果你寫完一個 event 只有「narrator 一句 + 角色一句 + 玩家選擇」，那是骨架不是事件。回頭加：
- 玩家進場前的感官鋪墊（敘述）
- 角色開口前的小動作（敘述）
- 對白本體（多 1~2 個回合的來回）
- 選項之間的潛在分流（讓玩家看到「我選 A 跟選 B 不是只差數字」）

### Foreshadow-payoff 強化規則

文件先前已有 Chekhov's gun 原則。VN 特別注意：

1. **每個被刻意提及的 element 都標 payoff turn**（dev 註解）。例：
   ```jsonc
   // arc payoff: ev_999_return_route_opens 在 last_day 收回
   { "id": "ev_100_liora_03_rune_warning", ... }
   ```
2. **arc 結尾事件 review**：寫完 arc 收尾 event 後，回頭檢查同 arc 內所有被埋的伏筆是否都被提到一次（即使只是 narrator 一句）。
3. **冷門奇幻陷阱**：如果某個 element 在本 run 沒被回收、又沒透過 cross-run item 進入下個 run，**刪掉那段提及**，不要留懸念垃圾。

### 自檢清單（每個 event 寫完問自己）

1. 對白是否像真人說話？把角色名字遮起來，玩家能猜出誰在說嗎？
2. 敘述句是否有承擔氛圍/感官的責任？還是全部都還在「描述對白發生」？
3. 是否有任何不解釋的比喻？如果有，後續事件會解嗎？
4. 場景數 ≥ 3 嗎？太短的場景是不是該合併或補敘述？
5. 玩家會記住這個 event 的哪個具體畫面？（如果想不出來，這個 event 就是 filler）

---

## Engine 映射規則：個性、Choice 與 Effect

這一組規則處理「劇本意圖如何映射到 engine 狀態」。重點是：玩家主動選擇應該塑造角色，世界反應則可以讀取角色狀態；Choice / Effect / Condition 要讓玩家感覺因果清楚，而不是像在反推數值表。

### 設計準則：個性是結果，不是 active 條件

**精確版**：個性軸不該決定**主角主動做什麼**（active），但**可以**影響**世界對主角的反應**（passive）。

| 條件用在 | Active / Passive | Personality 當條件 OK 嗎 |
|---|---|---|
| `Choice.requires` | Active（玩家主動選）| ❌ 不行 |
| `Action.availability` | Active | ❌ 不行 |
| `Event.trigger` | Passive（世界對主角的反應）| ✅ 可以 |
| Character.reaction_rules（NPC 怎麼回你）| Passive | ✅ 可以 |
| `Achievement.unlock_conditions` | Passive（事後判定）| ✅ 可以 |
| `Ending.trigger` | Passive（事後判定）| ✅ 可以 |
| Random event 的 probability tier | Passive | ✅ 可以 |

**為什麼？** 玩家選擇 Choice / Action 是**塑造**主角個性的方式。如果 Choice 的可選性又被當下個性 gate，會強迫玩家反推自己的個性值，破壞心理測驗式體驗。但「某個學長願不願意搭理你」這種**世界對你的反應**自然受你個性影響——這是隱性的、玩家不需反推就能感覺到。

#### 範例（合規）

```jsonc
// Event：嚴肅學長只在守規矩玩家身上發生
{
  "id": "ev_serious_senior_advice",
  "trigger": {
    "type": "and",
    "conditions": [
      { "type": "phase", "phase_id": "general" },
      { "type": "at_location", "location_id": "library" },
      { "type": "personality_in_range", "axis_id": "compliance", "min": 50 }
    ]
  }
}

// Character reaction：學長對直率的人比較友善
{
  "id": "char_senior_chen",
  "reaction_rules": [
    {
      "if_protagonist_traits": { "type": "personality_in_range", "axis_id": "expression", "min": 30 },
      "response_modifier": { "tone": "warm", "extra_relationship_per_chat": 5 }
    }
  ]
}
```

#### 範例（違反）

```jsonc
// ❌ Choice 不該被個性 gate
{
  "text": "舉手提問",
  "requires": { "type": "personality_in_range", "axis_id": "expression", "min": 30 }
}
// 應該：玩家始終可以舉手；effects 才反映個性影響
// 「舉手」這個動作本身在塑造個性，不該被個性篩走
```

---

### 個性數學模型：cached vector + 不對稱阻力

引擎不保留 personality history 的滑動視窗。`personality_vector` 是單一 cached 狀態，每個 `personality_impact` effect 用以下公式更新：

```
For axis A on impact i:
  v = vector[A]
  extremity = (|v| / 100)^2
  is_along = sign(i) == sign(v) || v == 0
  
  alpha = 1 - (is_along
                ? universe.constants.personality_resistance_along
                : universe.constants.personality_resistance_against) * extremity
  
  v_new = clamp(v + alpha * i, -100, 100)
```

**為什麼這樣？**
- 中性玩家（v≈0）：選擇影響直接（α≈1）→ 個性快速浮現
- 極端玩家（|v|≈100）：拉回特別難（against 阻力大）→ 個性凝固
- 從不丟掉「過去的個性」— 不管多久前的選擇，只要曾推到極端就會殘留

**Recursive College 的調校（`resistance_along=0.7`、`resistance_against=0.95`）下的落地值：**

| 當前 v | 順向 +5 落地 | 反向 -5 落地 |
|---|---|---|
| 0 | +5.00 | -5.00 |
| ±50 | ±4.13 | ∓3.81 |
| ±80 | ±2.76 | ∓1.96 |
| ±95 | ±1.84 | ∓0.71 |
| ±100 | ±1.50 | ∓0.25 |

「年輕時欺負過人，老了想完全洗白幾乎不可能」就是 against=0.95 的數學表達。

設計者可以調 universe.constants 改變個性「軟硬度」：
- 想讓玩家容易切換人設（更輕快） → 兩個 resistance 都調低
- 想讓極端結局更稀有 → 拉高 along 阻力（推到極端難）
- 想讓「黑化」/「洗白」更困難 → 拉高 against 阻力

---

### 設計準則：Choice 條件要設遠一點

「一開始就通過」的條件**沒有意義**。Choice.requires 應該反映**玩家累積的真實狀態**。

#### 好的條件

```
relationship_in_range  你和這個人關係要夠好才能約他出門
skill_in_range         運動技能練起來才能參加長跑
flag_set               必須先發生過某個 prerequisite event
reputation_in_range    某個圈子內有點名氣才能拿到資源
resource_in_range      要有錢 / 體力 / 時間
item_grant 後的 flag   持有某 item 才能解鎖
```

#### 壞的條件

- `personality_in_range`（見上一節）
- 純 `turn_in_range` 沒搭配其他（用得 lazy）
- 起始狀態剛好就過的（如 `expression >= 0` 對新玩家就過）

#### Pattern：建立距離

```
turn 1:  「想自我介紹給班花」  ← 永遠可選（建立關係）
turn 5:  「邀她去學餐」         ← requires relationship >= 20（已建立熟識）
turn 10: 「跟她說喜歡她」       ← requires relationship >= 50（已建立親近）
turn 15: 「告白」               ← requires relationship >= 80（接近親密）
```

每個 choice 的條件比前一個遠一步，玩家需要持續經營才能解鎖。**這就是 VN 該有的張力。**

---

### 設計準則：unmet_hint 用敘述句、不顯示數字

當 Choice 的 requires 沒滿足而 grayed，可以用 `unmet_hint` 給玩家**描述性提示**：

```json
"unmet_hint": "你和林同學還不夠熟"
"unmet_hint": "你的運動技能還不夠"
"unmet_hint": "你身上錢不夠"
```

**不要寫**：「需要 relationship >= 50」「需要 athletic >= 30」這種露出數字的版本。維持 VN 的文字質感。

---

## Event / Storylet 規則：觸發、隨機、重複與文本

這一組規則處理 `Event` 作為 storylet 時的設計方式：什麼時候觸發、如何限制重複、隨機性應該放在哪裡、Scene/Choice 怎麼寫，以及 Effect/Branch 的執行順序。

### 設計準則：隨機事件要有情境條件

**「校貓擋路」不會在教室裡發生。**

隨機事件除了 probability，要透過 trigger conditions 限定情境：

| 隨機事件 | trigger | 為什麼 |
|---|---|---|
| 校貓擋路 | at_location ∈ [校園小徑、校門口、後操場] | 室內不會有貓 |
| 走廊偶遇學長 | at_location = 系館走廊 + phase ≠ 期末考 | 期末考週大家都去圖書館 |
| 收到家裡訊息 | at_location = 宿舍 | 在學校時不會收家訊 |

**所有 random event 都該至少有 location 條件**（除非真的全校都可能發生，但這種事件少）。

---

### 設計準則：限制重複頻率

`max_occurrences_per_run` 用來避免**同一個隨機事件在一輪重複到玩家厭煩**。

| 事件類型 | 建議 cap |
|---|---|
| 全 universe 唯一型（單次劇情） | once_per_run + max_occurrences 1（其實 once_per_run 就夠） |
| 角色互動型（你和 X 在咖啡廳） | max 2-3 次 / run |
| 純氛圍 filler（校貓、學長偶遇） | max 3-5 次 / run |
| 每週都該發生（如「課堂日常」） | 不設 cap，但 probability 別 = 1 |

---

### Probability Tier（隨機事件機率分級）

不同強度的事件對應不同 probability tier：

| Tier | probability | 使用場景 |
|---|---|---|
| 必然 | 1（預設） | 一般 natural event；條件滿足就觸發 |
| 常見 | 0.3 - 0.6 | 同條件的兩三個 variation 之一 |
| 稀有 | 0.05 - 0.2 | flavor 事件、有趣不必要的彩蛋 |
| 非常稀有 | 0.01 - 0.05 | 整輪可能完全不見、看到很特別的事件 |

**設計策略**：稀有事件**多種類**（玩家平均每輪會遇到幾個）；非常稀有事件**少種類但記憶點強**（玩家可能聊到「我有一輪遇到⋯」）。

---

### Event 的三種型態

實作上是 `forced` flag 與 `probability` 的組合。三種常見模式：

#### Forced event
```
forced: true
probability: (忽略)
```
Turn-start 強制觸發。用於儀式性事件、phase 切換的固定劇情、tutorial。

#### Natural event
```
forced: false（預設）
probability: 1（預設）
```
Conditions 滿足必然觸發。多數劇情事件屬於這種——玩家做特定 action / 處於特定情境 → 事件發生。

#### Random event
```
forced: false
probability: < 1
max_occurrences_per_run: 設定 cap
```
有機率才觸發。強烈建議搭配 location / phase 條件。

---

### Effects 套用順序有意義

`Effect[]` 是 reducer fold——按陣列順序套用，後面的 effect 看得到前面 effect 改完的 state。

```json
"effects": [
  { "kind": "skill_add", "skill_id": "academic", "amount": 10 },
  { "kind": "achievement_check", ... }   // 看的是已加 +10 後的學業
]
```

寫的時候有意識地排序：**先變化、再判定**。

---

### Choice → Effects → Branch 的順序

玩家選了 choice 後：
1. Choice.effects 套用（state 變動）
2. Choice.branch_to_event_id 跳到下一個 event（如果有）
3. 若無 branch：Event.outcomes 套用、event 結束

**branch_to_event_id 之後的事件看到的是 effects 套用過的 state。** 這允許「選某選項 → 改寫關係 → 進入因關係改變才會解鎖的衍生事件」這種流程。

---

### once_per_run vs once_per_save

| 屬性 | 用途 | 引擎自動管理 |
|---|---|---|
| `once_per_run` | 此事件在當前 run 只觸發一次 | 是（自動 set 內部 flag `__event_seen_<id>__`） |
| `once_per_save` | 此事件在 PlayerProgress 內所有 runs 加總只觸發一次 | 是（查 run_history 判定） |

**once_per_save 用得很少**——只用於：tutorial / 第一次玩才看到的歡迎 / 全局 N 輪才解鎖的特殊獨白。

---

### Scene 寫作慣例

- `speaker`：character_id 給角色對白，`'narrator'` 給旁白，`undefined` 給純描述
- `portrait_state`：character 的 portrait 變體（'smile' / 'shocked' / 'thoughtful'⋯）；speaker 是 narrator/undefined 時忽略
- `text`：對白寫成自然口語、不要過度文學化（除非角色設定就是文藝）
- `background_override`：少用，只在戲劇效果（閃回、夢、特殊場景）時開

---

### Choice 寫作慣例

- `id`：在所屬 event 內唯一。replay log + 未來 aggregate stats（「N% 玩家選此選項」）會用到
- `text`：以**第一人稱動作**開頭，像「認真聽他說」「舉手問他」「裝沒看到」——不要 meta 化（如「選擇 A」）
- 至少 2 個 choices（如有 choices）；常見 3-4 個
- 一個 choice 應該對應**有意義的個性 / 關係 / skill 影響**——不要寫「點繼續」這種無內容選項

---

### Event = Storylet（rolivino 的命名選擇）

VN + roguelike 結合的學術 / 業界術語常稱「**storylet**」（Failbetter《Fallen London》發明、《Wildermyth》延伸的 modular narrative unit）。**rolivino 的 `Event` 就是 storylet**——只是叫不同名字。

對應關係：

| Storylet 概念 | rolivino 對應 |
|---|---|
| Prerequisites（前置條件） | `Event.trigger: Condition` |
| Guard clauses（守衛條件） | `Event.trigger` 含 `flag_not_set` / `event_seen_this_run` 等 |
| Repetition control | `once_per_run` / `once_per_save` / `max_occurrences_per_run` |
| Storylet organization | `arc_id` / `sequence_index` / `tags` |
| Causality update | `effects` / `outcomes` / flag mutations |
| Pearl（劇情）/ String（系統迴圈）| Event = pearl；map+actions+turn loop = string |
| Dynamic casting（角色綁定） | v1 hard-code `character_id`；v1.5 加 `cast_roles` ADR |

#### 弱 Storylet 的 lint warnings

Content lint 應 warn 以下 anti-pattern：

- **Random event 缺情境條件**：probability < 1 但 trigger 沒 location / phase 約束 → warn
- **trigger 太弱**：trigger 只有 `turn_in_range`、無其他 prerequisite → warn（事件太通用、會頻繁觸發）
- **Once-per-run 缺元資料**：once_per_run=true 但無 arc_id / tags → warn（孤兒事件難管理）
- **Route event 缺 guard**：Arc 內的 events 缺 `flag_not_set` 或 `event_seen_this_run` → warn（會無限重複）

#### 設計指引

寫一個新 event 時的 self-check：

1. **Trigger 是否同時含「what scenario」+「state guard」？**（如：`at_location` + `flag_not_set`）
2. **是否屬於某個 arc？** 若是，標 `arc_id` 並考慮 `sequence_index`
3. **Repetition 控制了嗎？** 故事性 event 必有 `once_per_run`；filler 必有 `max_occurrences_per_run`

---

### Pre-action Randomness（Setting 用、Pre-act）

VN + Roguelike 設計準則：**隨機性應該設置 context（玩家做選擇之前），而不是 punishing post-choice 隱藏 RNG**。

#### 好的隨機（pre-action）

- 隨機 daily rumor 出現（玩家還沒選地點）→ 玩家**看到**之後再決定走哪
- 當天可用的 companion 變化（玩家還沒選 action）→ 玩家**看到**清單再選
- Turn-start 隨機 weather modifier（影響資源 / 個性 trigger）→ 玩家**看到**之後決定怎麼利用
- Random natural event 在 action 後觸發（pre-choice random，不是 hidden post-choice 判定）

#### 不好的隨機（post-action hidden）

- 玩家選「告白」→ 隱藏 RNG 決定成功 / 失敗 → 玩家無法策略
- 玩家花 expensive resource 做某 action → 隱藏 roll 把 effect 砍半 → 純挫折
- 玩家做某 choice → 隱藏 weighted choice 跳轉 → 看不到因果

#### 含意

- **Event probability 是 pre-action**（natural scan 在 action 之後 / before next 玩家輸入）— OK
- **Choice.requires** 過了就過了，**不**該再有「但 30% 機率失敗」的隱藏判定
- **Effects** 數值是固定的；不該寫成「relationship +10 ± 5」這種隨機
- 若需要不確定性，**前置展示**：用一個 forced/random event 揭示「今天霧很大」（modifier 顯示）→ 玩家後續決策有 informed feedback

---

## 跨 Run、道具、Arc 與內容組織規則

這一組規則處理 run 與 run 之間如何累積、哪些內容可以被 item gate、Arc 如何組織、Event id 如何命名，以及 companion-targeted effects 的上下文限制。核心目標是：讓多輪探索有推進感，但避免把 VN 劇情變成刷道具 checklist。

### 為什麼引擎不提供 first-class「Intel」型別

歷史上引擎曾考慮把跨 run 玩家知識做成 first-class `Intel` content type — 玩家在 codex 看條目、帶進 run 後解鎖事件 / 場景。**這個設計被否決。**

#### 原因

> 你帶了 Intel 卡給主角，卻是給玩家參考說你解鎖了什麼，那不是反而很出戲嗎？通常是變成一個 perk（例如每週多一格時間），反而不太應該用這個來篩劇情，因為會有很重的「我就是靠上一輪這個道具進到這裡的」之類的作業感。

問題不是「引擎缺少表達跨 run 知識的型別」，而是「**把跨 run 知識做成可篩劇情的 gating 機制本身就會破壞沈浸感**」。

#### 現有設計如何替代

| 跨 run 知識的需求 | 現有機制 |
|---|---|
| 玩家自己記得「上輪我在第 5 週見到誰」 | **玩家腦袋**。不需要資料層 |
| 主角實體持有跨 run 帶入的東西（perk）| `Item` Category A（loadout） |
| 解鎖過的成就 / endings 視覺化展示 | Codex meta UI（讀 PlayerProgress） |
| 玩家「策略性選擇」帶什麼進新 run | 選 ≤3 個 unlocked items |

「玩家記得、主角不記得」的張力由**玩家腦袋 + 自由策略選擇**實現，**不**透過遊戲內顯式 UI 展示「你解鎖了哪些 Intel」。後者會把探索感換成 checklist 感。

#### 對作者的含意

- 不要在內容裡寫「玩家曾解鎖某 Intel 才能看到此事件」這種 gate
- 跨 run effect 用 Item 表達（永久 perk）或 Achievement → unlock_item（庫擴增）
- in-run 探索資訊（玩家「發現」某事）用 **flag** 表達：玩家在當前 run 進度過某 event 而觸發 flag
- run 結束 → flag 重設 → 下 run 玩家**自己**選擇要不要再走那條路（用自己的記憶決策）

---

### Item 三分類與劇情 gating 規則

引擎支援三類 item，每類劇情 gating 規則不同：

#### Category A — Loadout（Pre-run 帶入）
- effects 只能是純機制 perks（resource_*_modifier、skill_starting_modifier 等）
- **絕對禁止** gate 劇情：不可在 effects 裡 set flag、queue event；其他內容也不該用 `item_in_loadout` 條件鎖事件 / choice 整段內容
- 唯一允許的「item_in_loadout 引用」：對白變體（如 NPC「我看你今天帶了 X」）— 這是 narrative dressing，不是 gating
- **為什麼？** Loadout 來自跨 run，用它 gate 劇情 = 玩家會感受「我必須先去刷出 item 才能看這段」的作業感

#### Category B — Passive（in-run 取得，被動效果）
- 玩家在 run 中透過事件 / shop 取得，effects 持續生效（while held + activation_conditions 滿足）
- 可以是純機制（modifier-style）或 0-effect 的「key 道具」（純粹用於被檢查）
- **可以** gate 劇情：location 用 `item_in_inventory` 條件解鎖、event 用該條件觸發、choice 用該條件 require
- 為何 B 可以 gate？因為 item 是 in-run 取得，gating 等於「先做 X 才能解鎖 Y」這種**run 內的進展感**，不是跨 run 的作業感

#### Category C — Consumable（in-run 使用後消耗）
- 玩家透過 use_item Intent 主動使用、effects 一次性、count -1
- **可以** gate 劇情：常見模式「給某 NPC X」「用 X 開鎖」
- 同 B：in-run 進展感、不是作業感

#### 速查

| 條件 | 用在 | 允許嗎 |
|---|---|---|
| `item_in_loadout` | Choice.requires / Event.trigger 鎖整段劇情 | ❌ 禁止 |
| `item_in_loadout` | 對白變體選擇（同 event 內不同 scene 文字） | ✅ OK |
| `item_in_inventory` | Choice.requires / Event.trigger / Location.discoverability | ✅ OK |

---

### Arc 編寫慣例（dev-time metadata）

`Event` 有三個 dev-time 欄位**不影響 runtime**：

| 欄位 | 用途 |
|---|---|
| `arc_id?: string` | 同 arc 的 events 共享此 id |
| `sequence_index?: number` | arc 內事件的建議順序（visualization / lint 用） |
| `tags?: string[]` | 自由分類 |

#### Arc 是什麼

在內容上，「arc」 = 圍繞同一主題或角色的一連串相關 events。例：
- `arc_id: "chen_friendship"` — 與陳學長的友情線
- `arc_id: "extreme_underground"` — 校園地下王極端結局線
- `arc_id: "main_story"` — 跨多週的主線

#### 為什麼 Runtime 不讀 arc

Runtime 只看 trigger / effects，不在乎 arc 結構。原因：保持引擎泛用——arc 是內容組織概念、不是行為機制。

#### Arc 對 dev / lint / authoring 的好處

- **Content lint** 規則：`arc_id 相同的 events 應有 sequence_index 形成 chain`
- **Visualization tool**：把 arc 視覺化為流程圖（哪個 event 接哪個）
- **LLM batching**：產生同 arc 內容時保持人物語感、節奏一致
- **Voice consistency check**：傳同 arc_id 所有 events 給 LLM 做整體 review

#### 實務建議

- **小 arc**（≤ 5 events）：用同 arc_id + sequence_index 標即可
- **大 arc**（> 10 events）：考慮拆成子 arc（如 `chen_friendship_act1` / `_act2` / `_climax`）
- **trigger 銜接**：sequence_index 是建議順序、不是強制——實際銜接靠 flag / event_seen_this_run condition

```jsonc
// 例：陳學長友情 arc
{
  "id": "ev_chen_act1_first_meeting",
  "arc_id": "chen_friendship",
  "sequence_index": 1,
  "tags": ["chen", "intro"],
  "trigger": { ... at_location library + relationship_chen<10 },
  ...
}
{
  "id": "ev_chen_act2_coffee",
  "arc_id": "chen_friendship",
  "sequence_index": 2,
  "tags": ["chen", "deepening"],
  "trigger": {
    "type": "and",
    "conditions": [
      { "type": "event_seen_this_run", "event_id": "ev_chen_act1_first_meeting" },
      { "type": "relationship_in_range", "character_id": "char_senior_chen", "min": 30 }
    ]
  },
  ...
}
```

---

### item_in_loadout — 嚴格使用規則

`Condition.item_in_loadout` 檢查玩家在 pre-run 是否帶了某 item。**強大但容易導致作業感**——以下規則由 lint 強制：

| Condition 用在 | `item_in_loadout` 是否允許 |
|---|---|
| `Event.trigger` | ✅ 允許，**但**同 arc_id 內必須有 alternative event 覆蓋 no-loadout 情境（lint 檢查） |
| `Choice.requires` | ✅ 允許，**但**同 event 內必須有 non-loadout-gated alternative choice |
| `Action.availability` | ❌ 禁止（actions 是玩家主動，loadout-gating active = 作業感） |
| `Achievement.unlock_conditions` | ❌ 禁止（achievement 應該靠 in-run 努力，不是帶東西進來） |
| `Ending.trigger` | ❌ 禁止（同上邏輯） |
| `Location.discoverability` | ❌ 禁止（location-gating active = 作業感） |

`item_in_inventory`（Category B/C）任意 context 都允許（in-run 取得，沒作業感問題）。

#### 正面範例（OK）

```jsonc
// NPC 對白變體（dialog dressing only）
{
  "id": "ev_100_chen_01_meet_with_charm",
  "arc_id": "chen_friendship",
  "trigger": {
    "type": "and",
    "conditions": [
      { "type": "at_location", "location_id": "library" },
      { "type": "item_in_loadout", "item_id": "item_lucky_charm" }
    ]
  },
  "scenes": [{ "speaker": "char_senior_chen", "text": "我看你今天帶了那個吊飾。" }]
}
{
  "id": "ev_100_chen_01_meet_default",
  "arc_id": "chen_friendship",
  "trigger": {
    "type": "and",
    "conditions": [
      { "type": "at_location", "location_id": "library" },
      { "type": "not", "condition": { "type": "item_in_loadout", "item_id": "item_lucky_charm" } }
    ]
  },
  "scenes": [{ "speaker": "char_senior_chen", "text": "嘿學弟。" }]
}
```

兩個 events 同 arc，覆蓋 with/without loadout 兩個分支 → lint pass。

#### 反面範例（不行）

```jsonc
// ❌ 沒有 alternative — 沒帶 charm 玩家完全看不到此事件
{
  "id": "ev_100_chen_01_secret",
  "trigger": { "type": "item_in_loadout", "item_id": "item_lucky_charm" },
  "scenes": [...]
}
```

---

### Shop 設計規則

`Shop.listings` 中允許的 item 類型受 v1 規則限制：

1. **Shops 只賣 passive + consumable items**（loadout 不能進 listings）
2. **Loadout library 解鎖只能透過 achievement.rewards 的 unlock_item effect** — shop 買不到任何 loadout
3. **Unique passive item**（item.unique=true）已在 inventory 時嘗試購買 → ReducerResult.error `invalid_intent` reason `already_have_unique_item`
4. **Consumable** 購買累加 in_run_inventory 的 quantity
5. **Price 解析順序**：`ShopListing.price` > `Item.default_price`；兩者皆無 → content lint error

#### 範例

```jsonc
// content/shops/convenience_store.json
{
  "id": "shop_convenience_store",
  "name": "便利商店",
  "listings": [
    { "item_id": "item_energy_drink", "price": { "resource_id": "money", "amount": 50 } },
    { "item_id": "item_textbook",      "price": { "resource_id": "money", "amount": 300 } }
  ]
}

// content/locations/main_gate.json
{
  "id": "main_gate",
  "name": "校門口",
  "tags": ["outdoor"],
  "available_action_ids": ["enter_shop"],
  "shop_id": "shop_convenience_store"
}
```

---

### Event ID 命名 convention

Event id 字典序 = forced scan + natural scan 的觸發順序。**改 id = 改 runtime 行為**。建議命名空間：

| Prefix | 用途 |
|---|---|
| `ev_000_<name>` | 全局 ritual events（orientation / midterm / finals / anniversary 等） |
| `ev_100_<arc>_<n>_<name>` | Arc / route events（如 `ev_100_chen_01_meet`） |
| `ev_500_<location>_<name>` | Location-bound natural events |
| `ev_900_random_<name>` | Random / filler events |
| `ev_999_<name>` | True-end gate events |

#### 為什麼這樣分

- 數字 prefix 確保 forced scan 先 fire 全局 ritual（ev_000_*）→ 再 fire arc events（ev_100_*）→ ⋯
- 數字保留中間段（ev_200_/300_/400_）給未來插入新類別不用大幅 rename
- Arc 內 sequence_index 仍然是建議順序（runtime 不讀），但 prefix 數字確保正確的 turn-start scan 順序

#### Lint 規則

- Event id 不符 prefix pattern → warn
- 同前綴 + 同 arc_id 缺 sequence_index → warn
- ID rename 是 breaking change — 需要 schema_version bump

---

### Companion effects 用法限制

`relationship_add_companions` / `relationship_set_companions` 從 `RunState.current_action_companion_ids` 取目標：

- ✅ 用在 **Action.effects**：套到當下選的 companion(s)
- ✅ 用在 **Event.outcomes** 後續同 turn 觸發的事件：current_action_companion_ids 還在，套到該 action 的 companions
- ✅ 用在 **Choice.effects** 同上
- ❌ 用在 **forced events** at turn-start：current_action_companion_ids 已 reset = [], 套了等於 no-op（lint warn）
- ⚠️ 用在 **queued events**：fire 時 current_action_companion_ids 仍是該 turn 最後一次 action 的 companions（合理）；queue 跨 turn 則為 no-op

#### Lint 規則

- `_companions` effect 用在 forced events（forced=true）→ warn（沒 companion context）
- `_companions` effect 用在 turn-start scan 觸發的 events → warn

如果想表達「對某個特定角色 +N」而非 companion，用 `relationship_add` (具名) 不要用 `_companions`。

---

## 擴充與治理規則

這一組規則處理 engine 不直接支援的玩法或判定：什麼時候可以用 custom handler、handler 要怎麼命名與測試，以及未來要如何嵌入小遊戲或特殊 UI。

### Custom Handler Governance

`Condition.custom` / `Effect.custom` / `ScoreFormula.custom` 是引擎的 escape hatch — 內容創作者能透過它表達引擎不直接支援的邏輯。**強大但危險**。

#### 強制規則

1. **Namespace by universe id**：handler 註冊時帶 universe id（同名 handler 在不同 universe 可獨立實作）
2. **必須註冊**：未註冊的 custom handler id 在 content lint 階段直接 error
3. **必須有單元測試**：同 PR 必須附 handler 的測試（覆蓋 happy path + 邊界）
4. **必須有文件**：handler 的 purpose / args / 回傳值需在 `docs/custom_handlers.md`（暫未存在；首次用 custom 時建立）

#### Handler ID 命名規則

**Handler id 表達 mechanic、不表達 setting noun。**

| 範例 | OK / Bad |
|---|---|
| `has_any_relationship_above_threshold` | ✅ 純機制（適用任何 universe） |
| `count_items_with_tag` | ✅ 純機制 |
| `score_extremity_distance` | ✅ 機制 |
| `is_exam_week` | ❌ "exam" 是 setting noun → 應寫成 `phase: 'exam_week'` Condition |
| `met_chen_at_library` | ❌ 寫死角色 + 地點 → 應寫成複合 Condition |
| `university_credit_check` | ❌ "university" / "credit" 是 setting noun |

#### Content lint 規則

未來 lint CLI 會強制：
- handler id 含 universe-banned setting noun（如 `exam` / `club` / `university` / `magic`）→ warn
- 引用未註冊的 handler id → error
- handler 有註冊但無測試 → warn

#### 何時用 custom

**用之前先問**：能用 typed Condition / Effect / ScoreFormula 表達嗎？

| 需求 | 不要用 custom，改用⋯ |
|---|---|
| 「個性軸 X 在範圍內」| `personality_in_range` |
| 「擁有道具 X」| `item_in_inventory` |
| 「曾達到此 achievement」| `achievement_unlocked` |
| 「在某地做某事後」| `at_location` + `last_action_was` |
| 「3 連週做某 action」| ⚠️ 需 custom（state-dependent，沒 typed）|
| 「個性極端度 score」| ⚠️ 需 custom score_formula handler |
| 「跨多角色關係加總」| ⚠️ 需 custom |

最後三個是合法 custom 用例。前 4 個用 typed 即可。

---

### 引擎擴充點 — 嵌入小遊戲 / 自訂玩法

引擎核心是 VN-style scenes/choices，但設計時預留三條擴充路徑：

#### 路徑 A — Custom Effect / Condition（無 UI、最輕量）

```jsonc
{ "kind": "custom", "effect_id": "your_custom_logic", "args": { ... } }
```

引擎啟動時註冊 handler。適合：一次性 game-specific 計算、複合條件、特殊獎勵流程。**沒有自己的 UI 渲染**。

#### 路徑 B — Action 子類型擴充（小遊戲、商店 sub-UI）

未來 Action 可以是 discriminated union：
```typescript
type Action =
  | { kind: 'standard'; effects: Effect[]; ... }
  | { kind: 'mini_game'; mini_game_id: string; mini_game_args: ... }
  | { kind: 'shop'; shop_id: string }
```

執行時 engine dispatch：standard 走一般流程、mini_game 把控制權給 registered handler、shop 開商店面板。**有獨立 UI**。

#### 路徑 C — Event 子類型擴充（事件中嵌小遊戲）

同樣 Event 可以 discriminated：standard event 用 scenes/choices；special-kind event 自訂 mini-game playback。intro_scenes → mini-game → outcomes_resolver 套對應 effects。

#### 何時用哪條

| 需求 | 用路徑 |
|---|---|
| 連續 N 週做某事的成就判定 | A（custom condition） |
| 複合算式的 effect | A（custom effect） |
| 籃球小遊戲、節奏小遊戲、棋類 | B 或 C |
| 商店買道具（內建） | B（shop kind，v1 規劃） |
| 心理測驗式插曲 | C（mini-game inside event） |

**v1 預設只實作 A 與 shop 變體。** 需要真實小遊戲時再擴 B/C — 架構不阻止。

---

## 附錄：範例

### 設計準則：Random event 的條件範例（修正版「校貓擋路」）

```json
{
  "id": "ev_random_campus_cat",
  "trigger": {
    "type": "and",
    "conditions": [
      { "type": "phase", "phase_id": "general" },
      { "type": "or", "conditions": [
          { "type": "at_location", "location_id": "campus_path" },
          { "type": "at_location", "location_id": "main_gate" },
          { "type": "at_location", "location_id": "back_field" }
      ]}
    ]
  },
  "probability": 0.05,
  "max_occurrences_per_run": 3,
  "scenes": [...],
  "choices": [...]
}
```

`general` phase + 戶外 location + 5% 機率 + 一輪最多 3 次。期望「玩家偶爾會遇到，但不會煩」。
