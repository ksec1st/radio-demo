# NID RADIO STEP 02 - Firebase room MVP

## Firebase Consoleで先に設定
1. Authentication → Sign-in method → Anonymous を有効化
2. Firestore Databaseを作成（ロケーションは asia-northeast1 推奨）
3. Firestore → Rules に同梱の firestore.rules を貼り付けて公開
4. GitHub Pagesへこのフォルダの中身をリポジトリのルートとしてアップロード

## 実装済み
- Firebase Web SDK接続
- 匿名認証
- Firestoreでルーム作成（8文字ID）
- ルームIDで参加
- メンバー一覧リアルタイム表示

## 未実装・注意
- 音声通信/PTT、退出処理、管理画面、レート制限は未実装
- パスワード欄は現在未対応。空欄で使用してください。安全なパスワード認証はサーバー側処理を含めて次段階で追加します。
- 匿名認証UIDはブラウザのサイトデータ削除等で変わる場合があります。
- Web APIキーは公開クライアント設定値ですが、Google Cloud ConsoleでHTTPリファラー制限/API制限を設定し、Firestore Security Rulesを必ず適用してください。
