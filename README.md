# Google Analytics MCP Server

Google Analytics 4 (GA4) のデータを MCP (Model Context Protocol) 経由で取得するサーバーです。Claude Desktop などの MCP クライアントから GA4 のレポートデータを参照できます。

## セットアップ

### 1. GCP アカウントの作成

1. [Google Cloud Console](https://console.cloud.google.com/) にアクセス
2. Google アカウントでログイン（持っていない場合は作成）
3. 利用規約に同意して GCP を有効化

### 2. GCP プロジェクトの作成

1. Google Cloud Console 上部の **プロジェクト選択** をクリック
2. **新しいプロジェクト** をクリック
3. プロジェクト名を入力（例: `google-analytics-mcp`）して **作成** をクリック
4. 作成したプロジェクトが選択されていることを確認

### 3. API の有効化

以下の 2 つの API を有効化します。

1. Google Cloud Console の **APIとサービス > ライブラリ** に移動
2. **Google Analytics Data API** を検索して **有効にする** をクリック
3. **Google Analytics Admin API** を検索して **有効にする** をクリック

### 4. サービスアカウントの作成

1. Google Cloud Console の **IAMと管理 > サービスアカウント** に移動
2. **サービスアカウントを作成** をクリック
3. サービスアカウント名を入力（例: `ga-mcp`）して **作成して続行** をクリック
4. ロールの付与はスキップして **完了** をクリック

### 5. クレデンシャルのダウンロードと配置

1. 作成したサービスアカウントの **メールアドレス** をクリック
2. **鍵** タブに移動
3. **鍵を追加 > 新しい鍵を作成** をクリック
4. **JSON** を選択して **作成** をクリック
5. ダウンロードした JSON ファイルをプロジェクトルートに `credential.json` として配置

```
google-analytics-mcp/
├── credential.json  ← ここに配置
├── package.json
└── src/
```

> **注意:** `credential.json` には秘密鍵が含まれます。Git にコミットしないよう `.gitignore` に追加してください。

### 6. Google アナリティクスのプロパティにサービスアカウントの権限を追加

1. [Google アナリティクス](https://analytics.google.com/) にアクセス
2. 対象のプロパティを選択
3. **管理 > プロパティ > プロパティのアクセス管理** に移動
4. 右上の **+** ボタンをクリックして **ユーザーを追加** を選択
5. サービスアカウントのメールアドレス（例: `ga-mcp@your-project.iam.gserviceaccount.com`）を入力
6. 役割は **閲覧者** を選択して **追加** をクリック

### 7. 依存パッケージのインストール

```bash
npm install
```

### 8. Claude Desktop の設定

Claude Desktop の設定ファイルを編集して MCP サーバーを登録します。

**macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "google-analytics": {
      "command": "node",
      "args": ["/path/to/google-analytics-mcp/src/mcp-stdio.js"]
    }
  }
}
```

`/path/to/google-analytics-mcp/` は実際のプロジェクトパスに置き換えてください。

設定後、Claude Desktop を再起動すると MCP サーバーが利用可能になります。

## 利用可能なツール

| ツール名 | 説明 |
| --- | --- |
| `list_properties` | サービスアカウントがアクセス可能な GA4 プロパティの一覧を取得 |
| `get_overview` | 概要メトリクス（ユーザー数、セッション数、PV 数、エンゲージメント率など）を取得 |
| `get_top_pages` | ページビュー数の多い上位ページを取得 |
| `get_traffic_sources` | 流入元の内訳を取得 |
| `run_report` | ディメンションとメトリクスを指定したカスタムレポートを実行 |
