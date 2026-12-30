# Balldozer 스토어 등록 문구 — 로컬 검수본 (4개 언어)

**초안 2026-08-25 · 현행 index.html 대조 · 스토어 상품·콘솔·현지 사용자 확인 전**

## 이 문서 쓰는 법

- 각 필드는 코드펜스 안의 텍스트를 **그대로 복사해서** 스토어 콘솔에 붙여넣는다. 펜스 바깥의 `(NN자 / 한도)` 는 참고용이며 붙여넣지 않는다.
- 글자 수는 전부 `python3 len()`(코드포인트) 실측이다. 스토어 콘솔이 카운트를 다르게 셀 수 있으니 붙여넣은 뒤 콘솔 표시도 한 번 확인한다.
- Apple Keywords 는 **쉼표만, 공백 0개**다. 편집기가 공백을 넣지 않도록 주의.
- 줄바꿈이 있는 필드(Description / What's New)는 빈 줄까지 그대로 살려야 한다.

## ✅ 앱 이름 확정 (2026-08-25)

**`Balldozer` / 볼도저 / Toss 슬러그 `balldozer`.**
en Apple Name `Balldozer: Neon Ball Run` 은 App Store Connect 에 **저장 확인됨**.

> 저장이 한 번 거부됐다가 통과했다. 원인은 남의 선점이 아니라 **자기 레코드**였다 —
> ASC 에 `볼도저` 앱 레코드(Prepare for Submission)가 이미 있었고, 세션 캐시가 남아
> 자기 이름을 자기가 못 쓰는 상태였다. 완전히 로그아웃 후 재진입하니 저장됐다.
> 자세한 경위와 교훈: [app-name-candidates.md §7](app-name-candidates.md) · LessonLearned `30 §14`.

## 4개 언어 공통 사실 (교차 일관성 기준값)

이 값들은 4개 언어가 **모두 동일하게** 말한다. 하나를 고치면 4개 언어를 같이 고친다.

| 항목 | 확정 표기 | 근거 |
|---|---|---|
| 레인 | 5 | 코드 확인 |
| 일반 충돌 | 숫자보다 공이 많아야 통과. 철 큐브·켜진 레이저는 치명적, 나머지 바는 45% 올림(최소 4개, 소진 시 종료) | `erosionLoss` |
| 피버 | 초록 +1 / 노랑 +2 / 주황 +5, 12칸 충전. 피버 보상은 칸당 최대 공 2개, 총 56개까지만 | `FEVER_TIER_CHARGE`, `grantFeverBalls` |
| 콤보 | 5연속마다 +0.5, 20연속에서 최대 x3.0, 3초 공백 시 초기화 | `comboMultiplier()`, `COMBO_TIMEOUT` |
| 스킨 | 14종, 기본 무료, 나머지 코인 또는 젬 정가 | `SKINS` |
| 파워업 | 출발 보너스 200 / 코인 자석 250 / 보호막 300 코인 | `POWERUPS` |
| 미션·출석 | 매일 3개, 7일 연속 출석 | `MISSION_POOL`, functions/coinSystem.js |
| 기록 | 전 세계 상위 50명, 닉네임 1~16자. 파워업·부활 없는 최고점은 기기에 별도 기록 | `fetchLeaderboard`, `recordCleanBest` |
| 부활 | 한 판 최대 3회, 젬 비용 상승. 새 판은 무료 | `MAX_REVIVES`, 서버 설정 |
| 소비형 상품 | 코인 5,000 / 30,000, 젬 50 / 200. 토스는 SKU 연결과 카탈로그 확인 전 구매 가능 여부 미표기 | `STORE`, `iapPurchasable` |
| 언어 | 영어·한국어·일본어·번체 중국어(대만) | `sb_language`, `L()` |
| 광고 | 문안에 미표기 | `ADS_ENABLED=false` |
| 연결 | 게임 로드·랭킹·서버 재화 이용 시 필요 | 서버 연동 경로 |

---

# 🇰🇷 한국어 (ko)

## Apple App Store

### Name — 19자 / 30

```
Balldozer: 볼 굴리기 러너
```

### Subtitle — 17자 / 30

```
공을 아낄까, 피버를 터뜨릴까?
```

### Promotional Text — 78자 / 170

```
공이 9개라면 8짜리 큐브를 부수고 딱 하나가 남아요. 피버까지 한 번이라면? 주황 큐브로 피버를 터뜨리고 다음 줄에서 공을 되찾아 보세요.
```

### Keywords — 96자 / 100 (공백 0개, 24토큰)

```
캐주얼,미니,게임,킬링타임,시간때우기,무한,달리기,장애물,피하기,점프,랭킹,점수,스킨,꾸미기,3D,아케이드,순발력,반사신경,중독성,고득점,한손,혼자하는게임,심심풀이,공굴리기
```

### Description — 1,211자 / 4,000

```
5개 차선에서 공을 아껴 다음 줄을 넘을까요, 주황 큐브를 깨고 피버를 앞당길까요? 좌우로 밀어 한 칸씩 옮기고, 위로 튕겨 점프한 뒤 아래로 튕겨 급강하하세요. 숫자 큐브에 막혔다면 공이 몇 개 필요했고 몇 개 있었는지 확인하고 다른 길로 다시 달려 보세요.

공 하나가 남아야 통과
공을 주울 때마다 꼬리가 길어집니다. 평소에는 가진 공보다 숫자가 작은 큐브만 깰 수 있고, 그 숫자만큼 공을 씁니다. 공이 9개라면 8을 깨고 하나가 남지만 9에 부딪히면 끝입니다.

피버가 끝날 때를 노리세요
초록 큐브는 1칸, 노랑은 2칸, 주황은 5칸을 채웁니다. 12칸을 채워 피버를 터뜨리면 한 줄을 쓸어버리고 부순 큐브마다 공을 최대 2개씩 되찾습니다. 이 보상으로는 공이 56개까지 늘어납니다. 종료 신호가 뜨면 다음에 깰 숫자부터 고르세요.

노란 허들은 넘고 분홍 막대 아래로는 낮게 통과하세요. 평소에 철 큐브나 켜진 레이저에 닿으면 끝입니다. 다른 막대에 부딪히면 공의 45%(올림, 최소 4개)를 잃고, 공이 다 떨어지면 달리기가 끝납니다.

스테이지를 지나며 기록에 도전하세요
큐브를 5개 연속으로 깰 때마다 점수 배수가 0.5씩 올라 20연속에서 최대 x3.0이 됩니다. 3초 동안 큐브를 깨지 못하면 콤보가 끊깁니다.
전 세계 상위 50명에 도전하세요. 닉네임은 1~16자입니다. 파워업과 부활 없이 세운 최고 점수는 이 기기에 따로 남습니다.

달려서 모으고 골라 쓰세요
매일 미션 3개로 코인이나 젬을 얻으세요. 7일 연속 출석 보상은 하루를 건너뛰면 처음부터 다시 시작합니다.
공 스킨 14종 — 클래식, 민트, 라임, 코랄, 골드, 루비, 은하, 무지개, 비치볼, 농구공, 8번 공, 수박, 눈알, 미러볼. 기본 스킨은 무료이며 나머지는 코인이나 젬으로 정가에 고를 수 있습니다.
출발 보너스(200코인)는 공 8개를 더 줍니다.
코인 자석(250코인)은 한 판 동안 코인을 자동으로 모읍니다.
보호막(300코인)은 치명적인 충돌을 한 번 막아 줍니다.
젬을 써서 한 판에 최대 3번 부활할 수 있고, 매번 비용이 오릅니다. 부활을 건너뛰고 새 판을 무료로 시작해도 됩니다.

기본 플레이는 무료입니다. 선택형 소비 상품은 코인 5,000개, 코인 30,000개, 젬 50개, 젬 200개입니다. 구독은 없습니다.
게임을 불러오거나 랭킹과 재화를 이용하려면 인터넷 연결이 필요합니다. 영어, 한국어, 일본어, 번체 중국어(대만)를 지원합니다.
```

### What's New — 61자 / 4,000

```
첫 출시입니다. 5개 차선에서 피버를 터뜨리고, 파워업과 부활 없이 세운 내 최고 점수에 다시 도전해 보세요.
```

## Google Play

### 앱 이름 — 19자 / 30

```
Balldozer: 볼 굴리기 러너
```

### 간단한 설명 — 61자 / 80

```
5개 차선에서 공을 모아 숫자 큐브를 부수세요. 공을 아껴 다음 줄을 넘을까요, 주황 큐브로 피버를 노릴까요?
```

### 자세한 설명 — 1,211자 / 4,000

```
5개 차선에서 공을 아껴 다음 줄을 넘을까요, 주황 큐브를 깨고 피버를 앞당길까요? 좌우로 밀어 한 칸씩 옮기고, 위로 튕겨 점프한 뒤 아래로 튕겨 급강하하세요. 숫자 큐브에 막혔다면 공이 몇 개 필요했고 몇 개 있었는지 확인하고 다른 길로 다시 달려 보세요.

공 하나가 남아야 통과
공을 주울 때마다 꼬리가 길어집니다. 평소에는 가진 공보다 숫자가 작은 큐브만 깰 수 있고, 그 숫자만큼 공을 씁니다. 공이 9개라면 8을 깨고 하나가 남지만 9에 부딪히면 끝입니다.

피버가 끝날 때를 노리세요
초록 큐브는 1칸, 노랑은 2칸, 주황은 5칸을 채웁니다. 12칸을 채워 피버를 터뜨리면 한 줄을 쓸어버리고 부순 큐브마다 공을 최대 2개씩 되찾습니다. 이 보상으로는 공이 56개까지 늘어납니다. 종료 신호가 뜨면 다음에 깰 숫자부터 고르세요.

노란 허들은 넘고 분홍 막대 아래로는 낮게 통과하세요. 평소에 철 큐브나 켜진 레이저에 닿으면 끝입니다. 다른 막대에 부딪히면 공의 45%(올림, 최소 4개)를 잃고, 공이 다 떨어지면 달리기가 끝납니다.

스테이지를 지나며 기록에 도전하세요
큐브를 5개 연속으로 깰 때마다 점수 배수가 0.5씩 올라 20연속에서 최대 x3.0이 됩니다. 3초 동안 큐브를 깨지 못하면 콤보가 끊깁니다.
전 세계 상위 50명에 도전하세요. 닉네임은 1~16자입니다. 파워업과 부활 없이 세운 최고 점수는 이 기기에 따로 남습니다.

달려서 모으고 골라 쓰세요
매일 미션 3개로 코인이나 젬을 얻으세요. 7일 연속 출석 보상은 하루를 건너뛰면 처음부터 다시 시작합니다.
공 스킨 14종 — 클래식, 민트, 라임, 코랄, 골드, 루비, 은하, 무지개, 비치볼, 농구공, 8번 공, 수박, 눈알, 미러볼. 기본 스킨은 무료이며 나머지는 코인이나 젬으로 정가에 고를 수 있습니다.
출발 보너스(200코인)는 공 8개를 더 줍니다.
코인 자석(250코인)은 한 판 동안 코인을 자동으로 모읍니다.
보호막(300코인)은 치명적인 충돌을 한 번 막아 줍니다.
젬을 써서 한 판에 최대 3번 부활할 수 있고, 매번 비용이 오릅니다. 부활을 건너뛰고 새 판을 무료로 시작해도 됩니다.

기본 플레이는 무료입니다. 선택형 소비 상품은 코인 5,000개, 코인 30,000개, 젬 50개, 젬 200개입니다. 구독은 없습니다.
게임을 불러오거나 랭킹과 재화를 이용하려면 인터넷 연결이 필요합니다. 영어, 한국어, 일본어, 번체 중국어(대만)를 지원합니다.
```

## Apps in Toss

### 앱 이름 — 3자 (`granite.config.ts` displayName 과 일치 확인함)

```
볼도저
```

### 한 줄 소개 — 35자

```
공을 남길까, 피버를 터뜨릴까? 5개 차선에서 벌이는 숫자 승부
```

### 설명 — 396자 / 500

```
5개 차선에서 공을 아껴 다음 줄을 넘을까요, 주황 큐브를 깨고 피버를 앞당길까요? 좌우로 밀어 한 칸씩 옮기고, 위로 튕겨 점프한 뒤 아래로 튕겨 급강하하세요. 숫자 큐브에 막혔다면 공이 몇 개 필요했고 몇 개 있었는지 확인하고 다른 길로 다시 달려 보세요.

가진 공보다 작은 숫자를 깨면 그만큼 공을 씁니다. 초록은 1칸, 노랑은 2칸, 주황은 5칸을 채웁니다. 12칸을 채워 피버에 들어가면 한 줄을 쓸어버리고 공을 되찾을 수 있습니다.

매일 미션 3개와 7일 출석 보상, 공 스킨 14종을 만나 보세요. 젬으로 한 판에 최대 3회 부활하거나 무료로 새 판을 시작하세요. 게임을 불러오거나 랭킹과 재화를 이용하려면 인터넷 연결이 필요합니다. 영어, 한국어, 일본어, 번체 중국어(대만)를 지원합니다.
```

---

# 🇺🇸 English (en-US)

## Apple App Store

### Name — 24자 / 30

```
Balldozer: Neon Ball Run
```

### Subtitle — 28자 / 30

```
Save balls or trigger Fever?
```

### Promotional Text — 142자 / 170

```
Nine balls left. Smash an eight and you’re down to one. If that hit starts Fever, the next row can refill your tail. Which lane will you take?
```

### Keywords — 96자 / 100 (공백 0개, 16토큰)

```
3d,rolling,crowd,dodge,swipe,combo,jump,lane,dash,rush,arcade,casual,hyper,reflex,stack,obstacle
```


### Description — 2,235자 / 4,000

```
Five lanes, one choice. Save your balls for the next row or smash an orange cube to charge Fever faster? Swipe sideways to move one lane, flick up to jump and down to dive. If a numbered cube ends your run, compare how many balls you needed with how many you had, then try another route.

KEEP ONE BALL
Pick up balls to grow your tail. Normally, you need more balls than the number on a cube. Smashing it costs that many balls. With nine balls, an eight leaves you one. A nine ends your run.

PLAN YOUR EXIT
Green cubes fill one segment of the Fever gauge, yellow two and orange five. Fill all 12 to start Fever. Hit a row to clear it and get up to two balls back per cube, until you have 56 balls. When the end warning appears, pick a cube you can afford once Fever ends.

Jump yellow hurdles and stay low under pink bars. In normal play, iron cubes and active lasers are deadly. Other bars take 45% of your balls, rounded up, with a minimum loss of four. Run out and it’s over.

CHASE A RECORD
Keep your combo going as the stages change. Every five consecutive breaks add 0.5 to your score multiplier, up to x3.0 at 20. Three seconds without a break resets the combo.
Choose a nickname of 1 to 16 characters and aim for the global top 50. Your best score without power-ups or revives is tracked separately on this device.

CHOOSE WHAT TO SPEND
Earn coins or gems from three daily missions. A seven-day login streak resets if you miss a day.
Choose from 14 ball skins — Classic, Mint, Lime, Coral, Gold, Ruby, Galaxy, Rainbow, Beach Ball, Basketball, 8-Ball, Watermelon, Eyeball, Disco Ball. Start with Classic for free and pick the others at fixed prices in coins or gems.
Head Start adds eight balls at the start (200 coins).
Coin Magnet collects coins throughout the run (250 coins).
Shield blocks one deadly hit (300 coins).
Spend gems to revive up to three times per run. Each revive costs more. Skip it to start a fresh run for free.

Free to play. Optional consumable purchases include 5,000 coins, 30,000 coins, 50 gems and 200 gems. No subscriptions.
An internet connection is required to load the game, access the leaderboard and use in-game currency. Available in English, Korean, Japanese and Traditional Chinese (Taiwan).
```

### What's New — 103자 / 4,000

```
First release. Charge Fever across five lanes and beat your personal best without power-ups or revives.
```

## Google Play

### 앱 이름 — 24자 / 30

```
Balldozer: Neon Cube Run
```

> Apple 과 **일부러 다르다.** Play 는 부분문자열 매칭이라 `Balldozer` 안의 `ball` 이 이미 잡히므로 `Ball` 반복은 스팸 신호만 되고 얻는 게 없다. 그 자리를 `Cube` 로 바꿔 핵심 명사를 하나 더 색인시킨다. Apple 은 `Balldozer` 을 통짜 한 토큰으로 색인하므로 `Ball` 을 남기는 편이 유리하다.

### 간단한 설명 — 69자 / 80

```
Five lanes. Spend balls to start Fever or save them for the next row.
```

### 자세한 설명 — 2,235자 / 4,000

```
Five lanes, one choice. Save your balls for the next row or smash an orange cube to charge Fever faster? Swipe sideways to move one lane, flick up to jump and down to dive. If a numbered cube ends your run, compare how many balls you needed with how many you had, then try another route.

KEEP ONE BALL
Pick up balls to grow your tail. Normally, you need more balls than the number on a cube. Smashing it costs that many balls. With nine balls, an eight leaves you one. A nine ends your run.

PLAN YOUR EXIT
Green cubes fill one segment of the Fever gauge, yellow two and orange five. Fill all 12 to start Fever. Hit a row to clear it and get up to two balls back per cube, until you have 56 balls. When the end warning appears, pick a cube you can afford once Fever ends.

Jump yellow hurdles and stay low under pink bars. In normal play, iron cubes and active lasers are deadly. Other bars take 45% of your balls, rounded up, with a minimum loss of four. Run out and it’s over.

CHASE A RECORD
Keep your combo going as the stages change. Every five consecutive breaks add 0.5 to your score multiplier, up to x3.0 at 20. Three seconds without a break resets the combo.
Choose a nickname of 1 to 16 characters and aim for the global top 50. Your best score without power-ups or revives is tracked separately on this device.

CHOOSE WHAT TO SPEND
Earn coins or gems from three daily missions. A seven-day login streak resets if you miss a day.
Choose from 14 ball skins — Classic, Mint, Lime, Coral, Gold, Ruby, Galaxy, Rainbow, Beach Ball, Basketball, 8-Ball, Watermelon, Eyeball, Disco Ball. Start with Classic for free and pick the others at fixed prices in coins or gems.
Head Start adds eight balls at the start (200 coins).
Coin Magnet collects coins throughout the run (250 coins).
Shield blocks one deadly hit (300 coins).
Spend gems to revive up to three times per run. Each revive costs more. Skip it to start a fresh run for free.

Free to play. Optional consumable purchases include 5,000 coins, 30,000 coins, 50 gems and 200 gems. No subscriptions.
An internet connection is required to load the game, access the leaderboard and use in-game currency. Available in English, Korean, Japanese and Traditional Chinese (Taiwan).
```

---

# 🇯🇵 日本語 (ja)

## Apple App Store

### Name — 21자 / 30

```
Balldozer：ボール転がしアクション
```

### Subtitle — 16자 / 30

```
ボールを残す？フィーバーを狙う？
```

### Promotional Text — 67자 / 170

```
手持ちは9個。8のキューブを壊せば残りは1個。でも、その一撃でフィーバーに入れば次の列でボールを取り戻せます。どのレーンを選びますか？
```

### Keywords — 97자 / 100 (공백 0개, 19토큰)

```
玉転がし,ひまつぶし,カジュアル,エンドレス,ランナー,反射神経,ハイスコア,ランキング,コンボ,障害物,避ける,ネオン,爽快,シンプル,やりこみ,ミッション,デイリー,着せ替え,スコアアタック
```

### Description — 1,144자 / 4,000

```
5つのレーンで、次の列に備えてボールを残す？ それともオレンジのキューブを壊してフィーバーを早める？ 左右にスワイプして1レーンずつ移動。上にフリックしてジャンプし、下にフリックして急降下。数字のキューブで行き詰まったら、必要なボールの数と持っていた数を見比べて、別のルートで再挑戦しましょう。

あと1個が勝負の分かれ目
拾ったボールは後ろにつながります。通常は手持ちの数がキューブの数字を上回ると壊せます。使うのは数字と同じ数のボール。9個あれば8を壊して1個残りますが、9にぶつかるとそこで終了です。

フィーバーの出口を見極めよう
緑なら1目盛り、黄色なら2目盛り、オレンジなら5目盛り。ゲージが12目盛りたまるとフィーバーに突入！ キューブを一列まとめて壊し、1個につき最大2個のボールを取り戻せます。このボーナスで増えるのは手持ちが56個になるまで。終了の合図が出たら、次に壊せる数字を探しましょう。

黄色いハードルはジャンプで越え、ピンクのバーは下を通ります。通常は鉄のキューブや点灯中のレーザーに触れると終了。それ以外のバーに当たるとボールの45%（端数切り上げ、最低4個）を失い、残りがゼロになると終了です。

ステージを越えて記録に挑戦
5コンボごとに得点倍率が0.5ずつ上がり、20コンボで最大のx3.0に。3秒間キューブを壊さないとコンボが途切れます。
ニックネームは1～16文字。世界トップ50を目指しましょう。パワーアップも復活も使わずに出した最高得点は、この端末に別途記録されます。

集めて選ぶ楽しみ
毎日3つのミッションでコインやジェムを獲得。7日間のログインボーナスは、1日休むと初日からやり直しです。
ボールスキン14種はクラシック、ミント、ライム、コーラル、ゴールド、ルビー、銀河、レインボー、ビーチボール、バスケットボール、エイトボール、スイカ、目玉、ミラーボール。最初のスキンは無料で、ほかはコインやジェムで好きなものを表示価格で購入できます。
球数アップ（200コイン）でボールを8個追加してスタート。
コイン磁石（250コイン）はそのプレイ中にコインを自動で集めます。
シールド（300コイン）は致命的な衝突を1回防ぎます。
ジェムで1プレイにつき最大3回復活でき、必要な数は毎回増えます。復活せずに無料で最初からやり直すこともできます。

基本プレイ無料。アプリ内購入はコイン5,000枚、コイン30,000枚、ジェム50個、ジェム200個の消費型4種です。サブスクリプションはありません。
ゲームの読み込みやランキング、ゲーム内通貨の利用にはインターネット接続が必要です。英語、韓国語、日本語、中国語（繁体字・台湾）に対応しています。
```

### What's New — 53자 / 4,000

```
初回リリースです。5つのレーンでフィーバーを狙い、パワーアップも復活も使わずに自己ベストに挑戦しましょう。
```

## Google Play

### 앱 이름 — 20자 / 30

```
Balldozer：ボール転がし3Dラン
```

### 간단한 설명 — 53자 / 80

```
5つのレーンを駆け抜けよう。ボールを温存するか、オレンジのキューブを壊してフィーバーを狙うかはあなた次第。
```

### 자세한 설명 — 1,144자 / 4,000

```
5つのレーンで、次の列に備えてボールを残す？ それともオレンジのキューブを壊してフィーバーを早める？ 左右にスワイプして1レーンずつ移動。上にフリックしてジャンプし、下にフリックして急降下。数字のキューブで行き詰まったら、必要なボールの数と持っていた数を見比べて、別のルートで再挑戦しましょう。

あと1個が勝負の分かれ目
拾ったボールは後ろにつながります。通常は手持ちの数がキューブの数字を上回ると壊せます。使うのは数字と同じ数のボール。9個あれば8を壊して1個残りますが、9にぶつかるとそこで終了です。

フィーバーの出口を見極めよう
緑なら1目盛り、黄色なら2目盛り、オレンジなら5目盛り。ゲージが12目盛りたまるとフィーバーに突入！ キューブを一列まとめて壊し、1個につき最大2個のボールを取り戻せます。このボーナスで増えるのは手持ちが56個になるまで。終了の合図が出たら、次に壊せる数字を探しましょう。

黄色いハードルはジャンプで越え、ピンクのバーは下を通ります。通常は鉄のキューブや点灯中のレーザーに触れると終了。それ以外のバーに当たるとボールの45%（端数切り上げ、最低4個）を失い、残りがゼロになると終了です。

ステージを越えて記録に挑戦
5コンボごとに得点倍率が0.5ずつ上がり、20コンボで最大のx3.0に。3秒間キューブを壊さないとコンボが途切れます。
ニックネームは1～16文字。世界トップ50を目指しましょう。パワーアップも復活も使わずに出した最高得点は、この端末に別途記録されます。

集めて選ぶ楽しみ
毎日3つのミッションでコインやジェムを獲得。7日間のログインボーナスは、1日休むと初日からやり直しです。
ボールスキン14種はクラシック、ミント、ライム、コーラル、ゴールド、ルビー、銀河、レインボー、ビーチボール、バスケットボール、エイトボール、スイカ、目玉、ミラーボール。最初のスキンは無料で、ほかはコインやジェムで好きなものを表示価格で購入できます。
球数アップ（200コイン）でボールを8個追加してスタート。
コイン磁石（250コイン）はそのプレイ中にコインを自動で集めます。
シールド（300コイン）は致命的な衝突を1回防ぎます。
ジェムで1プレイにつき最大3回復活でき、必要な数は毎回増えます。復活せずに無料で最初からやり直すこともできます。

基本プレイ無料。アプリ内購入はコイン5,000枚、コイン30,000枚、ジェム50個、ジェム200個の消費型4種です。サブスクリプションはありません。
ゲームの読み込みやランキング、ゲーム内通貨の利用にはインターネット接続が必要です。英語、韓国語、日本語、中国語（繁体字・台湾）に対応しています。
```

---

# 🇹🇼🇭🇰 繁體中文 (zh-Hant · 台灣/香港 공용)

> **이름의 `霓虹方塊跑酷` 부분은 `霓虹滾球跑酷` 에서 바꾼 것이다.** `滾球` 는 대만·홍콩에서
> ① 페탕크/보체 정식 종목명이고 ② `滾球盤` = 스포츠 라이브 베팅 용어다. 4+ 게임 이름에
> 넣을 말이 아니다. `方塊`(큐브)는 게임에 실제로 나오고 현지 캐주얼 유저가 검색하는 말이다.
> 글자수는 그대로 16자. **대만·홍콩 화자에게 1회 확인은 여전히 필요하다.**

## Apple App Store

### Name — 16자 / 30

```
Balldozer 霓虹方塊跑酷
```

### Subtitle — 14자 / 30

```
留球還是衝狂熱？滑一下換跑道
```

### Promotional Text — 57자 / 170

```
手上有 9 顆球，撞碎數字 8 就只剩 1 顆。要是這一撞剛好進入狂熱，下一排就有機會把球補回來。你會選哪條跑道？
```

### Keywords — 96자 / 100 (공백 0개, 28토큰)

```
休閒,小遊戲,手遊,街機,無盡,閃避,反應,極速,賽道,跳躍,衝刺,排名,道具,造型,挑戰,上癮,打發時間,球,速度,紀錄,3D,runner,endless,反射神經,放鬆,彈跳,躲避,單手
```

### Description — 849자 / 4,000

```
5 條跑道，你要留球闖下一排，還是撞碎橘色方塊，早一步進入狂熱？左右滑動一次換一條跑道，上滑跳躍，下滑快速落地。如果撞上數字方塊而出局，看看需要幾顆球、手上有幾顆，再換條路試試。

多一顆球就能過
撿到的球會在身後排成一長串。平常要比方塊上的數字多才撞得碎，撞碎後會扣掉相同數量的球。手上有 9 顆球，撞碎 8 還剩 1 顆，撞上 9 就出局。

狂熱快結束時，先看下一排
綠色方塊充 1 格、黃色充 2 格、橘色充 5 格，集滿 12 格就進入狂熱。撞碎整排方塊，每個方塊最多補回 2 顆球，靠這項獎勵最多補到 56 顆。看到即將結束的提示，趕快找出下一個能撞碎的數字。

跳過黃色跨欄，從粉紅色橫桿下方穿過。一般狀態下，撞上鐵方塊或碰到亮起的紅色光束就出局。撞到其他橫桿會損失 45% 的球（無條件進位，至少扣 4 顆），球用完就出局。

一路闖關，刷新紀錄
每連擊 5 次，得分倍率就增加 0.5，連擊 20 次達到上限 x3.0。連續 3 秒沒撞碎方塊，連擊就會中斷。
取個 1 至 16 個字的暱稱，挑戰全球前 50 名。不用強化道具也不復活的最高分，會另外保存在這台裝置上。

自己挑選獎勵
每天有 3 個任務，完成就能獲得金幣或寶石。連續登入 7 天可領取獎勵，中斷一天就從第一天重新開始。
14 種球體造型包括經典、薄荷、萊姆、珊瑚、黃金、紅寶石、銀河、彩虹、海灘球、籃球、8 號球、西瓜、眼球、迪斯可球。初始造型免費，其他造型可用金幣或寶石按固定價格選購。
起跑加成（200 金幣）讓你開局多 8 顆球。
金幣磁鐵（250 金幣）整局自動收集金幣。
護盾（300 金幣）能抵擋一次致命撞擊。
每局最多可用寶石復活 3 次，每次需要的寶石都會增加。也可以跳過復活，免費重玩一局。

基本遊玩免費。可選購的消耗型商品有 5,000 金幣、30,000 金幣、50 寶石和 200 寶石，沒有訂閱制。
載入遊戲、使用排行榜或遊戲貨幣時都需要連線。支援英文、韓文、日文和繁體中文（台灣）。
```

### What's New — 41자 / 4,000

```
首次推出。穿梭在 5 條跑道間，衝進狂熱，不靠強化道具和復活也能挑戰自己的最高分。
```

## Google Play

### 앱 이름 — 16자 / 30

```
Balldozer 霓虹方塊跑酷
```

### 간단한 설명 — 32자 / 80

```
在 5 條跑道間滑動換道，留球闖下一排，或撞碎橘色方塊衝進狂熱！
```

### 자세한 설명 — 849자 / 4,000

```
5 條跑道，你要留球闖下一排，還是撞碎橘色方塊，早一步進入狂熱？左右滑動一次換一條跑道，上滑跳躍，下滑快速落地。如果撞上數字方塊而出局，看看需要幾顆球、手上有幾顆，再換條路試試。

多一顆球就能過
撿到的球會在身後排成一長串。平常要比方塊上的數字多才撞得碎，撞碎後會扣掉相同數量的球。手上有 9 顆球，撞碎 8 還剩 1 顆，撞上 9 就出局。

狂熱快結束時，先看下一排
綠色方塊充 1 格、黃色充 2 格、橘色充 5 格，集滿 12 格就進入狂熱。撞碎整排方塊，每個方塊最多補回 2 顆球，靠這項獎勵最多補到 56 顆。看到即將結束的提示，趕快找出下一個能撞碎的數字。

跳過黃色跨欄，從粉紅色橫桿下方穿過。一般狀態下，撞上鐵方塊或碰到亮起的紅色光束就出局。撞到其他橫桿會損失 45% 的球（無條件進位，至少扣 4 顆），球用完就出局。

一路闖關，刷新紀錄
每連擊 5 次，得分倍率就增加 0.5，連擊 20 次達到上限 x3.0。連續 3 秒沒撞碎方塊，連擊就會中斷。
取個 1 至 16 個字的暱稱，挑戰全球前 50 名。不用強化道具也不復活的最高分，會另外保存在這台裝置上。

自己挑選獎勵
每天有 3 個任務，完成就能獲得金幣或寶石。連續登入 7 天可領取獎勵，中斷一天就從第一天重新開始。
14 種球體造型包括經典、薄荷、萊姆、珊瑚、黃金、紅寶石、銀河、彩虹、海灘球、籃球、8 號球、西瓜、眼球、迪斯可球。初始造型免費，其他造型可用金幣或寶石按固定價格選購。
起跑加成（200 金幣）讓你開局多 8 顆球。
金幣磁鐵（250 金幣）整局自動收集金幣。
護盾（300 金幣）能抵擋一次致命撞擊。
每局最多可用寶石復活 3 次，每次需要的寶石都會增加。也可以跳過復活，免費重玩一局。

基本遊玩免費。可選購的消耗型商品有 5,000 金幣、30,000 金幣、50 寶石和 200 寶石，沒有訂閱制。
載入遊戲、使用排行榜或遊戲貨幣時都需要連線。支援英文、韓文、日文和繁體中文（台灣）。
```

---

# 로케일 매핑

| 이 문서 | App Store Connect 로케일 | Google Play 언어 | Apps in Toss |
|---|---|---|---|
| 한국어 | Korean (ko) | 한국어 (ko-KR) | ✅ 사용 |
| English | English (U.S.) — **기본 로케일** | English (United States) (en-US) | — |
| 日本語 | Japanese (ja) | 日本語 (ja-JP) | — |
| 繁體中文 | **Chinese (Traditional)** + **Chinese (Hong Kong)** — 같은 텍스트를 두 로케일에 각각 업로드 | **繁體中文（台灣) zh-TW** + **繁體中文（香港) zh-HK** — 같은 텍스트를 두 언어에 각각 업로드 | — |

