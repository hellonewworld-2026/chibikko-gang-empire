# Blender 4.2 LTS × Google Colab 2.5D 大量アセット生成パイプライン

『ちびっこギャング帝国』の **全12施設・5系統帝国装飾・ティア別資源ノード・雪山/ガレキ/厚氷バリケード・資材・環境プロップ・6時代HQ（計37種）** を、Google Colab（T4/L4 GPU）上の Blender 4.2 LTS で一括レンダリングして透過PNG＋`manifest.json` 化するパイプラインです。

> **ハイブリッド制作方針**
> - **ナノバナナ（画像生成）**: 主人公6段階・仲間4種・敵4種・老若男女モブ6種・6時代HQジオラマ・タイトルキーアート（計28点）は既に `public/assets/sprites/` へ組み込み済みです。
> - **Blender × Google Colab**: 施設12種・5系統帝国装飾・資源ノード・障害物・資材・環境プロップ等の大量マップオブジェクトを、統一カメラ（俯角42° 平行投影）・PVCミニチュア玩具調マテリアル・透過背景で一括生成し、既存 `manifest.json` にシームレスにマージします。

## 構成ファイル
- `asset_spec.json`: 生成対象全37アセットのID・解像度・アンカー・カメラ倍率仕様
- `generate_map_objects.py`: Blender 4.2 LTS (`bpy`) ヘッドレス一括3D構築＆レンダリングスクリプト
- `chibikko_blender_colab.ipynb`: Google Colab 用ワンクリック実行ノートブック

## Google Colab での実行手順
1. Google Drive にアップロード済みの `chibikko_blender_colab.ipynb` を Google Colab で開く（または本リポジトリから Colab へインポート）。
2. メニューの **「ランタイム」→「ランタイムのタイプを変更」** で **T4 GPU**（または L4 / A100）を選択。
3. **「すべてのセルを実行」** をクリック：
   - Google Drive をマウント（出力先: `/content/drive/MyDrive/chibikko-gang-empire-assets/`）
   - Blender 4.2.3 LTS を自動セットアップ
   - GitHub（`hellonewworld-2026/chibikko-gang-empire`）から最新スクリプトを取得
   - 全37アセット（デフォルトではナノバナナ済みHQを除いた施設・装飾・資源・障害物・資材・環境31種、または `--include-hq` で全37種）を一括レンダリング
   - サムネイル一覧（コンタクトシート）をノートブック上に表示し、`chibikko-blender-sprites.zip` を Drive 保存＆ダウンロード
4. 生成された ZIP を本リポジトリの `public/assets/sprites/` へ展開し、`manifest_merged.json` を `public/assets/sprites/manifest.json` へ上書きすれば即座にゲーム画面へ反映されます。

## CLI オプション（Colab セル内でカスタマイズ可能）
```bash
# 全マップオブジェクト（施設・5系統装飾・資源・障害物・資材・環境 = 31種）を一括レンダリング
blender -b --python tools/blender-assets/generate_map_objects.py -- \
  --spec tools/blender-assets/asset_spec.json \
  --out /content/output_sprites \
  --merge-manifest public/assets/sprites/manifest.json \
  --samples 32

# 特定アセットのみ再レンダリング
blender -b --python tools/blender-assets/generate_map_objects.py -- \
  --spec tools/blender-assets/asset_spec.json \
  --out /content/output_sprites \
  --only facility_lemonade_stand,facility_pizza_stand,obstacle_ice_wall

# HQ 6時代も含めて全37種レンダリング
blender -b --python tools/blender-assets/generate_map_objects.py -- \
  --spec tools/blender-assets/asset_spec.json \
  --out /content/output_sprites \
  --include-hq
```
