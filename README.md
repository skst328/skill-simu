# skill-simu

自分用のスキルシミュレータ。まだ試作段階。

デザインの視認性は気にしていない。もっとド派手にしてもいいかも。

WASM化も検討の余地があるが、未着手。

## 使い方

```sh
cd app
pnpm install
pnpm dev
```

## データ

`app/data/` の防具・スキル・装飾品・護石のデータは、[Kiranico](https://mhxx.kiranico.com/) の掲載内容をもとに作成。

ゲームに存在する全ての防具は写せていないが、実用上困らないはず。

## ライセンス

コードは [MIT License](LICENSE) です。`app/data/` のデータはこのライセンスの対象外です。