- 繁體 문구는 대만/홍콩 분기 어휘(雷射↔激光, 轉蛋↔扭蛋, 網路↔網絡)를 전부 피해 **한 벌로 양 지역에 그대로 넣을 수 있게** 썼다. 나중에 지역을 분리하고 싶어지면 zh-HK 만 따로 손보면 된다.
- 简体中文 로케일은 이번 범위 밖이다. 이 문서를 그대로 简体 로 변환해 올리지 말 것(어휘가 다르다).
- 앱 이름이 로케일별로 다를 때 Apple 은 **기본 로케일(en-US)** 이름이 미지원 언어권에 노출된다.

# 이름이 확정되면 바꿔야 하는 자리 (체크리스트)

본문 카피는 어디에서도 이름의 뜻에 기대지 않는다. 아래 **9곳만** 교체하면 끝난다.

- [ ] `ko` Apple Name — `Balldozer: 볼 굴리기 러너`
- [ ] `ko` Play 앱 이름 — `Balldozer: 볼 굴리기 러너`
- [ ] `en` Apple Name — `Balldozer: Neon Ball Run`
- [ ] `en` Play 앱 이름 — `Balldozer: Neon Cube Run` (Apple 과 일부러 다름 — 위 주석 참고)
- [ ] `ja` Apple Name — `Balldozer：ボール転がしアクション` (전각 콜론 유지)
- [ ] `ja` Play 앱 이름 — `Balldozer：ボール転がし3Dラン`
- [ ] `zh-Hant` Apple Name — `Balldozer 霓虹方塊跑酷` (zh-TW/zh-HK 두 로케일 모두)
- [ ] `zh-Hant` Play 앱 이름 — `Balldozer 霓虹方塊跑酷` (zh-TW/zh-HK 두 언어 모두)
- [ ] `ko` Toss 앱 이름 — `볼도저` → 변경 시 `granite.config.ts` 의 `displayName` 도 **같이** 바꿔야 한다

이름 교체 시 같이 확인할 것:

- [ ] Apple **Keywords 재계산** — Name/Subtitle 에 들어간 단어는 키워드에서 빼야 한다. 새 이름에 이미 있는 토큰이 키워드에 남아 있지 않은지 확인(en 은 여유 4자, ko 4자, ja 3자, zh 4자밖에 없다).
- [ ] `en` Apple Subtitle 은 28/30 이라 여유가 2자뿐이다. 이름이 바뀌어 Subtitle 로 키워드를 옮겨야 하면 재작성 필요.

# 밸런싱과 설정 변경 시 확인

공통 사실 표와 각 언어의 두 스토어 본문, 한국어 토스 초안을 함께 확인한다. 광고 설정이나 상품 연결이 바뀌면 노출 여부와 스토어 고지 사항도 다시 검토한다. 서버 설정에 따라 달라지는 부활 비용과 미션 풀 크기는 고정하지 않는다.
