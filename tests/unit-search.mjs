// Searching the layer list by an Arabic name, the way Arabic is typed: with or without a hamza, with a
// teh marbuta or a heh, with diacritics, stretched with a tatweel. The check reads the store's own filter.
import { Store, normaliseSearch } from '../js/core/store.js';

let pass = 0; let fail = 0;
const check = (n, ok, note = '') => { if (ok) { pass += 1; console.log(`PASS  ${n}${note ? ` — ${note}` : ''}`); } else { fail += 1; console.log(`FAIL  ${n}${note ? ` — ${note}` : ''}`); } };

const names = ['إعلان رمضان', 'شعار الشركة', 'صورة المنتج', 'نص العنوان', 'Poster'];
const mk = (name) => ({ id: 'x', name, type: 'raster', visible: true });
// layerMatchesFilter does not touch instance state, so it can be called on the prototype.
const match = (q) => names.filter((n) => Store.prototype.layerMatchesFilter.call({}, mk(n), { query: q, kind: 'all' }));

check('1 · بحث بالحروف زي ما هي', JSON.stringify(match('شعار')) === JSON.stringify(['شعار الشركة']), match('شعار').join(','));
check('2 · من غير همزة بيلاقي اللي فيه همزة', match('اعلان').length === 1, match('اعلان').join(','));
check('3 · وبالهمزة برضه', match('إعلان').length === 1);
check('4 · التاء المربوطة والهاء زي بعض', match('الشركه').length === 1 && match('الشركة').length === 1);
check('5 · التشكيل مش بيمنع', match('إعْلان').length === 1, match('إعْلان').join(','));
check('6 · التطويل مش بيمنع', match('شعـار').length === 1, match('شعـار').join(','));
check('7 · الألف المقصورة والياء', match('العنوان').length === 1);
check('8 · الإنجليزي لسه شغال', match('poster').length === 1 && match('POSTER').length === 1);
check('9 · بحث فاضي بيرجّع الكل', match('').length === names.length);
check('10 · حروف مش موجودة = صفر', match('مفيش').length === 0);
check('11 · normaliseSearch نفسها متسقة', normaliseSearch('إعْلان') === normaliseSearch('اعلان') && normaliseSearch('شعـار') === normaliseSearch('شعار'), `${normaliseSearch('إعْلان')} / ${normaliseSearch('اعلان')}`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
