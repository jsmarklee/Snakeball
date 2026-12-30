# 스토어 스크린샷

## 12월 30일 22시 · Google Play 교체

실서비스와 일치한 웹 원본의 Chromium 휴대전화 캡처 1080×1920, en·ko·ja·zh-Hant 각 5장. 최초 결과 대기 시간 초과 후 추출 시간 확대와 재현용 시드 52를 적용했다. 실기기 사진이 아니다. 플레이 2장, 실패 장면, 스킨 상점, 홈 순으로 BD51 각 01~05 첨부 순서 검증 후 언어별 저장, 검토 단계에서 Ready to send for review 확인. 기존 보관함 원본은 보존. docs/private/play51/listing 및 실행 근거 보존, 임시 업로드 링크 20개 제거.


## 12월 30일 21시 · Apple 교체 완료

미디어 관리자에서 영어·한국어·일본어·번체 각 2규격을 확인하고 아래 40장으로 교체했다. 각 5장을 먼저 올리고 처리·순서를 확인한 뒤 RC36 연결만 해제했다. 보관함 원본은 그대로다. 버전 재진입 후 8세트 모두 BD48-M 또는 BD48-L과 언어별 번호 01~05 일치. 업로드용 임시 하드링크 40개 제거와 원본 보존 확인. Google Play는 변경 없음.

## 12월 30일 저녁 · 스킨·코인·결과 변경 후 촬영

[새 40장 비교](private/finish46/listing/preview.jpg). Apple용 4개 언어 2규격을 각각 직접 렌더했다. 격리 Chromium에서 튜토리얼 완료 상태로 시작해 좌측 이동·점프·충돌·부활 거절·홈·상점 순으로 촬영했다. 인앱 심사용은 별도 아이폰 실기기 화면이다. Apple 미디어 관리자가 버전 페이지로 복귀해 일반 상품 페이지는 RC36을 유지했다. 다음에 Apple 양쪽 규격을 교체할 것.

## 12월 30일 · 양쪽 콘솔 초안 저장 완료

[전체 비교](store/out/rc36/preview.jpg) · [iPhone 1320×2868](store/out/rc36/appstore-6.9) · [iPhone 1206×2622](store/out/rc36/apple-medium) · [Android](store/out/rc36/play-phone). 각 규격에 en, ko, ja, zh-Hant 5장씩. 기존 파일과 분리했다. [언어별 문구와 화면 묶음](store/out/rc36/Balldozer-locales.zip) 촬영 원본은 d9bd3aa75ad1…이며 Playwright Chromium에서 외부 요청 없이 정상 시작 후 좌측·점프·실패·홈·상점 순으로 캡처했다. 화면 순번은 주행, 점프, 실패 이유와 재시도, 스킨, 홈이다. 8개 결과에 현지화된 원인이 있고 iPhone 영어판은 허들, 나머지는 숫자 큐브였다. 중형은 큰 화면을 축소했다. 실기기 촬영 및 결제 심사 전용 이미지는 아니다. 17시 기존 보관함 원본은 남기고 각 등록정보의 연결을 새 이미지로 교체했다. 두 스토어 모두 01~05 순서를 확인했다.


## 2026-12-29 · 이전 등록 세트

[미리보기](store/out/current/preview.jpg) · [Apple 등록본](store/out/current/apple-medium) · [Play 등록본](store/out/current/play-phone). 로컬 산출물은 gitignore 대상이다. 언어별 주행, 점프, 결과 복기, 스킨, 홈 순으로 각각 다섯 장이다. 영어·한국어·일본어·대만 번체만 등록했다.

[캡처 도구](../tools/capture-store-current.mjs)는 공유 heavy 잠금 안에서 Playwright와 Chromium으로 실행한다. 현행 게임 원본, 외부 요청 차단, 고정 해시 Three.js, 저장 언어와 정상 입력을 썼다. 실기기 촬영은 아니다. 미리보기의 Apple 원본은 1320×2868이며 현재 콘솔 중형 슬롯용으로 sips -z 2622 1206으로 축소한 PNG 20장을 등록했다. Play는 1080×1920 PNG 20장, 기존 언어별 1024×500 배너와 앱 아이콘의 512px 축소본을 등록했다. 미디어 관리자에서 대형·상속 슬롯은 별도 확인이 필요하다.

## 이전 세트 · 신규 등록에 재사용하지 않음

한국어 · English · 日本語 · 繁體中文 4개 언어, App Store 6.9" + Google Play 2개 규격.
**총 40장** = 4 언어 × 2 규격 × 5 프레임.

```bash
node tools/make-store-screenshots.mjs docs/store/frames docs/store/out
python3 tools/store_feature_graphic.py docs/store/frames docs/store/out
```

| | |
|---|---|
| 원본 프레임 | `docs/store/frames/FRAME-{1..5}-*.png` (1320×2868, 커밋됨) |
| 생성 결과 | `docs/store/out/<규격>/<언어>/01..05.png` (gitignore — 위 명령으로 재생성) |
| Play 그래픽 이미지 | `docs/store/out/play-feature-graphic/<언어>.png` (1024×500) |
| 합성기 | [tools/store_screenshots.py](../tools/store_screenshots.py) (카피·순서·레이아웃이 전부 여기 있다) |
| 그래픽 이미지 | [tools/store_feature_graphic.py](../tools/store_feature_graphic.py) |

**iPad 는 필요 없다.** `Mobile/iOS/project.yml` 의 `TARGETED_DEVICE_FAMILY: "1"` — iPhone 전용
빌드라 App Store 가 iPad 스크린샷을 요구하지 않는다. 6.9" 한 세트로 6.5"·6.1" 까지 자동 대체된다.

