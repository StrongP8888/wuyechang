// 驚嚇畫面：抓到人的那一瞬間，整個大螢幕閃過去的那張臉。
// 就是那隻怪物本人的大頭照——用實驗台對著遊戲裡的模型拍的（tools/lab-portrait.js、tools/portraits.json），再用 tools/portraits.py 把四邊收成黑的，存在 assets/scare/。換了怪物的長相要重拍。
// face：《噤聲》的聽者｜mask：《鬼抓人》戴面具的｜g-<種類>：《送煞》的六種鬼
// zed：《末班車》的感染者｜mq：《別眨眼》的假人｜corpse：《守靈》的往生者｜crawl：《坑底》的東西｜slasher：《活口》套麻布袋的｜host：《內鬼》的宿主
const NAMES = ['face', 'mask', 'g-water', 'g-hungry', 'g-mosin', 'g-paper', 'g-lonely', 'g-fierce', 'zed', 'mq', 'corpse', 'crawl', 'slasher', 'host'], url = n => new URL(`../assets/scare/${n}.jpg`, import.meta.url).href;
export const FACES = Object.fromEntries(NAMES.map(n => [n, `<img alt="" src="${url(n)}">`]));
// 開機時先把圖抓好，第一次嚇人才不會慢半拍
export function preloadFaces() { return NAMES.map(n => { const i = new Image(); i.decoding = 'async'; i.src = url(n); return i; }); }
