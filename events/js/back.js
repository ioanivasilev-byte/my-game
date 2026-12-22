// Стрелката „Назад“: пази откъде е минал човекът. Запис е или страница ({ h }), или промяна в самата страница ({ f }).
const trail = [];
const paint = () => document.body.classList.toggle('canback', trail.length > 0);
export const remember = (e) => { trail.push(e); if (trail.length > 200) trail.shift(); paint(); };
export const lastPage = () => trail.findLast?.((e) => e.h != null)?.h;
export const dropToPage = () => { while (trail.length && trail.pop().h == null); paint(); };
export const back = () => { const e = trail.pop(); paint(); return e; };
