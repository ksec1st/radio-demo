# NID RADIO — STEP 03 WebRTC / PTT

GitHub Pages + Firebase Authentication / Cloud Firestore + WebRTCによる音声通話プロトタイプです。

## 反映方法
1. ZIPを展開します。
2. `js/radio.js` をGitHub Pages側の同じ場所へ上書きします。
3. `firestore.rules` の内容を Firebase Console → Firestore Database → Rules に貼り付けて「公開」します。
4. `radio.html` と `index.html` は今回変更していないため、既存のものをそのまま使用できます。
5. GitHub Pagesの反映後、2台以上の端末で同じルームに参加してテストします。

## Firebase設定
- AuthenticationでAnonymousログインを有効にしてください。
- Firestore Databaseを有効にしてください。
- 同梱の `firestore.rules` を適用してください。
- Firebase Web設定は `js/firebase.js` に設定済みです。

## 実装内容
- 匿名認証と既存ルームへの接続
- Firestoreで参加メンバーをリアルタイム表示
- WebRTCのP2P音声通信（メッシュ方式）
- PTTボタンを押している間だけマイク音声を送信
- Space / EnterキーでのPTT操作
- マイク・スピーカーのON/OFF
- ICE候補のFirestoreシグナリング
- 接続状態と権限エラーの表示
- セッションIDを使った古いシグナリング情報との衝突軽減

## テスト上の注意
- 最初は2台、次に3〜4台でテストしてください。メッシュ方式は参加人数が増えるほど端末・回線への負荷が大きくなります。
- STUNサーバーのみを設定しています。ネットワーク環境によっては接続できず、TURNサーバーが必要です。
- 音声を受信できない場合、ブラウザの自動再生制限により、画面を一度タップする必要がある場合があります。
- マイク利用にはHTTPSが必要です。GitHub PagesはHTTPSで配信してください。
- iPhoneの画面ロック中・バックグラウンドでの安定した動作は保証できません。まず画面を開いた状態でテストしてください。
- この段階は試作版です。複数人の同時送信を防ぐ発言権制御（フロア制御）、自動再接続、退出後の通話データ整理、TURN、ルーム管理機能は今後の改善項目です。

## セキュリティ
- Firestoreルールはルーム参加者本人によるメンバー更新と、通話参加者によるシグナリングを基本に制限しています。
- ルームIDは招待用の識別子であり、秘密情報やパスワードの代わりにはなりません。
- 本番公開前にFirebase Emulatorまたは実環境のテスト用プロジェクトで、許可・拒否の両方を確認してください。
- Firebase Web APIキーはクライアントに含まれる公開設定値ですが、Google Cloud ConsoleでHTTPリファラー制限/API制限を設定してください。