## 언어 코드 ↔ 스토어 로케일

번체 중국어는 **대만과 홍콩이 서로 다른 로케일**이다. 한 세트를 양쪽에 올려도 되지만,
업로드는 두 번 해야 한다.

| 우리 폴더 | App Store Connect | Google Play |
|---|---|---|
| `ko` | 한국어 | 한국어 |
| `en` | English (U.S.) — 기본 | English (United States) — 기본 |
| `ja` | 일본어 | 日本語 |
| `zh-Hant` | 중국어(번체) = **대만** / 중국어(홍콩) | 中文(繁體) 台灣 / 中文(香港) |

간체(중국 본토)는 없다. 중국 본토 App Store 는 별도 ICP 비안이 필요해 이번 출시 대상이 아니다.

## 규격

| 규격 | 크기 | 쓰는 곳 |
|---|---|---|
| `appstore-6.9` | 1320×2868 | App Store 6.9"(iPhone 17 Pro Max 등). 이 한 세트로 6.5"·6.1" 까지 자동 대체된다 |
| `play-phone` | 1080×1920 | Google Play 휴대전화. Play 의 9:16 비율 요건에 맞춘 것 |
| `play-feature-graphic` | 1024×500 | Google Play **필수**. 없으면 등록 자체가 안 된다. App Store 에는 대응 필드 없음 |

## 프레임 5장 (순서 = 스토어 노출 순서)

순서는 파일명이 아니라 `store_screenshots.py` 의 `ORDER` 가 정한다.

| # | 키 | 화면 | 노리는 것 |
|---|---|---|---|
| 1 | `hero` | 게임플레이 — 34볼 민트 행렬, 12콤보 | 3초 안에 "무슨 게임인지" |
| 2 | `mega` | 게임플레이 — 62볼 골드 행렬, 23콤보 x3.0 | 성장의 보상 |
| 3 | `shop` | 스킨 상점 | 수집 요소 |
| 4 | `rank` | 전 세계 리더보드 | 경쟁 동기 |
| 5 | `menu` | 홈 | 브랜드·진입 |

**게임 UI 는 영어 전용이다**(i18n 은 출시 후 과제 — `LAUNCH.md`). 현지화는 캡션 오버레이로만
한다. 앱 화면 자체를 조작하지 않으므로 App Store 심사 지침 2.3.3 을 위반하지 않는다.

캡션에는 **앱 이름이 들어가지 않는다.** 확정 표기와 콘솔별 체크 항목은 [스토어 콘솔 제출 확인](STORE_SUBMISSION.md)에 있다.

## 프레임을 다시 찍어야 한다면

게임플레이 프레임은 그냥 플레이해서 찍을 수 없다 — 34볼·62볼·23콤보 상태를 손으로 만들려면
운이 좋아야 한다. **임시 스크린샷 하니스**를 쓴다. 레포에는 절대 커밋하지 않는다.

1. `index.html` 을 스크래치 폴더로 복사하고, **두 번째** `</script>` 바로 앞에 폴링 스니펫을 넣는다.
   게임 모듈 스코프 안에서 `eval` 하므로 `ballCount` / `score` / `combo` 같은 module-level `let`
   에 그대로 접근된다. 재빌드 없이 `scene.txt` 만 바꿔 장면을 갈아끼울 수 있다.

   ```js
   (async function pollScene(){let last='';for(;;){try{
     const t=await(await fetch('/scene.txt?_='+Date.now())).text();
     if(t!==last){last=t;try{eval(t)}catch(e){console.error('[shot]',e)}}
   }catch(e){} await new Promise(r=>setTimeout(r,500));}})();
   ```

2. 그 폴더를 `python3 -m http.server 8811` 로 띄운다.
3. `Mobile/iOS/Snakeball/ContentView.swift` 의 URL 을 `http://localhost:8811/index.html` 로
   **임시** 변경한다. (`Info.plist` 의 `NSAllowsArbitraryLoadsInWebContent` 덕에 http 가 뜬다.)
4. iPhone 17 Pro Max 시뮬레이터(440×956pt)로 빌드·설치한다 → `xcrun simctl io <udid> screenshot`
   가 **정확히 1320×2868** 을 뱉는다. 브라우저 프리뷰는 800px 로 잘리므로 못 쓴다.
5. 장면 예시 — `scene.txt` 에 쓰면 0.5초 안에 반영된다:

   ```js
   startGame();
   setTimeout(() => {
       checkCollisions = () => {};            // 촬영 중 죽지 않게
       window.__shotTimer = setInterval(() => {  // 매 프레임 다시 박는다(감쇠 방지)
           ballCount = 34; score = 1480; combo = 12; comboTimer = 3;
           comboDisplay().style.display = 'block';   // 기본이 display:none 이다
       }, 60);
   }, 1800);
   ```

6. **끝나면 `git checkout Mobile/iOS/Snakeball/ContentView.swift`** 로 URL 을 되돌리고 서버를 내린다.
   되돌리지 않으면 로컬호스트를 가리키는 앱이 스토어로 나간다.

## 남은 것 (오너)

- [ ] App Store Connect 에 4개 로케일 업로드 (`appstore-6.9/`)
- [ ] Play Console 에 4개 로케일 업로드 (`play-phone/`) — 번체는 대만·홍콩 각각
- [ ] [4개 언어 설명문](store-listing.md)을 콘솔에 옮기고 [제출 설문](STORE_SUBMISSION.md)을 확인
