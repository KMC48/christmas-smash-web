/* クリスマス粉砕デモ ― 広告（Android版のみ。Unity Ads のインタースティシャル動画）
 *
 * 実戦モード・ステージモード・訓練モードのどれでも、2回遊ぶごとに、遊び終わった直後（結果の画面の前）に1本流す。
 *   1回の数え方：実戦モード＝60秒のデモ1回、ステージモード＝1ステージ（3コール）、訓練モード＝1回叫んで採点されたら1回
 *   モードをまたいで数える。アプリを起動するたびに数え直す。
 *   前の広告から AD.minGapMs たたないうちは流さない（訓練で数秒おきに広告が出ないように）。その場合は、次に遊び終わったときに流す。
 * 広告が無い・読めない・失敗・応答なし（AD.timeoutMs）でも、必ず結果の画面へ進む。
 * ネイティブの部品（UnityAdsBridge）があるときだけ動く：Android はあり、iOS・Web版は無いので広告は出ない。
 * Game ID は android/app/src/main/res/values/unity_ads.xml（空なら広告オフ）。
 * ブラウザでの確認用：URL に ?adtest=1 を付けると、本物の広告の代わりに2秒の仮の画面を出す。
 */
(function (root) {
  'use strict';
  const AD = { enabled: true, every: 2, minGapMs: 120000, timeoutMs: 120000 };
  const TEST = /[?&]adtest=1/.test(location.search);
  let sinceAd = 0, lastAt = null, busy = false;

  function bridge() {
    if (!AD.enabled) return null;
    if (TEST) return fakeBridge;
    const cap = root.Capacitor;
    const native = cap && cap.isNativePlatform && cap.isNativePlatform();
    if (!native || (cap.isPluginAvailable && !cap.isPluginAvailable('UnityAdsBridge'))) return null;
    return cap.Plugins && cap.Plugins.UnityAdsBridge;
  }
  const fakeBridge = {
    showInterstitial() {
      return new Promise((done) => {
        const d = document.createElement('div');
        d.id = 'ad-test';
        d.style.cssText = 'position:fixed;inset:0;z-index:99;display:grid;place-items:center;background:#000;color:#fff;font:700 22px sans-serif';
        d.textContent = '広告（テスト表示）';
        document.body.appendChild(d);
        setTimeout(() => { d.remove(); done({ shown: true, reason: 'test' }); }, 2000);
      });
    },
  };
  // 広告やその後の画面がアプリを覆っているあいだは進めない
  function whenVisible() {
    if (!document.hidden) return Promise.resolve();
    return new Promise((done) => {
      const on = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', on); done(); };
      document.addEventListener('visibilitychange', on);
    });
  }

  // 1回遊び終わったら呼ぶ。広告を流したら（流そうとしたら）、終わるまで待つ。流したかどうかを返す
  async function afterPlay() {
    sinceAd++;
    const ads = bridge();
    if (!ads || !ads.showInterstitial || busy) return false;
    if (sinceAd < AD.every) return false;
    if (lastAt != null && performance.now() - lastAt < AD.minGapMs) return false;
    busy = true;
    const Au = root.CSAudio;
    try {
      if (root.CSBgm) root.CSBgm.stop(0.1);
      if (root.CSJingle) root.CSJingle.pause(0.1);
      const r = await Promise.race([
        Promise.resolve().then(() => ads.showInterstitial()).catch(() => null),
        new Promise((done) => setTimeout(() => done({ shown: true, reason: 'timeout' }), AD.timeoutMs)),
      ]);
      if (r && r.shown) { lastAt = performance.now(); sinceAd = 0; }
      await whenVisible();
      if (Au && Au.ctx && Au.ctx.state !== 'running') { try { await Au.ctx.resume(); } catch (e) { /* 次の操作で戻る */ } }
      return !!(r && r.shown);
    } finally {
      busy = false;
    }
  }

  root.CSAds = { AD, afterPlay, get available() { return !!bridge(); }, get state() { return { sinceAd, lastAt, busy }; } };
})(window);
