// „Животът в града“: задачи по желание, с които помагаш на хората.
// Всяка задача става човек (който я дава) и места/предмети (spots).
//   press   – малка игра: натискай бързо (месене, грънчарско колело, мелене…)
//   fetch   – занеси нещо: вземаш предмет, понякога го пълниш, връщаш го
//   collect – намери няколко изгубени неща из града

const JOB_MARK = '#8fd3ff';

export function jobDone(f, j) { return !!f[j.id + '_done']; }

function ready(j, f) {
  if (j.type === 'fetch') return f.carry === j.fetch.bring;
  if (j.type === 'collect') return (f[j.id + '_n'] || 0) >= j.collect.items.length;
  return false;
}

export function expandLife(life, skip = []) {
  const npcs = [...(life.people || [])], spots = [...(life.spots || [])];
  const jobs = (life.jobs || []).filter(j => !skip.includes(j.id));
  for (const j of jobs) {
    const on = j.id + '_on', done = j.id + '_done';
    const startMini = api => j.act ? api.activity(j.act.name, j.act, () => { api.set(done); api.reward(j); }) : api.mini(j.press, () => { api.set(done); api.reward(j); });
    npcs.push({
      ...j.giver, id: j.id, job: j,
      markerColor: JOB_MARK,
      marker: f => !f[done] && (!f[on] || ready(j, f)),
      start: f => f[done] ? 'thanks' : f[on] ? (ready(j, f) ? 'complete' : 'progress') : 'offer',
      nodes: {
        offer: { say: j.offer, choices: [
          { t: j.yes || 'Ще ти помогна!', set: on, do: api => {
            if (j.type === 'press') startMini(api);
            if (j.type === 'fetch' && j.fetch.give) api.carry(j.fetch.give);
          } },
          { t: 'Може би по-късно.' }
        ] },
        progress: j.type === 'press'
          ? { say: 'Ще опиташ ли пак?', choices: [{ t: 'Да, давай!', do: startMini }, { t: 'По-късно.' }] }
          : { say: j.progress },
        complete: { say: j.thanks, do: api => { if (j.type === 'fetch') api.carry(null); api.set(done); api.reward(j); } },
        thanks: { say: j.after || 'Благодаря ти отново! Бог да те благослови.' }
      }
    });
    if (j.type === 'fetch') for (const s of j.fetch.steps) {
      spots.push({ ...s, when: f => f[on] && !f[done] && (f.carry || null) === (s.need || null), act: api => { api.carry(s.gives); api.toast(s.toast || `Носиш: ${s.gives}`); } });
    }
    if (j.type === 'collect') j.collect.items.forEach(([x, z], i) => {
      const key = `${j.id}_got${i}`;
      spots.push({ x, z, model: j.collect.model, label: j.collect.label,
        when: f => f[on] && !f[key],
        act: api => {
          const n = (api.flags[j.id + '_n'] || 0) + 1;
          api.set(key); api.set(j.id + '_n', n);
          api.toast(n >= j.collect.items.length ? `Намери всички (${n}/${n})! Върни се при ${j.giver.name.split(',')[0]}.` : `${j.collect.what}: ${n} от ${j.collect.items.length}`);
        } });
    });
  }
  return { npcs: npcs.filter(n => !skip.includes(n.id)), spots, zones: life.zones || [], setup: life.setup, jobs };
}
