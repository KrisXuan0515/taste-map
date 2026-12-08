/* 临时自检：三连按钮「再点一次取消」+ 命中率回退 + want/verdict 互斥 */
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = __dirname;

function El(tag) {
  const e = {
    tagName: tag, className: '', innerHTML: '', textContent: '', value: '',
    dataset: {}, style: {}, children: [], scrollTop: 0,
    clientWidth: 380, clientHeight: 240,
    classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); }, toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); } },
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { this.children = this.children.filter(x => x !== c); },
    remove() {}, setAttribute() {}, getAttribute() { return null; },
    addEventListener() {}, removeEventListener() {},
    querySelector() { return El('div'); }, querySelectorAll() { return []; },
    closest() { return null; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 380, height: 240 }; },
    setPointerCapture() {}, releasePointerCapture() {}, focus() {}, blur() {}
  };
  return e;
}

const nodes = {};
['#view', '#sheet-root', '#toast', '#map'].forEach(function (s) { nodes[s] = El('div'); });

const document = {
  querySelector(s) { return nodes[s] || (s === '.sheet' ? null : El('div')); },
  querySelectorAll() { return []; },
  createElement(t) { return El(t); },
  addEventListener() {}, body: El('body'), documentElement: El('html'), head: El('head')
};

const store = {};
const localStorage = { getItem(k) { return k in store ? store[k] : null; }, setItem(k, v) { store[k] = String(v); }, removeItem(k) { delete store[k]; } };

const ctx = {
  console, setTimeout, clearTimeout, Math, Date, JSON, RegExp, String, Number, Array, Object, Boolean, isFinite, parseInt, parseFloat, encodeURIComponent,
  document, localStorage,
  location: { protocol: 'https:', hostname: 'x' },
  navigator: { geolocation: { getCurrentPosition(ok) { ok({ coords: { latitude: 31.2215, longitude: 121.4692, accuracy: 20 } }); } }, clipboard: { readText() { return Promise.resolve(''); } }, storage: { persisted() { return Promise.resolve(false); }, persist() { return Promise.resolve(true); } } },
  requestAnimationFrame(f) { f(); }, addEventListener() {}, open() {}, confirm() { return true; }, alert() {},
  Blob: function () {}, URL: { createObjectURL() { return 'x'; }, revokeObjectURL() {} },
  Image: function () { this.style = {}; this.className = ''; this.src = ''; this.addEventListener = function () {}; this.remove = function () {}; this.complete = false; this.naturalWidth = 256; }
};
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);

['data.js', 'extra.js', 'app.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
});

const T = ctx.__tm;
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; console.log('PASS', name, extra == null ? '' : '| ' + extra); } else { fail++; console.log('FAIL', name, extra == null ? '' : '| ' + extra); } }

T.setCity('上海');
const id = 'p_lanxin';
const b = T.getS().bloggers.filter(x => x.id === 'b_da')[0];
const hits0 = JSON.parse(JSON.stringify(b.hits));
const visits0 = T.getS().visits.length;

/* 1. 记成 good */
T.recordVerdict(id, 'good');
let v = T.getS().visits.filter(x => x.placeId === id);
ok('记 good 落库', v.length === 1 && v[0].verdict === 'good');
ok('命中率 +1', b.hits.total === hits0.total + 1 && b.hits.good === hits0.good + 1, JSON.stringify(b.hits));

/* 2. 再点一次同一个 → 取消 */
T.recordVerdict(id, 'good');
v = T.getS().visits.filter(x => x.placeId === id);
ok('再点一次取消', v.length === 0);
ok('命中率退回去了', b.hits.total === hits0.total && b.hits.good === hits0.good, JSON.stringify(b.hits));
ok('visit 总数回到初始', T.getS().visits.length === visits0);

/* 3. 记 bad，再切 good（总数不变） */
T.recordVerdict(id, 'bad');
ok('记 bad', T.getS().visits.filter(x => x.placeId === id)[0].verdict === 'bad');
T.recordVerdict(id, 'good');
ok('bad→good 不重复计总数', b.hits.total === hits0.total + 1 && b.hits.good === hits0.good + 1, JSON.stringify(b.hits));

/* 4. want 与 verdict 互斥 */
T.recordVerdict(id, 'good');
T.toggleWant(id);
ok('点「还没去过」会撤掉 verdict', T.getS().visits.filter(x => x.placeId === id).length === 0);
ok('want 现在为真', T.getS().want.indexOf(id) >= 0);
ok('撤 verdict 后命中率也退了', b.hits.total === hits0.total, JSON.stringify(b.hits));

T.recordVerdict(id, 'good');
ok('记 verdict 会清掉 want', T.getS().want.indexOf(id) < 0);

/* 5. 详情页有提示语 */
const html = T.render === undefined ? '' : '';
T.openPlace(id);
const sheet = nodes['#sheet-root'];
ok('按钮文案是新的', sheet.innerHTML.indexOf('还想再去') >= 0 && sheet.innerHTML.indexOf('不用再去') >= 0 && sheet.innerHTML.indexOf('还没去过') >= 0);
ok('有「再点一次就是取消」提示', sheet.innerHTML.indexOf('再点一次') >= 0);

/* 6. 取消后回到「值得一试」 */
T.recordVerdict(id, 'good');
T.recordVerdict(id, 'good');
T.setTab('checkin'); T.render();
const vh = nodes['#view'].innerHTML;
ok('取消后回到清单', vh.indexOf('值得一试') >= 0);
ok('清单无 undefined/NaN', vh.indexOf('undefined') < 0 && vh.indexOf('NaN') < 0, String(vh.length));

console.log(fail ? 'FAILED ' + fail : 'ALL PASS', '(' + pass + ' checks)');
process.exit(fail ? 1 : 0);
